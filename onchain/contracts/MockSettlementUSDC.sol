// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice TESTNET DEMO ONLY. Public minting makes this token unsuitable for real settlement.
/// @dev OpenZeppelin ERC20 scaffold adapted to the installed Contracts 5.6.1 release.
contract MockSettlementUSDC is ERC20 {
    uint256 public constant MAX_FAUCET_MINT = 1_000_000e6;

    error FaucetLimitExceeded(uint256 amount);
    error ZeroAddress();

    constructor() ERC20("Zawira Settlement USDC", "zUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function faucetMint(address to, uint256 amount) external {
        if (to == address(0)) revert ZeroAddress();
        if (amount > MAX_FAUCET_MINT) revert FaucetLimitExceeded(amount);
        _mint(to, amount);
    }
}
