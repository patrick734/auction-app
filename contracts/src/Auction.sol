// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @notice Montra coins expose the wallet that launched them.
interface ICreatorToken {
    function creator() external view returns (address);
}

/**
 * @title Auction
 * @notice Dutch auctions of any Montra coin's tokens for HYPE. A seller deposits tokens and sets a start price and a floor
 *         (HYPE per whole token); the price falls in a straight line from start to floor over the auction's duration.
 *         Anyone can buy any part at the current price until it ends or sells out. The seller can close it any time and
 *         takes back what's unsold.
 *
 *         An auction by the wallet the coin names as its creator is marked official. Each sale pays `feeBps` (capped by
 *         MAX_FEE_BPS) of its HYPE: `creatorShareBps` of that is credited to the coin's creator and the rest goes to the
 *         fee vault. Sellers and creators collect what they're owed with `claim`. The owner can change only the fee and
 *         that share.
 */
contract Auction is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 500;
    uint256 public constant MIN_DURATION = 10 minutes;
    uint256 public constant MAX_DURATION = 30 days;
    uint256 public constant UNIT = 1e18;

    struct Sale {
        address coin;
        address seller;
        bool official;
        bool closed;
        uint40 startsAt;
        uint40 endsAt;
        uint256 startPrice; // HYPE wei per 1e18 token units
        uint256 floorPrice;
        uint256 deposited;
        uint256 left;
        uint256 sold;
        uint256 raised; // HYPE paid by buyers, before fees
        uint32 buys;
    }

    address payable public immutable feeVault;
    uint16 public feeBps;
    uint16 public creatorShareBps;

    Sale[] private _sales;
    mapping(address coin => uint256[]) private _byCoin;
    mapping(address seller => uint256[]) private _bySeller;
    mapping(address buyer => uint256[]) private _boughtIn;
    mapping(uint256 id => mapping(address buyer => uint256)) public boughtBy;

    mapping(address wallet => uint256) public owed;
    mapping(address wallet => uint256) public earned;

    event SaleCreated(uint256 indexed id, address indexed coin, address indexed seller, bool official, uint256 amount, uint256 startPrice, uint256 floorPrice, uint40 endsAt);
    event Bought(uint256 indexed id, address indexed buyer, uint256 amount, uint256 cost, uint256 price);
    event Closed(uint256 indexed id, uint256 returned);
    event Claimed(address indexed wallet, uint256 amount);
    event SettingsSet(uint16 feeBps, uint16 creatorShareBps);

    error InvalidConfig();
    error BadSale();
    error NotOpen();
    error NotSeller();
    error BadAmount();
    error PriceAbove(uint256 price);
    error NotEnoughHype(uint256 cost);
    error NothingOwed();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint16 feeBps_, uint16 creatorShareBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _set(feeBps_, creatorShareBps_);
    }

    // --------------------------------------------------------------- auctions

    /// @notice Sells `amount` of `coin` (approve it first), from `startPrice` down to `floorPrice` over `duration` seconds.
    function create(address coin, uint256 amount, uint256 startPrice, uint256 floorPrice, uint256 duration) external nonReentrant returns (uint256 id) {
        if (coin.code.length == 0 || amount == 0 || floorPrice == 0 || startPrice < floorPrice) revert BadSale();
        if (duration < MIN_DURATION || duration > MAX_DURATION) revert BadSale();
        uint256 before = IERC20(coin).balanceOf(address(this));
        IERC20(coin).safeTransferFrom(msg.sender, address(this), amount);
        uint256 got = IERC20(coin).balanceOf(address(this)) - before;
        if (got == 0) revert BadAmount();
        address creator = _creatorOf(coin);
        id = _sales.length;
        _sales.push(
            Sale({
                coin: coin,
                seller: msg.sender,
                official: creator != address(0) && creator == msg.sender,
                closed: false,
                startsAt: uint40(block.timestamp),
                endsAt: uint40(block.timestamp + duration),
                startPrice: startPrice,
                floorPrice: floorPrice,
                deposited: got,
                left: got,
                sold: 0,
                raised: 0,
                buys: 0
            })
        );
        _byCoin[coin].push(id);
        _bySeller[msg.sender].push(id);
        emit SaleCreated(id, coin, msg.sender, creator == msg.sender && creator != address(0), got, startPrice, floorPrice, uint40(block.timestamp + duration));
    }

    /**
     * @notice Buys `amount` tokens from auction `id` at the current price, if it's at most `maxPrice`. Send at least the
     *         cost (see `quote`); any extra HYPE is sent back.
     */
    function buy(uint256 id, uint256 amount, uint256 maxPrice) external payable nonReentrant returns (uint256 cost) {
        Sale storage s = _sale(id);
        if (!_isOpen(s)) revert NotOpen();
        if (amount == 0 || amount > s.left) revert BadAmount();
        uint256 price = _priceOf(s);
        if (price > maxPrice) revert PriceAbove(price);
        cost = _cost(amount, price);
        if (cost == 0) revert BadAmount();
        if (msg.value < cost) revert NotEnoughHype(cost);

        s.left -= amount;
        s.sold += amount;
        s.raised += cost;
        s.buys += 1;
        if (boughtBy[id][msg.sender] == 0) _boughtIn[msg.sender].push(id);
        boughtBy[id][msg.sender] += amount;

        uint256 fee = (cost * feeBps) / BPS;
        uint256 cut;
        if (fee != 0) {
            address creator = _creatorOf(s.coin);
            if (creator != address(0)) {
                cut = (fee * creatorShareBps) / BPS;
                owed[creator] += cut;
                earned[creator] += cut;
            }
        }
        owed[s.seller] += cost - fee;
        earned[s.seller] += cost - fee;

        IERC20(s.coin).safeTransfer(msg.sender, amount);
        emit Bought(id, msg.sender, amount, cost, price);
        if (fee - cut != 0) _sendHype(feeVault, fee - cut);
        if (msg.value > cost) _sendHype(msg.sender, msg.value - cost);
    }

    /// @notice Ends auction `id` and sends the seller what's unsold. Only the seller can, any time.
    function close(uint256 id) external nonReentrant returns (uint256 returned) {
        Sale storage s = _sale(id);
        if (msg.sender != s.seller) revert NotSeller();
        if (s.closed) revert NotOpen();
        s.closed = true;
        returned = s.left;
        s.left = 0;
        if (returned != 0) IERC20(s.coin).safeTransfer(s.seller, returned);
        emit Closed(id, returned);
    }

    // ------------------------------------------------------------------ views

    function saleCount() external view returns (uint256) {
        return _sales.length;
    }

    function getSale(uint256 id) external view returns (Sale memory) {
        return _sale(id);
    }

    function getSales(uint256[] calldata ids) external view returns (Sale[] memory out) {
        out = new Sale[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            out[i] = _sale(ids[i]);
        }
    }

    /// @notice The current price of auction `id` in HYPE wei per whole token (1e18 units).
    function priceOf(uint256 id) external view returns (uint256) {
        return _priceOf(_sale(id));
    }

    /// @notice What `amount` tokens from auction `id` cost right now, in HYPE wei.
    function quote(uint256 id, uint256 amount) external view returns (uint256) {
        return _cost(amount, _priceOf(_sale(id)));
    }

    /// @notice Whether auction `id` can be bought from now.
    function isOpen(uint256 id) external view returns (bool) {
        return _isOpen(_sale(id));
    }

    function salesForCoin(address coin) external view returns (uint256[] memory) {
        return _byCoin[coin];
    }

    function salesBy(address seller) external view returns (uint256[] memory) {
        return _bySeller[seller];
    }

    function boughtIn(address buyer) external view returns (uint256[] memory) {
        return _boughtIn[buyer];
    }

    // ------------------------------------------------------------------ fees

    /// @notice Sends `wallet` its sale proceeds and creator fees. Anyone may call it; it always pays that wallet.
    function claim(address wallet) external nonReentrant returns (uint256 amount) {
        amount = owed[wallet];
        if (amount == 0) revert NothingOwed();
        owed[wallet] = 0;
        _sendHype(wallet, amount);
        emit Claimed(wallet, amount);
    }

    function setSettings(uint16 feeBps_, uint16 creatorShareBps_) external onlyOwner {
        _set(feeBps_, creatorShareBps_);
    }

    // --------------------------------------------------------------- internal

    function _sale(uint256 id) private view returns (Sale storage) {
        if (id >= _sales.length) revert BadSale();
        return _sales[id];
    }

    function _isOpen(Sale storage s) private view returns (bool) {
        return !s.closed && s.left != 0 && block.timestamp < s.endsAt;
    }

    function _priceOf(Sale storage s) private view returns (uint256) {
        if (block.timestamp >= s.endsAt) return s.floorPrice;
        uint256 elapsed = block.timestamp - s.startsAt;
        uint256 span = s.endsAt - s.startsAt;
        return s.startPrice - ((s.startPrice - s.floorPrice) * elapsed) / span;
    }

    /// Rounded up, so a buyer never pays less than the price.
    function _cost(uint256 amount, uint256 price) private pure returns (uint256) {
        return (amount * price + UNIT - 1) / UNIT;
    }

    function _set(uint16 feeBps_, uint16 creatorShareBps_) private {
        if (feeBps_ > MAX_FEE_BPS || creatorShareBps_ > BPS) revert InvalidConfig();
        feeBps = feeBps_;
        creatorShareBps = creatorShareBps_;
        emit SettingsSet(feeBps_, creatorShareBps_);
    }

    function _creatorOf(address coin) private view returns (address) {
        try ICreatorToken(coin).creator() returns (address c) {
            return c;
        } catch {
            return address(0);
        }
    }

    function _sendHype(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
