# Zawira Phase 1 Smart Contract Specification (Arc Testnet)

Solidity 0.8.24 + OpenZeppelin + Foundry. Deploy and wire 3 contracts on Arc Testnet:
1. `contracts/MockSettlementUSDC.sol`
2. `contracts/ApexCompliance.sol`
3. `contracts/ApexEscrow.sol`

## 1. MockSettlementUSDC.sol
- OpenZeppelin ERC20 with 6 decimals ("Zawira Settlement USDC", symbol "zUSDC").
- Public demo function `faucetMint(address to, uint256 amount)` capped at `1_000_000e6` per call so demo wallets can fund $50,000 trades on Arc Testnet while paying Arc native USDC gas.

## 2. ApexCompliance.sol
- Uses OpenZeppelin `AccessControl` (`DEFAULT_ADMIN_ROLE`, `COMPLIANCE_ROLE`).
- Storage:
  - `mapping(address => uint8) public kybTier;` (Tier >= 2 required to create/fund trades)
  - `mapping(address => bool) public isSanctioned;` (TOCTOU TRM Labs sanctions flag)
  - `mapping(address => bool) public isVerifiedConsolidator;` (Guangzhou/Yiwu origin verifier)
  - `mapping(address => bool) public isVerifiedClearingAgent;` (Mombasa port agent)
- Admin/Compliance setters: `setKybTier`, `setSanctioned`, `setConsolidator`, `setClearingAgent`, and a batch helper `configureDemoActor(address actor, uint8 tier, bool sanctioned, bool consolidator, bool clearingAgent)` for quick setup.
- View function `isTradeCompliant(address buyer, address seller) external view returns (bool ok, string memory reason)`: returns false if `kybTier[buyer] < 2`, `isSanctioned[buyer]`, or `isSanctioned[seller]`.
- View function `isToctouClean(address buyer, address seller) external view returns (bool)`: returns `!isSanctioned[buyer] && !isSanctioned[seller]`.

## 3. ApexEscrow.sol
- Uses OpenZeppelin `ReentrancyGuard`, `SafeERC20`, and `AccessControl` (`DEFAULT_ADMIN_ROLE`, `ARBITRATOR_ROLE`, `COMPLIANCE_ROLE`, `DEMO_OPERATOR_ROLE`).
- Zero-Yield Phase 1 VASP Invariant: `uint256 public constant CLIENT_FLOAT_YIELD_BPS = 0;` — strictly zero DeFi/yield hooks; principal sits ring-fenced inside the contract.
- Immutable/configurable addresses: `IERC20 public immutable settlementToken`, `ApexCompliance public immutable compliance`, `address public feeTreasury`, `address public arbitrationFeeTreasury`.

### Enums
- `enum TradeMode { DIRECT_MODE_1, ESCROW_MODE_2 }`
- `enum Incoterm { FOB_LOADING_PORT, DAP_BUYER_WAREHOUSE, CIF_DESTINATION }`
- `enum DisputeOutcome { NONE, FULL_RELEASE, FULL_REFUND, PROPORTIONAL_SPLIT }`
- `enum TradeState` (EXACT 12 deterministic states in order 0..11):
  - `0: CREATED`
  - `1: PARTIALLY_FUNDED`
  - `2: FUNDED_IN_TRANSIT`
  - `3: CUSTOMS_HOLD_EXTENDED`
  - `4: INSPECTION_WINDOW`
  - `5: DISPUTED_MULTISIG`
  - `6: SETTLED_RELEASED`
  - `7: SETTLED_REFUNDED`
  - `8: SETTLED_SPLIT`
  - `9: DEFAULT_LIQUIDATED`
  - `10: CANCELLED`
  - `11: QUARANTINED_COMPLIANCE`

### Constants
- `RFQ_LOCK_DURATION = 15 minutes`
- `DEFAULT_LOCK_DURATION = 30 days`
- `CUSTOMS_EXTENSION_DURATION = 30 days`
- `MAX_CUSTOMS_EXTENSIONS = 2`
- `MIN_INSPECTION_WINDOW = 48 hours`
- `MAX_INSPECTION_WINDOW = 72 hours`
- `DISPUTE_EVIDENCE_WINDOW = 7 days`
- `ARBITRATION_FEE_BPS = 100` (1.00% flat)
- `TRAVEL_RULE_THRESHOLD = 1_000e6` ($1,000 in 6-decimal USDC)
- `MAX_BPS = 10_000`

