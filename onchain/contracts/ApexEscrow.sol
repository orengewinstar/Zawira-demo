// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ApexCompliance} from "./ApexCompliance.sol";

/// @notice Zero-yield, six-decimal settlement escrow with TESTNET-ONLY virtual time controls.
/// @dev Based on the OpenZeppelin AccessControl scaffold, using installed Contracts 5.6.1.
/// Funding is an irrevocable contribution to the named buyer's trade; it confers no other rights.
/// Only fees actually collected by fundOrder participate in refunds and dispute payouts.
contract ApexEscrow is AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant ARBITRATOR_ROLE = keccak256("ARBITRATOR_ROLE");
    bytes32 public constant COMPLIANCE_ROLE = keccak256("COMPLIANCE_ROLE");
    bytes32 public constant DEMO_OPERATOR_ROLE = keccak256("DEMO_OPERATOR_ROLE");

    uint256 public constant CLIENT_FLOAT_YIELD_BPS = 0;
    uint256 public constant RFQ_LOCK_DURATION = 15 minutes;
    uint256 public constant DEFAULT_LOCK_DURATION = 30 days;
    uint256 public constant CUSTOMS_EXTENSION_DURATION = 30 days;
    uint8 public constant MAX_CUSTOMS_EXTENSIONS = 2;
    uint256 public constant MIN_INSPECTION_WINDOW = 48 hours;
    uint256 public constant MAX_INSPECTION_WINDOW = 72 hours;
    uint256 public constant DISPUTE_EVIDENCE_WINDOW = 7 days;
    uint256 public constant ARBITRATION_FEE_BPS = 100;
    uint256 public constant TRAVEL_RULE_THRESHOLD = 1_000e6;
    uint256 public constant MAX_BPS = 10_000;

    enum TradeMode { DIRECT_MODE_1, ESCROW_MODE_2 }
    enum Incoterm { FOB_LOADING_PORT, DAP_BUYER_WAREHOUSE, CIF_DESTINATION }
    enum DisputeOutcome { NONE, FULL_RELEASE, FULL_REFUND, PROPORTIONAL_SPLIT }
    enum TradeState {
        CREATED,
        PARTIALLY_FUNDED,
        FUNDED_IN_TRANSIT,
        CUSTOMS_HOLD_EXTENDED,
        INSPECTION_WINDOW,
        DISPUTED_MULTISIG,
        SETTLED_RELEASED,
        SETTLED_REFUNDED,
        SETTLED_SPLIT,
        DEFAULT_LIQUIDATED,
        CANCELLED,
        QUARANTINED_COMPLIANCE
    }

    struct Trade {
        uint256 id;
        TradeMode mode;
        Incoterm incoterm;
        TradeState state;
        address buyer;
        address seller;
        address consolidator;
        address clearingAgent;
        address arbitrator;
        uint256 principalAmount;
        uint256 fundedPrincipal;
        uint256 fxFeeAmount;
        uint256 escrowFeeAmount;
        uint256 inspectionWindowSeconds;
        uint256 createdAt;
        uint256 rfqExpiresAt;
        uint256 lockExpirationTimestamp;
        uint256 inspectionDeadline;
        uint256 disputeOpenedAt;
        uint256 demoTimeOffset;
        uint8 customsExtensionsUsed;
        bytes32 ivms101Hash;
        bytes32 originAttestationHash;
        bytes32 arrivalAttestationHash;
        bool timersFrozen;
    }

    IERC20 public immutable settlementToken;
    ApexCompliance public immutable compliance;
    address public feeTreasury;
    address public arbitrationFeeTreasury;
    uint256 public tradeCount;

    mapping(uint256 => Trade) private trades;
    mapping(uint256 => bool) private feesFunded;
    mapping(uint256 => bytes32[]) private disputeEvidence;
    mapping(uint256 => mapping(bytes32 => uint256)) private rulingApprovalCounts;
    mapping(uint256 => mapping(bytes32 => mapping(address => bool))) private rulingApprovals;

    error ZeroAddress();
    error UnknownTrade(uint256 tradeId);
    error InvalidState(uint256 tradeId, TradeState state);
    error UnauthorizedCaller();
    error InvalidAmount();
    error InvalidInspectionWindow();
    error SameBuyerAndSeller();
    error InvalidArbitrator();
    error TradeNotCompliant(string reason);
    error UnverifiedConsolidator();
    error UnverifiedClearingAgent();
    error MissingHash();
    error RfqExpired();
    error DeadlineNotReached();
    error TimersFrozen();
    error CustomsExtensionLimit();
    error InvalidIncoterm();
    error EvidenceWindowClosed();
    error InvalidRuling();
    error AlreadyApproved();
    error UnsupportedTransferAmount();
    error InvalidDestination();

    event OrderCreated(uint256 indexed tradeId, address indexed buyer, address indexed seller, TradeMode mode);
    event OrderCancelled(uint256 indexed tradeId);
    event OrderPartiallyFunded(uint256 indexed tradeId, address indexed funder, uint256 principal);
    event OrderFunded(uint256 indexed tradeId, address indexed funder, uint256 principal);
    event DirectSettled(uint256 indexed tradeId, address indexed buyer, address indexed seller, uint256 principal, uint256 fxFee);
    event OriginAttested(uint256 indexed tradeId, bytes32 warehouseReceiptSha256);
    event CustomsHoldExtended(uint256 indexed tradeId, bytes32 customsNoticeHash, uint8 extensionsUsed, uint256 lockExpirationTimestamp);
    event ArrivalAttested(uint256 indexed tradeId, bytes32 arrivalProofSha256, uint256 inspectionDeadline);
    event TradeReleased(uint256 indexed tradeId, uint256 principal, uint256 fees);
    event TradeRefunded(uint256 indexed tradeId, uint256 buyerAmount, uint256 treasuryAmount);
    event DefaultLiquidated(uint256 indexed tradeId, uint256 principal);
    event DisputeRaised(uint256 indexed tradeId, address indexed raisedBy, bytes32 initialEvidenceHash);
    event DisputeEvidenceSubmitted(uint256 indexed tradeId, address indexed submittedBy, bytes32 evidenceSha256);
    event DisputeRulingSigned(uint256 indexed tradeId, bytes32 indexed rulingHash, address indexed signer, uint256 approvals);
    event DisputeResolved(uint256 indexed tradeId, DisputeOutcome outcome, uint256 sellerShare, uint256 buyerShare, uint256 arbFee);
    event TradeQuarantined(uint256 indexed tradeId, string reason);
    event QuarantineResolved(uint256 indexed tradeId, address indexed destination, bytes32 regulatoryOrderHash, uint256 amount);
    event DemoTimeAdvanced(uint256 indexed tradeId, uint256 secondsAdvanced, uint256 totalOffset);
    event FeeTreasuryUpdated(address indexed previousTreasury, address indexed newTreasury);
    event ArbitrationFeeTreasuryUpdated(address indexed previousTreasury, address indexed newTreasury);

    constructor(
        IERC20 settlementToken_,
        ApexCompliance compliance_,
        address feeTreasury_,
        address arbitrationFeeTreasury_,
        address admin
    ) {
        if (address(settlementToken_) == address(0) || address(compliance_) == address(0)
            || feeTreasury_ == address(0) || arbitrationFeeTreasury_ == address(0)
            || admin == address(0)) revert ZeroAddress();
        settlementToken = settlementToken_;
        compliance = compliance_;
        feeTreasury = feeTreasury_;
        arbitrationFeeTreasury = arbitrationFeeTreasury_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ARBITRATOR_ROLE, admin);
        _grantRole(COMPLIANCE_ROLE, admin);
        _grantRole(DEMO_OPERATOR_ROLE, admin);
    }

    function setFeeTreasury(address treasury) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (treasury == address(0)) revert ZeroAddress();
        emit FeeTreasuryUpdated(feeTreasury, treasury);
        feeTreasury = treasury;
    }

    function setArbitrationFeeTreasury(address treasury) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (treasury == address(0)) revert ZeroAddress();
        emit ArbitrationFeeTreasuryUpdated(arbitrationFeeTreasury, treasury);
        arbitrationFeeTreasury = treasury;
    }

    /// @notice Both modes are accepted. createOrder does not imply atomic direct settlement.
    function createOrder(
        TradeMode mode,
        Incoterm incoterm,
        address seller,
        address consolidator,
        address clearingAgent,
        address arbitrator,
        uint256 principalAmount,
        uint256 fxFeeAmount,
        uint256 escrowFeeAmount,
        uint256 inspectionWindowSeconds
    ) external returns (uint256 tradeId) {
        _validateSeller(seller);
        if (clearingAgent == address(0) || arbitrator == address(0)) revert ZeroAddress();
        if (arbitrator == msg.sender || arbitrator == seller) revert InvalidArbitrator();
        if (principalAmount == 0) revert InvalidAmount();
        if (inspectionWindowSeconds < MIN_INSPECTION_WINDOW
            || inspectionWindowSeconds > MAX_INSPECTION_WINDOW) revert InvalidInspectionWindow();
        _requireCompliant(msg.sender, seller);
        if (mode == TradeMode.ESCROW_MODE_2) {
            if (consolidator == address(0)) revert ZeroAddress();
            if (!compliance.isVerifiedConsolidator(consolidator)) revert UnverifiedConsolidator();
        }
        tradeId = ++tradeCount;
        Trade storage t = trades[tradeId];
        t.id = tradeId;
        t.mode = mode;
        t.incoterm = incoterm;
        t.state = TradeState.CREATED;
        t.buyer = msg.sender;
        t.seller = seller;
        t.consolidator = consolidator;
        t.clearingAgent = clearingAgent;
        t.arbitrator = arbitrator;
        t.principalAmount = principalAmount;
        t.fxFeeAmount = fxFeeAmount;
        t.escrowFeeAmount = escrowFeeAmount;
        t.inspectionWindowSeconds = inspectionWindowSeconds;
        t.createdAt = block.timestamp;
        t.rfqExpiresAt = block.timestamp + RFQ_LOCK_DURATION;
        emit OrderCreated(tradeId, msg.sender, seller, mode);
    }

    function cancelOrder(uint256 tradeId) external {
        Trade storage t = _trade(tradeId);
        _requireState(t, TradeState.CREATED);
        if (msg.sender != t.buyer && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)
            && _now(t) <= t.rfqExpiresAt) revert UnauthorizedCaller();
        t.state = TradeState.CANCELLED;
        emit OrderCancelled(tradeId);
    }

    function fundPartial(uint256 tradeId, uint256 partialPrincipal, bytes32 ivms101Hash)
        external nonReentrant
    {
        Trade storage t = _trade(tradeId);
        _requireState(t, TradeState.CREATED);
        uint256 effectiveNow = _now(t);
        if (effectiveNow > t.rfqExpiresAt) revert RfqExpired();
        _checkFundingCompliance(t, ivms101Hash);
        if (partialPrincipal == 0 || partialPrincipal >= t.principalAmount) revert InvalidAmount();
        t.ivms101Hash = ivms101Hash;
        t.fundedPrincipal = partialPrincipal;
        t.lockExpirationTimestamp = effectiveNow + DEFAULT_LOCK_DURATION;
        t.state = TradeState.PARTIALLY_FUNDED;
        _collect(partialPrincipal);
        emit OrderPartiallyFunded(tradeId, msg.sender, partialPrincipal);
    }

    function fundOrder(uint256 tradeId, bytes32 ivms101Hash) external nonReentrant {
        Trade storage t = _trade(tradeId);
        if (t.state != TradeState.CREATED && t.state != TradeState.PARTIALLY_FUNDED) {
            revert InvalidState(tradeId, t.state);
        }
        uint256 effectiveNow = _now(t);
        if (t.state == TradeState.CREATED && effectiveNow > t.rfqExpiresAt) revert RfqExpired();
        _checkFundingCompliance(t, ivms101Hash);
        uint256 amount = t.principalAmount - t.fundedPrincipal + t.fxFeeAmount + t.escrowFeeAmount;
        t.ivms101Hash = ivms101Hash;
        t.fundedPrincipal = t.principalAmount;
        t.lockExpirationTimestamp = effectiveNow + DEFAULT_LOCK_DURATION;
        t.state = TradeState.FUNDED_IN_TRANSIT;
        feesFunded[tradeId] = true;
        _collect(amount);
        emit OrderFunded(tradeId, msg.sender, t.principalAmount);
    }

    function settleDirect(address seller, uint256 principalAmount, uint256 fxFeeAmount, bytes32 ivms101Hash)
        external nonReentrant returns (uint256 tradeId)
    {
        _validateSeller(seller);
        if (principalAmount == 0) revert InvalidAmount();
        _requireCompliant(msg.sender, seller);
        _requireTravelRuleHash(principalAmount, ivms101Hash);
        tradeId = ++tradeCount;
        Trade storage t = trades[tradeId];
        t.id = tradeId;
        t.mode = TradeMode.DIRECT_MODE_1;
        t.state = TradeState.SETTLED_RELEASED;
        t.buyer = msg.sender;
        t.seller = seller;
        t.principalAmount = principalAmount;
        t.fundedPrincipal = principalAmount;
        t.fxFeeAmount = fxFeeAmount;
        t.createdAt = block.timestamp;
        t.ivms101Hash = ivms101Hash;
        settlementToken.safeTransferFrom(msg.sender, seller, principalAmount);
        if (fxFeeAmount != 0) settlementToken.safeTransferFrom(msg.sender, feeTreasury, fxFeeAmount);
        emit DirectSettled(tradeId, msg.sender, seller, principalAmount, fxFeeAmount);
    }

    /// @notice Attest origin from FUNDED_IN_TRANSIT or CUSTOMS_HOLD_EXTENDED.
    /// @dev Clean FOB trades release; clean DAP/CIF trades retain their state and emit OriginAttested.
    function submitOriginAttestation(uint256 tradeId, bytes32 warehouseReceiptSha256) external nonReentrant {
        Trade storage t = _trade(tradeId);
        _requireTransit(t);
        if (msg.sender != t.consolidator) revert UnauthorizedCaller();
        if (!compliance.isVerifiedConsolidator(msg.sender)) revert UnverifiedConsolidator();
        _requireHash(warehouseReceiptSha256);
        t.originAttestationHash = warehouseReceiptSha256;
        if (_quarantineIfUnclean(t)) return;
        if (t.incoterm == Incoterm.FOB_LOADING_PORT) {
            _release(t);
        } else {
            emit OriginAttested(tradeId, warehouseReceiptSha256);
        }
    }

    function extendCustomsHold(uint256 tradeId, bytes32 customsNoticeHash) external {
        Trade storage t = _trade(tradeId);
        _requireTransit(t);
        _requireClearingAgent(t);
        _requireHash(customsNoticeHash);
        if (t.customsExtensionsUsed >= MAX_CUSTOMS_EXTENSIONS) revert CustomsExtensionLimit();
        ++t.customsExtensionsUsed;
        t.lockExpirationTimestamp += CUSTOMS_EXTENSION_DURATION;
        t.state = TradeState.CUSTOMS_HOLD_EXTENDED;
        emit CustomsHoldExtended(tradeId, customsNoticeHash, t.customsExtensionsUsed, t.lockExpirationTimestamp);
    }

    function submitArrivalAttestation(uint256 tradeId, bytes32 arrivalProofSha256) external {
        Trade storage t = _trade(tradeId);
        _requireTransit(t);
        _requireClearingAgent(t);
        if (t.incoterm == Incoterm.FOB_LOADING_PORT) revert InvalidIncoterm();
        _requireHash(arrivalProofSha256);
        t.arrivalAttestationHash = arrivalProofSha256;
        t.inspectionDeadline = _now(t) + t.inspectionWindowSeconds;
        t.state = TradeState.INSPECTION_WINDOW;
        emit ArrivalAttested(tradeId, arrivalProofSha256, t.inspectionDeadline);
    }

    function confirmDeliveryAndRelease(uint256 tradeId) external nonReentrant {
        Trade storage t = _trade(tradeId);
        _requireState(t, TradeState.INSPECTION_WINDOW);
        if (t.timersFrozen) revert TimersFrozen();
        if (msg.sender != t.buyer && _now(t) < t.inspectionDeadline) revert DeadlineNotReached();
        if (_quarantineIfUnclean(t)) return;
        _release(t);
    }

    function claimTimeoutRefund(uint256 tradeId) external nonReentrant {
        Trade storage t = _trade(tradeId);
        if (t.state != TradeState.PARTIALLY_FUNDED && t.state != TradeState.FUNDED_IN_TRANSIT
            && t.state != TradeState.CUSTOMS_HOLD_EXTENDED) revert InvalidState(tradeId, t.state);
        if (t.timersFrozen) revert TimersFrozen();
        if (_now(t) < t.lockExpirationTimestamp) revert DeadlineNotReached();
        if (_quarantineIfUnclean(t)) return;
        (uint256 fx, uint256 escrow) = _paidFees(t);
        uint256 refund = t.fundedPrincipal + fx;
        t.state = TradeState.SETTLED_REFUNDED;
        _pay(t.buyer, refund);
        _pay(feeTreasury, escrow);
        emit TradeRefunded(tradeId, refund, escrow);
    }

    /// @dev Authority is the trade's designated key, not a global arbitrator-role override.
    function liquidateDefault(uint256 tradeId) external nonReentrant {
        Trade storage t = _trade(tradeId);
        _requireState(t, TradeState.PARTIALLY_FUNDED);
        if (msg.sender != t.arbitrator) revert UnauthorizedCaller();
        if (_quarantineIfUnclean(t)) return;
        t.state = TradeState.DEFAULT_LIQUIDATED;
        _pay(t.seller, t.fundedPrincipal);
        emit DefaultLiquidated(tradeId, t.fundedPrincipal);
    }

    function raiseDispute(uint256 tradeId, bytes32 initialEvidenceHash) external {
        Trade storage t = _trade(tradeId);
        if (t.state != TradeState.PARTIALLY_FUNDED && t.state != TradeState.FUNDED_IN_TRANSIT
            && t.state != TradeState.CUSTOMS_HOLD_EXTENDED && t.state != TradeState.INSPECTION_WINDOW) {
            revert InvalidState(tradeId, t.state);
        }
        if (msg.sender != t.buyer && msg.sender != t.seller) revert UnauthorizedCaller();
        _requireHash(initialEvidenceHash);
        t.timersFrozen = true;
        t.disputeOpenedAt = _now(t);
        disputeEvidence[tradeId].push(initialEvidenceHash);
        t.state = TradeState.DISPUTED_MULTISIG;
        emit DisputeRaised(tradeId, msg.sender, initialEvidenceHash);
    }

    function submitDisputeEvidence(uint256 tradeId, bytes32 evidenceSha256) external {
        Trade storage t = _trade(tradeId);
        _requireState(t, TradeState.DISPUTED_MULTISIG);
        if (_now(t) > t.disputeOpenedAt + DISPUTE_EVIDENCE_WINDOW) revert EvidenceWindowClosed();
        if (msg.sender != t.buyer && msg.sender != t.seller && msg.sender != t.consolidator
            && msg.sender != t.clearingAgent && msg.sender != t.arbitrator) revert UnauthorizedCaller();
        _requireHash(evidenceSha256);
        disputeEvidence[tradeId].push(evidenceSha256);
        emit DisputeEvidenceSubmitted(tradeId, msg.sender, evidenceSha256);
    }

    function signDisputeRuling(uint256 tradeId, DisputeOutcome outcome, uint16 sellerBps)
        external nonReentrant
    {
        Trade storage t = _trade(tradeId);
        _requireState(t, TradeState.DISPUTED_MULTISIG);
        if (msg.sender != t.buyer && msg.sender != t.seller && msg.sender != t.arbitrator) {
            revert UnauthorizedCaller();
        }
        if (outcome == DisputeOutcome.NONE
            || (outcome == DisputeOutcome.PROPORTIONAL_SPLIT && sellerBps > MAX_BPS)) revert InvalidRuling();
        bytes32 rulingHash = keccak256(abi.encode(outcome, sellerBps));
        if (rulingApprovals[tradeId][rulingHash][msg.sender]) revert AlreadyApproved();
        rulingApprovals[tradeId][rulingHash][msg.sender] = true;
        uint256 count = ++rulingApprovalCounts[tradeId][rulingHash];
        emit DisputeRulingSigned(tradeId, rulingHash, msg.sender, count);
        if (count < 2) return;
        if (_quarantineIfUnclean(t)) return;
        _resolveDispute(t, outcome, sellerBps);
    }

    function quarantineTrade(uint256 tradeId, string calldata reason) external onlyRole(COMPLIANCE_ROLE) {
        Trade storage t = _trade(tradeId);
        if (t.state != TradeState.FUNDED_IN_TRANSIT && t.state != TradeState.CUSTOMS_HOLD_EXTENDED
            && t.state != TradeState.INSPECTION_WINDOW && t.state != TradeState.DISPUTED_MULTISIG) {
            revert InvalidState(tradeId, t.state);
        }
        _quarantine(t, reason);
    }

    function resolveQuarantine(uint256 tradeId, address destination, bytes32 regulatoryOrderHash)
        external onlyRole(COMPLIANCE_ROLE) nonReentrant
    {
        Trade storage t = _trade(tradeId);
        _requireState(t, TradeState.QUARANTINED_COMPLIANCE);
        if (destination == address(0)) revert ZeroAddress();
        if (destination == address(this)) revert InvalidDestination();
        _requireHash(regulatoryOrderHash);
        (uint256 fx, uint256 escrow) = _paidFees(t);
        uint256 amount = t.fundedPrincipal + fx + escrow;
        t.state = destination == t.seller ? TradeState.SETTLED_RELEASED : TradeState.SETTLED_REFUNDED;
        _pay(destination, amount);
        emit QuarantineResolved(tradeId, destination, regulatoryOrderHash, amount);
    }

    /// @notice TESTNET DEMO ONLY: privileged callers can accelerate every deadline of this trade.
    /// @dev timersFrozen blocks normal exits, not the evidence clock or privileged demo clock.
    function demoAdvanceTime(uint256 tradeId, uint256 secondsToAdvance) external {
        if (!hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) _checkRole(DEMO_OPERATOR_ROLE, msg.sender);
        Trade storage t = _trade(tradeId);
        t.demoTimeOffset += secondsToAdvance;
        emit DemoTimeAdvanced(tradeId, secondsToAdvance, t.demoTimeOffset);
    }

    function getTrade(uint256 tradeId) external view returns (Trade memory) {
        return _trade(tradeId);
    }

    function getDisputeEvidence(uint256 tradeId) external view returns (bytes32[] memory) {
        _trade(tradeId);
        return disputeEvidence[tradeId];
    }

    function getEffectiveTimestamp(uint256 tradeId) external view returns (uint256) {
        return _now(_trade(tradeId));
    }

    function getRulingApprovalCount(uint256 tradeId, DisputeOutcome outcome, uint16 sellerBps)
        external view returns (uint256)
    {
        _trade(tradeId);
        return rulingApprovalCounts[tradeId][keccak256(abi.encode(outcome, sellerBps))];
    }

    function _resolveDispute(Trade storage t, DisputeOutcome outcome, uint16 sellerBps) private {
        uint256 arbFee = Math.mulDiv(t.fundedPrincipal, ARBITRATION_FEE_BPS, MAX_BPS);
        uint256 netPrincipal = t.fundedPrincipal - arbFee;
        (uint256 fx, uint256 escrow) = _paidFees(t);
        uint256 sellerShare;
        uint256 buyerShare;
        uint256 treasuryAmount;
        if (outcome == DisputeOutcome.FULL_RELEASE) {
            sellerShare = netPrincipal;
            treasuryAmount = fx + escrow;
            t.state = TradeState.SETTLED_RELEASED;
        } else if (outcome == DisputeOutcome.FULL_REFUND) {
            buyerShare = netPrincipal;
            treasuryAmount = escrow;
            t.state = TradeState.SETTLED_REFUNDED;
        } else {
            sellerShare = Math.mulDiv(netPrincipal, sellerBps, MAX_BPS);
            buyerShare = netPrincipal - sellerShare;
            treasuryAmount = fx + escrow;
            t.state = TradeState.SETTLED_SPLIT;
        }
        // All accounting and the terminal state are fixed before any outgoing transfer.
        _pay(arbitrationFeeTreasury, arbFee);
        _pay(t.seller, sellerShare);
        _pay(t.buyer, buyerShare + (outcome == DisputeOutcome.FULL_REFUND ? fx : 0));
        _pay(feeTreasury, treasuryAmount);
        // Shares report principal only; refundable FX is not a share of netPrincipal.
        emit DisputeResolved(t.id, outcome, sellerShare, buyerShare, arbFee);
    }

    function _release(Trade storage t) private {
        (uint256 fx, uint256 escrow) = _paidFees(t);
        t.state = TradeState.SETTLED_RELEASED;
        _pay(t.seller, t.fundedPrincipal);
        _pay(feeTreasury, fx + escrow);
        emit TradeReleased(t.id, t.fundedPrincipal, fx + escrow);
    }

    function _quarantineIfUnclean(Trade storage t) private returns (bool) {
        if (compliance.isToctouClean(t.buyer, t.seller)) return false;
        _quarantine(t, "TOCTOU sanctions check failed");
        return true;
    }

    function _quarantine(Trade storage t, string memory reason) private {
        t.timersFrozen = true;
        t.state = TradeState.QUARANTINED_COMPLIANCE;
        emit TradeQuarantined(t.id, reason);
    }

    function _checkFundingCompliance(Trade storage t, bytes32 ivms101Hash) private view {
        _requireCompliant(t.buyer, t.seller);
        // Third-party funding is allowed, but an unverified/sanctioned payer cannot fund trades.
        if (msg.sender != t.buyer) _requireCompliant(msg.sender, t.seller);
        _requireTravelRuleHash(t.principalAmount, ivms101Hash);
    }

    function _requireCompliant(address buyer, address seller) private view {
        (bool ok, string memory reason) = compliance.isTradeCompliant(buyer, seller);
        if (!ok) revert TradeNotCompliant(reason);
    }

    function _requireTravelRuleHash(uint256 principal, bytes32 hash) private pure {
        if (principal >= TRAVEL_RULE_THRESHOLD) _requireHash(hash);
    }

    function _requireHash(bytes32 hash) private pure {
        if (hash == bytes32(0)) revert MissingHash();
    }

    function _validateSeller(address seller) private view {
        if (seller == address(0)) revert ZeroAddress();
        if (seller == msg.sender) revert SameBuyerAndSeller();
    }

    function _requireClearingAgent(Trade storage t) private view {
        if (msg.sender != t.clearingAgent) revert UnauthorizedCaller();
        if (!compliance.isVerifiedClearingAgent(msg.sender)) revert UnverifiedClearingAgent();
    }

    function _requireTransit(Trade storage t) private view {
        if (t.state != TradeState.FUNDED_IN_TRANSIT && t.state != TradeState.CUSTOMS_HOLD_EXTENDED) {
            revert InvalidState(t.id, t.state);
        }
    }

    function _requireState(Trade storage t, TradeState expected) private view {
        if (t.state != expected) revert InvalidState(t.id, t.state);
    }

    function _trade(uint256 tradeId) private view returns (Trade storage t) {
        if (tradeId == 0 || tradeId > tradeCount) revert UnknownTrade(tradeId);
        return trades[tradeId];
    }

    function _now(Trade storage t) private view returns (uint256) {
        return block.timestamp + t.demoTimeOffset;
    }

    function _paidFees(Trade storage t) private view returns (uint256 fx, uint256 escrow) {
        if (feesFunded[t.id]) return (t.fxFeeAmount, t.escrowFeeAmount);
        return (0, 0);
    }

    function _collect(uint256 amount) private {
        uint256 previousBalance = settlementToken.balanceOf(address(this));
        settlementToken.safeTransferFrom(msg.sender, address(this), amount);
        uint256 currentBalance = settlementToken.balanceOf(address(this));
        if (currentBalance < previousBalance || currentBalance - previousBalance != amount) {
            revert UnsupportedTransferAmount();
        }
    }

    function _pay(address destination, uint256 amount) private {
        if (amount != 0) settlementToken.safeTransfer(destination, amount);
    }
}
