// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @notice Independent compliance registry; its roles do not confer escrow roles.
contract ApexCompliance is AccessControl {
    bytes32 public constant COMPLIANCE_ROLE = keccak256("COMPLIANCE_ROLE");

    mapping(address => uint8) public kybTier;
    mapping(address => bool) public isSanctioned;
    mapping(address => bool) public isVerifiedConsolidator;
    mapping(address => bool) public isVerifiedClearingAgent;

    error ZeroAddress();

    event KybTierUpdated(address indexed actor, uint8 previousTier, uint8 newTier);
    event SanctionedUpdated(address indexed actor, bool previousValue, bool newValue);
    event ConsolidatorUpdated(address indexed actor, bool previousValue, bool newValue);
    event ClearingAgentUpdated(address indexed actor, bool previousValue, bool newValue);

    constructor(address admin) {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(COMPLIANCE_ROLE, admin);
    }

    modifier onlyComplianceOrAdmin() {
        if (!hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) _checkRole(COMPLIANCE_ROLE, msg.sender);
        _;
    }

    function setKybTier(address actor, uint8 tier) public onlyComplianceOrAdmin {
        _requireActor(actor);
        emit KybTierUpdated(actor, kybTier[actor], tier);
        kybTier[actor] = tier;
    }

    function setSanctioned(address actor, bool sanctioned) public onlyComplianceOrAdmin {
        _requireActor(actor);
        emit SanctionedUpdated(actor, isSanctioned[actor], sanctioned);
        isSanctioned[actor] = sanctioned;
    }

    function setConsolidator(address actor, bool verified) public onlyComplianceOrAdmin {
        _requireActor(actor);
        emit ConsolidatorUpdated(actor, isVerifiedConsolidator[actor], verified);
        isVerifiedConsolidator[actor] = verified;
    }

    function setClearingAgent(address actor, bool verified) public onlyComplianceOrAdmin {
        _requireActor(actor);
        emit ClearingAgentUpdated(actor, isVerifiedClearingAgent[actor], verified);
        isVerifiedClearingAgent[actor] = verified;
    }

    function configureDemoActor(
        address actor, uint8 tier, bool sanctioned, bool consolidator, bool clearingAgent
    ) external onlyComplianceOrAdmin {
        setKybTier(actor, tier);
        setSanctioned(actor, sanctioned);
        setConsolidator(actor, consolidator);
        setClearingAgent(actor, clearingAgent);
    }

    function isTradeCompliant(address buyer, address seller)
        external view returns (bool ok, string memory reason)
    {
        if (kybTier[buyer] < 2) return (false, "Buyer KYB tier below 2");
        if (isSanctioned[buyer]) return (false, "Buyer sanctioned");
        if (isSanctioned[seller]) return (false, "Seller sanctioned");
        return (true, "");
    }

    function isToctouClean(address buyer, address seller) external view returns (bool) {
        return !isSanctioned[buyer] && !isSanctioned[seller];
    }

    function _requireActor(address actor) private pure {
        if (actor == address(0)) revert ZeroAddress();
    }
}