### Trade Struct Fields
- `uint256 id`, `TradeMode mode`, `Incoterm incoterm`, `TradeState state`
- `address buyer`, `address seller`, `address consolidator`, `address clearingAgent`, `address arbitrator`
- `uint256 principalAmount`, `uint256 fundedPrincipal`, `uint256 fxFeeAmount`, `uint256 escrowFeeAmount`
- `uint256 inspectionWindowSeconds` (48h..72h)
- `uint256 createdAt`, `uint256 rfqExpiresAt`, `uint256 lockExpirationTimestamp`, `uint256 inspectionDeadline`, `uint256 disputeOpenedAt`
- `uint256 demoTimeOffset` (TESTNET DEMO ONLY: virtual seconds added to `block.timestamp` via `getEffectiveTimestamp(id)` so live demo time fast-forward works on Arc Testnet)
- `uint8 customsExtensionsUsed`
- `bytes32 ivms101Hash`, `bytes32 originAttestationHash`, `bytes32 arrivalAttestationHash`
- `bool timersFrozen`

### Strict 12-State Transition & Business Rules (revert on all forbidden transitions)
1. `createOrder(TradeMode mode, Incoterm incoterm, address seller, address consolidator, address clearingAgent, address arbitrator, uint256 principalAmount, uint256 fxFeeAmount, uint256 escrowFeeAmount, uint256 inspectionWindowSeconds)`:
   - Requires `compliance.kybTier(msg.sender) >= 2`, `!compliance.isSanctioned(msg.sender)`, `!compliance.isSanctioned(seller)`, `principalAmount > 0`, `inspectionWindowSeconds` between 48h and 72h.
   - If `mode == ESCROW_MODE_2`, requires `compliance.isVerifiedConsolidator(consolidator)`.
   - Sets state = `CREATED`, `rfqExpiresAt = block.timestamp + RFQ_LOCK_DURATION`. Emits `OrderCreated`.
2. `cancelOrder(uint256 tradeId)`:
   - Only from `CREATED`. Callable by `buyer` or `DEFAULT_ADMIN_ROLE` (or anyone if RFQ expired). Moves to `CANCELLED`.
3. `fundPartial(uint256 tradeId, uint256 partialPrincipal, bytes32 ivms101Hash)` (Phase 3 20/80 eBL preview):
   - Only from `CREATED`. Checks `effectiveNow <= rfqExpiresAt`, `compliance.isTradeCompliant(buyer, seller)`, `partialPrincipal > 0 && partialPrincipal < principalAmount`, and `ivms101Hash != bytes32(0)` if `principalAmount >= TRAVEL_RULE_THRESHOLD`.
   - Transfers `partialPrincipal` from `msg.sender`, sets `fundedPrincipal = partialPrincipal`, `lockExpirationTimestamp = effectiveNow + DEFAULT_LOCK_DURATION`, state = `PARTIALLY_FUNDED`.
4. `fundOrder(uint256 tradeId, bytes32 ivms101Hash)`:
   - Only from `CREATED` or `PARTIALLY_FUNDED`.
   - If `CREATED`, checks `effectiveNow <= rfqExpiresAt`. Checks `compliance.isTradeCompliant(buyer, seller)` and `ivms101Hash != bytes32(0)` if `principalAmount >= TRAVEL_RULE_THRESHOLD`.
   - Transfers remaining `(principalAmount - fundedPrincipal) + fxFeeAmount + escrowFeeAmount` from `msg.sender`.
   - Sets `fundedPrincipal = principalAmount`, `lockExpirationTimestamp = effectiveNow + DEFAULT_LOCK_DURATION`, state = `FUNDED_IN_TRANSIT`. Emits `OrderFunded`.
5. `settleDirect(address seller, uint256 principalAmount, uint256 fxFeeAmount, bytes32 ivms101Hash)` (Mode 1 Atomic Direct B2B Settlement):
   - Checks `compliance.isTradeCompliant(msg.sender, seller)` (KYB >= 2 + TOCTOU clean) and `ivms101Hash != bytes32(0)` if `principalAmount >= TRAVEL_RULE_THRESHOLD`.
   - Atomically transfers `principalAmount` from `msg.sender` to `seller` and `fxFeeAmount` from `msg.sender` to `feeTreasury`.
   - Stores completed `Trade` record with `mode = DIRECT_MODE_1`, `state = SETTLED_RELEASED`, emits `DirectSettled`.
