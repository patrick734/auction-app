// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {SaleFeeVault} from "../src/SaleFeeVault.sol";
import {Auction} from "../src/Auction.sol";

/**
 * Deploys Auction on Elysium mainnet: the fee vault and the auction contract. Each sale pays FEE_BPS (1% by default) of
 * its HYPE, CREATOR_SHARE_BPS (50%) of that to the coin's creator.
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (SaleFeeVault vault, Auction auction) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new SaleFeeVault(owner, treasury);
        auction = new Auction(owner, payable(address(vault)), uint16(vm.envOr("FEE_BPS", uint256(100))), uint16(vm.envOr("CREATOR_SHARE_BPS", uint256(5000))));
        vm.stopBroadcast();
        console2.log("SaleFeeVault:", address(vault));
        console2.log("Auction:     ", address(auction));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
