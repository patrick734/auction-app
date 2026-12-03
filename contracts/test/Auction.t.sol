// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {SaleFeeVault} from "../src/SaleFeeVault.sol";
import {Auction} from "../src/Auction.sol";

contract Coin is ERC20 {
    address public creator;

    constructor(address creator_) ERC20("Coin", "COIN") {
        creator = creator_;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract AuctionTest is Test {
    SaleFeeVault vault;
    Auction auction;
    Coin coin;
    address dev = makeAddr("dev");
    address seller = makeAddr("seller");
    address buyer = makeAddr("buyer");

    function setUp() public {
        vault = new SaleFeeVault(address(this), makeAddr("treasury"));
        auction = new Auction(address(this), payable(address(vault)), 100, 5000);
        coin = new Coin(dev);
        for (uint256 i; i < 2; i++) {
            address w = [dev, seller][i];
            coin.mint(w, 1_000_000 ether);
            vm.prank(w);
            coin.approve(address(auction), type(uint256).max);
        }
        vm.deal(buyer, 100 ether);
    }

    // 1M tokens from 0.00001 down to 0.000002 HYPE each, over 10 hours.
    function _create(address who) internal returns (uint256) {
        vm.prank(who);
        return auction.create(address(coin), 1_000_000 ether, 0.00001 ether, 0.000002 ether, 10 hours);
    }

    function test_priceFallsAndBuy() public {
        uint256 id = _create(dev);
        assertTrue(auction.getSale(id).official);
        assertEq(auction.priceOf(id), 0.00001 ether);
        vm.warp(block.timestamp + 5 hours);
        assertEq(auction.priceOf(id), 0.000006 ether);
        uint256 cost = auction.quote(id, 100_000 ether);
        assertEq(cost, 0.6 ether);
        vm.prank(buyer);
        auction.buy{value: 1 ether}(id, 100_000 ether, 0.000006 ether);
        assertEq(coin.balanceOf(buyer), 100_000 ether);
        assertEq(buyer.balance, 100 ether - 0.6 ether); // the extra came back
        // 1% fee: half to the coin's creator (dev is also the seller here), half to the vault.
        assertEq(address(vault).balance, 0.003 ether);
        assertEq(auction.owed(dev), 0.6 ether - 0.006 ether + 0.003 ether);
        Auction.Sale memory s = auction.getSale(id);
        assertEq(s.left, 900_000 ether);
        assertEq(s.sold, 100_000 ether);
        assertEq(s.raised, 0.6 ether);
        assertEq(s.buys, 1);
        assertEq(auction.boughtBy(id, buyer), 100_000 ether);
        assertEq(auction.boughtIn(buyer).length, 1);
    }

    function test_sellerAndCreatorPaidSeparately() public {
        uint256 id = _create(seller);
        assertFalse(auction.getSale(id).official);
        vm.prank(buyer);
        auction.buy{value: 10 ether}(id, 1_000_000 ether, type(uint256).max);
        assertEq(auction.owed(seller), 9.9 ether);
        assertEq(auction.owed(dev), 0.05 ether);
        assertFalse(auction.isOpen(id)); // sold out
        auction.claim(seller);
        assertEq(seller.balance, 9.9 ether);
        vm.expectRevert(Auction.NothingOwed.selector);
        auction.claim(seller);
        vm.prank(buyer);
        vm.expectRevert(Auction.NotOpen.selector);
        auction.buy{value: 1 ether}(id, 1, type(uint256).max);
    }

    function test_guards() public {
        uint256 id = _create(seller);
        vm.startPrank(buyer);
        vm.expectRevert(abi.encodeWithSelector(Auction.PriceAbove.selector, 0.00001 ether));
        auction.buy{value: 1 ether}(id, 1000 ether, 0.000005 ether);
        vm.expectRevert(abi.encodeWithSelector(Auction.NotEnoughHype.selector, 0.01 ether));
        auction.buy{value: 0.009 ether}(id, 1000 ether, type(uint256).max);
        vm.expectRevert(Auction.BadAmount.selector);
        auction.buy{value: 100 ether}(id, 1_000_001 ether, type(uint256).max);
        vm.expectRevert(Auction.NotSeller.selector);
        auction.close(id);
        vm.stopPrank();
        // After the end, nothing can be bought; the price stays at the floor.
        vm.warp(block.timestamp + 10 hours);
        assertEq(auction.priceOf(id), 0.000002 ether);
        vm.prank(buyer);
        vm.expectRevert(Auction.NotOpen.selector);
        auction.buy{value: 1 ether}(id, 1 ether, type(uint256).max);
        // The seller takes back what's unsold.
        vm.prank(seller);
        assertEq(auction.close(id), 1_000_000 ether);
        assertEq(coin.balanceOf(seller), 1_000_000 ether);
        vm.prank(seller);
        vm.expectRevert(Auction.NotOpen.selector);
        auction.close(id);
    }

    function test_sellerCanCloseEarly() public {
        uint256 id = _create(seller);
        vm.prank(buyer);
        auction.buy{value: 1 ether}(id, 50_000 ether, type(uint256).max);
        vm.prank(seller);
        assertEq(auction.close(id), 950_000 ether);
        assertEq(auction.getSale(id).sold, 50_000 ether);
        assertEq(auction.getSale(id).left, 0);
        vm.prank(buyer);
        vm.expectRevert(Auction.NotOpen.selector);
        auction.buy{value: 1 ether}(id, 1 ether, type(uint256).max);
    }

    function test_rules() public {
        vm.startPrank(seller);
        vm.expectRevert(Auction.BadSale.selector);
        auction.create(address(coin), 0, 2, 1, 1 hours);
        vm.expectRevert(Auction.BadSale.selector);
        auction.create(address(coin), 1 ether, 1, 2, 1 hours); // start below floor
        vm.expectRevert(Auction.BadSale.selector);
        auction.create(address(coin), 1 ether, 2, 0, 1 hours); // no floor
        vm.expectRevert(Auction.BadSale.selector);
        auction.create(address(coin), 1 ether, 2, 1, 5 minutes);
        vm.expectRevert(Auction.BadSale.selector);
        auction.create(address(coin), 1 ether, 2, 1, 31 days);
        vm.expectRevert(Auction.BadSale.selector);
        auction.create(makeAddr("eoa"), 1 ether, 2, 1, 1 hours);
        vm.stopPrank();
        vm.expectRevert(Auction.InvalidConfig.selector);
        auction.setSettings(501, 5000);
        vm.prank(seller);
        vm.expectRevert();
        auction.setSettings(0, 0);
    }

    /// The HYPE paid always splits exactly into seller, creator and vault; buyers never pay below the price.
    function testFuzz_accounting(uint64 wait, uint96 amt) public {
        uint256 id = _create(seller);
        vm.warp(block.timestamp + (uint256(wait) % 10 hours));
        uint256 amount = (uint256(amt) % 1_000_000 ether) + 1;
        uint256 price = auction.priceOf(id);
        uint256 cost = auction.quote(id, amount);
        assertGe(cost * 1e18, amount * price);
        vm.prank(buyer);
        auction.buy{value: 100 ether}(id, amount, price);
        assertEq(auction.owed(seller) + auction.owed(dev) + address(vault).balance, cost);
        assertEq(buyer.balance, 100 ether - cost);
        assertEq(coin.balanceOf(buyer), amount);
    }
}