6. `submitOriginAttestation(uint256 tradeId, bytes32 warehouseReceiptSha256)`:
   - Only `trade.consolidator` (must be verified in `ApexCompliance`) when state == `FUNDED_IN_TRANSIT`. Requires `warehouseReceiptSha256 != bytes32(0)`.
   - Stores `originAttestationHash`.
   - Runs TOCTOU check `!compliance.isToctouClean(buyer, seller)`: if sanctioned, immediately transitions to `QUARANTINED_COMPLIANCE`, sets `timersFrozen = true`, emits `TradeQuarantined`, and returns without releasing.
   - If clean and `incoterm == FOB_LOADING_PORT`: transfers `fundedPrincipal` to `seller`, `fxFeeAmount + escrowFeeAmount` to `feeTreasury`, transitions to `SETTLED_RELEASED`, emits `TradeReleased`.
   - If clean and `DAP`/`CIF`: stays `FUNDED_IN_TRANSIT` and emits `OriginAttested`.
7. `extendCustomsHold(uint256 tradeId, bytes32 customsNoticeHash)`:
   - STRICTLY `trade.clearingAgent` (must be `isVerifiedClearingAgent`; buyer CANNOT call).
   - Allowed ONLY from `FUNDED_IN_TRANSIT` or `CUSTOMS_HOLD_EXTENDED`.
   - Requires `customsExtensionsUsed < MAX_CUSTOMS_EXTENSIONS (2)`.
   - Increments `customsExtensionsUsed`, adds `CUSTOMS_EXTENSION_DURATION` (30 days) to `lockExpirationTimestamp`, sets state = `CUSTOMS_HOLD_EXTENDED`, emits `CustomsHoldExtended`.
8. `submitArrivalAttestation(uint256 tradeId, bytes32 arrivalProofSha256)`:
   - Strictly `trade.clearingAgent` (verified) when state == `FUNDED_IN_TRANSIT` or `CUSTOMS_HOLD_EXTENDED`, for DAP/CIF orders.
   - Sets `arrivalAttestationHash`, `inspectionDeadline = effectiveNow + inspectionWindowSeconds`, state = `INSPECTION_WINDOW`, emits `ArrivalAttested`.
9. `confirmDeliveryAndRelease(uint256 tradeId)`:
   - Only from `INSPECTION_WINDOW` and `!timersFrozen`.
   - Callable by `buyer` immediately OR by anyone once `effectiveNow >= inspectionDeadline`.
   - Runs TOCTOU check: if sanctioned, transitions to `QUARANTINED_COMPLIANCE`, sets `timersFrozen = true`, emits `TradeQuarantined`, returns without releasing.
   - If clean: transfers `fundedPrincipal` to `seller`, `fxFeeAmount + escrowFeeAmount` to `feeTreasury`, transitions to `SETTLED_RELEASED`, emits `TradeReleased`.
10. `claimTimeoutRefund(uint256 tradeId)`:
    - Allowed ONLY from `PARTIALLY_FUNDED`, `FUNDED_IN_TRANSIT`, or `CUSTOMS_HOLD_EXTENDED`.
    - Requires `!timersFrozen` and `effectiveNow >= lockExpirationTimestamp`.
    - Refund Rule (Option B): transfers `fundedPrincipal` + `fxFeeAmount` (if funded) to `buyer`, transfers `escrowFeeAmount` (if funded) to `feeTreasury`, transitions to `SETTLED_REFUNDED`, emits `TradeRefunded`.
11. `liquidateDefault(uint256 tradeId)` (Phase 3 preview):
    - Strictly `trade.arbitrator` from `PARTIALLY_FUNDED` -> `DEFAULT_LIQUIDATED`; sends `fundedPrincipal` to `seller`.
12. `raiseDispute(uint256 tradeId, bytes32 initialEvidenceHash)`:
    - Callable by `buyer` or `seller` from `PARTIALLY_FUNDED`, `FUNDED_IN_TRANSIT`, `CUSTOMS_HOLD_EXTENDED`, or `INSPECTION_WINDOW`.
    - Sets `timersFrozen = true`, `disputeOpenedAt = effectiveNow`, pushes `initialEvidenceHash` into `disputeEvidence[tradeId]`, sets state = `DISPUTED_MULTISIG`, emits `DisputeRaised`.
13. `submitDisputeEvidence(uint256 tradeId, bytes32 evidenceSha256)`:
    - Only in `DISPUTED_MULTISIG`, within `disputeOpenedAt + DISPUTE_EVIDENCE_WINDOW` (7 days). Callable by `buyer`, `seller`, `consolidator`, `clearingAgent`, or `arbitrator`. Appends hash and emits `DisputeEvidenceSubmitted`.
