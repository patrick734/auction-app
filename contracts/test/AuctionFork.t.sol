// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SaleFeeVault} from "../src/SaleFeeVault.sol";
import {Auction} from "../src/Auction.sol";

/// $ROOM's real creator auctions some $ROOM on a fork of Elysium. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract AuctionFork -vv
contract AuctionForkTest is Test {
    address constant ROOM = 0x431387f7f22370553B15cC561cD325CFd0b70ac1;
    address constant ROOM_CREATOR = 0xB08Abe37b9Dd68cc6916061f05b8e75C4c5B5f31;

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_roomAuction() public {
        SaleFeeVault vault = new SaleFeeVault(address(this), address(this));
        Auction auction = new Auction(address(this), payable(address(vault)), 100, 5000);
        deal(ROOM, ROOM_CREATOR, 10_000_000 ether);
        vm.startPrank(ROOM_CREATOR);
        IERC20(ROOM).approve(address(auction), type(uint256).max);
        uint256 id = auction.create(ROOM, 10_000_000 ether, 0.0000002 ether, 0.00000005 ether, 1 days);
        vm.stopPrank();
        assertTrue(auction.getSale(id).official);
        address b = makeAddr("b");
        vm.deal(b, 5 ether);
        vm.warp(block.timestamp + 12 hours);
        uint256 price = auction.priceOf(id);
        assertEq(price, 0.000000125 ether);
        vm.prank(b);
        uint256 cost = auction.buy{value: 1 ether}(id, 4_000_000 ether, price);
        assertEq(cost, 0.5 ether);
        assertEq(IERC20(ROOM).balanceOf(b), 4_000_000 ether);
        // Seller and creator are the same wallet here: 99% plus half the 1% fee.
        assertEq(auction.owed(ROOM_CREATOR), 0.4975 ether);
        vm.prank(ROOM_CREATOR);
        assertEq(auction.close(id), 6_000_000 ether);
    }
}