14. `signDisputeRuling(uint256 tradeId, DisputeOutcome outcome, uint16 sellerBps)`:
    - Only in `DISPUTED_MULTISIG`. Callable ONLY by `buyer`, `seller`, or `arbitrator` (3 keys).
    - Requires `outcome != NONE`; if `PROPORTIONAL_SPLIT`, `sellerBps <= 10_000`.
    - Tracks approvals per `(tradeId, rulingHash = keccak256(abi.encode(outcome, sellerBps)))` so each key signs once.
    - When 2 distinct keys approve the same ruling:
      - First run TOCTOU check: if `!compliance.isToctouClean(buyer, seller)`, transition to `QUARANTINED_COMPLIANCE` and return!
      - Deduct flat 1.00% Arbitration Neutrality Fee FIRST from `fundedPrincipal`: `arbFee = (fundedPrincipal * ARBITRATION_FEE_BPS) / MAX_BPS`, transfer `arbFee` to `arbitrationFeeTreasury`.
      - `netPrincipal = fundedPrincipal - arbFee`.
      - If `FULL_RELEASE`: transfer `netPrincipal` to `seller`, `fxFeeAmount + escrowFeeAmount` to `feeTreasury`, state = `SETTLED_RELEASED`.
      - If `FULL_REFUND`: transfer `netPrincipal + fxFeeAmount` to `buyer`, `escrowFeeAmount` to `feeTreasury`, state = `SETTLED_REFUNDED`.
      - If `PROPORTIONAL_SPLIT`: `sellerShare = (netPrincipal * sellerBps) / MAX_BPS`, `buyerShare = netPrincipal - sellerShare`; transfer shares respectively; transfer `fxFeeAmount + escrowFeeAmount` to `feeTreasury`; state = `SETTLED_SPLIT`.
      - Emit `DisputeResolved(tradeId, outcome, sellerShare, buyerShare, arbFee)`.
15. `quarantineTrade(uint256 tradeId, string calldata reason)`:
    - Strictly `COMPLIANCE_ROLE` from `FUNDED_IN_TRANSIT`, `CUSTOMS_HOLD_EXTENDED`, `INSPECTION_WINDOW`, or `DISPUTED_MULTISIG`. Sets `timersFrozen = true`, state = `QUARANTINED_COMPLIANCE`, emits `TradeQuarantined`.
16. `resolveQuarantine(uint256 tradeId, address destination, bytes32 regulatoryOrderHash)`:
    - Strictly `COMPLIANCE_ROLE` from `QUARANTINED_COMPLIANCE`. Transfers `fundedPrincipal + fxFeeAmount + escrowFeeAmount` to `destination` and transitions to `SETTLED_REFUNDED` (or `SETTLED_RELEASED` if `destination == seller`), emits `QuarantineResolved`.
17. `demoAdvanceTime(uint256 tradeId, uint256 secondsToAdvance)`:
    - Strictly `DEMO_OPERATOR_ROLE` (or `DEFAULT_ADMIN_ROLE`), clearly documented as TESTNET DEMO ONLY. Increments `trades[tradeId].demoTimeOffset += secondsToAdvance` and emits `DemoTimeAdvanced`.
18. Read-only getters: `getTrade(uint256 tradeId)`, `getDisputeEvidence(uint256 tradeId)`, `getEffectiveTimestamp(uint256 tradeId)`, `getRulingApprovalCount(uint256 tradeId, DisputeOutcome outcome, uint16 sellerBps)`, and `tradeCount()`.

## Testing & Deployment Requirements
- Write comprehensive Foundry tests covering all 12 states, forbidden transition reverts, FOB instant release, DAP inspection + auto-release, Mode 1 `settleDirect()`, 2-of-3 multi-sig 85/15 split ($50,000 -> $500 arb fee, $42,075 seller, $7,425 buyer), max 2 customs extensions & clearing-agent-only guard, Option B timeout refund ($50,000 + $375 buyer / $250 treasury), and TOCTOU quarantine.
- Deploy `MockSettlementUSDC`, `ApexCompliance`, and `ApexEscrow` to Arc Testnet, configure the deployer address with `DEFAULT_ADMIN_ROLE`, `COMPLIANCE_ROLE`, `ARBITRATOR_ROLE`, `DEMO_OPERATOR_ROLE`, KYB Tier 2, verified consolidator, and verified clearing agent so immediate demo calls work out of the box, and report all deployed addresses, tx hashes, explorer links, and ABI file paths.
