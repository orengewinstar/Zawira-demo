import { COMPLIANCE_LIMITS } from '@/config/constants';
import {
  TradeState,
  type ActorRole,
  type FundingRail,
  type Incoterm,
  type TradeMode,
  type TradeOrder,
} from '@/types/domain';

export interface GuardResult {
  ok: boolean;
  code?: string;
  message?: string;
}

export interface StateMeta {
  state: TradeState;
  label: string;
  shortLabel: string;
  description: string;
  isTerminal: boolean;
  isPhase3Preview?: boolean;
  tone: 'slate' | 'emerald' | 'amber' | 'rose' | 'sky';
}

export const TRADE_STATE_META: Record<TradeState, StateMeta> = {
  [TradeState.CREATED]: {
    state: TradeState.CREATED,
    label: 'Created (Awaiting Approval & Funding)',
    shortLabel: 'Created',
    description: 'Order logged with 15-min Multi-OTC RFQ rate lock.',
    isTerminal: false,
    tone: 'sky',
  },
  [TradeState.PARTIALLY_FUNDED]: {
    state: TradeState.PARTIALLY_FUNDED,
    label: 'Partially Funded (Phase 3 Preview — 20/80 eBL)',
    shortLabel: 'Partially Funded',
    description: 'Phase 3 20/80 eBL deposit preview state; awaits balance settlement.',
    isTerminal: false,
    isPhase3Preview: true,
    tone: 'amber',
  },
  [TradeState.FUNDED_IN_TRANSIT]: {
    state: TradeState.FUNDED_IN_TRANSIT,
    label: 'Funded — Escrow Locked in Transit',
    shortLabel: 'Funded / In Transit',
    description: '100% principal locked on Arc Testnet ($0 Client Yield VASP ring-fenced).',
    isTerminal: false,
    tone: 'amber',
  },
  [TradeState.CUSTOMS_HOLD_EXTENDED]: {
    state: TradeState.CUSTOMS_HOLD_EXTENDED,
    label: 'Customs Hold Extended (+30d)',
    shortLabel: 'Customs Hold',
    description: 'Verified Mombasa clearing agent extended escrow lock (+30d, max 2).',
    isTerminal: false,
    tone: 'amber',
  },
  [TradeState.INSPECTION_WINDOW]: {
    state: TradeState.INSPECTION_WINDOW,
    label: 'Buyer Inspection Window (48–72h)',
    shortLabel: 'Inspection Window',
    description: 'Cargo arrived at Mombasa; auto-releases on expiry if uncontested.',
    isTerminal: false,
    tone: 'sky',
  },
  [TradeState.DISPUTED_MULTISIG]: {
    state: TradeState.DISPUTED_MULTISIG,
    label: 'Disputed — 2-of-3 Multi-Sig Arbitration',
    shortLabel: 'Disputed (2-of-3)',
    description: 'All release/timeout timers frozen. 7-day SHA-256 evidence window open.',
    isTerminal: false,
    tone: 'rose',
  },
  [TradeState.SETTLED_RELEASED]: {
    state: TradeState.SETTLED_RELEASED,
    label: 'Settled — Released to Supplier',
    shortLabel: 'Settled (Released)',
    description: 'Terminal state. Onshore RMB/AED payout completed and ledger balanced.',
    isTerminal: true,
    tone: 'emerald',
  },
  [TradeState.SETTLED_REFUNDED]: {
    state: TradeState.SETTLED_REFUNDED,
    label: 'Settled — Refunded to Importer',
    shortLabel: 'Settled (Refunded)',
    description: 'Terminal state. Principal (+ unexecuted FX fee on timeout) returned.',
    isTerminal: true,
    tone: 'emerald',
  },
  [TradeState.SETTLED_SPLIT]: {
    state: TradeState.SETTLED_SPLIT,
    label: 'Settled — 2-of-3 Proportional Split',
    shortLabel: 'Settled (Split)',
    description: 'Terminal state. Multi-sig split executed after 1.00% arbitration fee.',
    isTerminal: true,
    tone: 'emerald',
  },
  [TradeState.DEFAULT_LIQUIDATED]: {
    state: TradeState.DEFAULT_LIQUIDATED,
    label: 'Default Liquidated (Phase 3 Preview — 20/80 eBL)',
    shortLabel: 'Default Liquidated',
    description: 'Terminal Phase 3 eBL liquidation state.',
    isTerminal: true,
    isPhase3Preview: true,
    tone: 'rose',
  },
  [TradeState.CANCELLED]: {
    state: TradeState.CANCELLED,
    label: 'Cancelled ($0 Ledger Movement)',
    shortLabel: 'Cancelled',
    description: 'Terminal state. Order cancelled or 15-min RFQ expired prior to funding.',
    isTerminal: true,
    tone: 'slate',
  },
  [TradeState.QUARANTINED_COMPLIANCE]: {
    state: TradeState.QUARANTINED_COMPLIANCE,
    label: 'Quarantined — TOCTOU Sanctions Freeze',
    shortLabel: 'Quarantined',
    description: 'Frozen by ApexCompliance TOCTOU firewall pending regulatory clearance.',
    isTerminal: false,
    tone: 'rose',
  },
};

/**
 * Deterministic 12-state allowed transition map synced 100% with deployed ApexEscrow.sol
 * (including Arc Studio safety upgrades: TOCTOU quarantine on active states, FOB origin attestation from customs hold).
 */
export const ALLOWED_TRANSITIONS: Record<TradeState, TradeState[]> = {
  [TradeState.CREATED]: [
    TradeState.PARTIALLY_FUNDED,
    TradeState.FUNDED_IN_TRANSIT,
    TradeState.SETTLED_RELEASED, // Mode 1 atomic settleDirect() only
    TradeState.CANCELLED,
  ],
  [TradeState.PARTIALLY_FUNDED]: [
    TradeState.FUNDED_IN_TRANSIT,
    TradeState.DISPUTED_MULTISIG,
    TradeState.DEFAULT_LIQUIDATED,
    TradeState.SETTLED_REFUNDED,
    TradeState.QUARANTINED_COMPLIANCE,
  ],
  [TradeState.FUNDED_IN_TRANSIT]: [
    TradeState.CUSTOMS_HOLD_EXTENDED,
    TradeState.INSPECTION_WINDOW,
    TradeState.SETTLED_RELEASED, // FOB origin attestation only
    TradeState.DISPUTED_MULTISIG,
    TradeState.SETTLED_REFUNDED, // Post-30d timeout only
    TradeState.QUARANTINED_COMPLIANCE,
  ],
  [TradeState.CUSTOMS_HOLD_EXTENDED]: [
    TradeState.CUSTOMS_HOLD_EXTENDED, // Extension #2 (max 2)
    TradeState.INSPECTION_WINDOW,     // Cleared Mombasa DAP/CIF customs -> Inspection Window
    TradeState.SETTLED_RELEASED,      // FOB origin attestation allowed post-extension per contract
    TradeState.DISPUTED_MULTISIG,
    TradeState.SETTLED_REFUNDED,      // Post-extended expiry
    TradeState.QUARANTINED_COMPLIANCE,
  ],
  [TradeState.INSPECTION_WINDOW]: [
    TradeState.SETTLED_RELEASED, // Buyer confirm or 48-72h expiry
    TradeState.DISPUTED_MULTISIG,
    TradeState.QUARANTINED_COMPLIANCE,
  ],
  [TradeState.DISPUTED_MULTISIG]: [
    TradeState.SETTLED_RELEASED, // 2-of-3 quorum
    TradeState.SETTLED_REFUNDED, // 2-of-3 quorum
    TradeState.SETTLED_SPLIT,    // 2-of-3 quorum
    TradeState.QUARANTINED_COMPLIANCE,
  ],
  [TradeState.SETTLED_RELEASED]: [],
  [TradeState.SETTLED_REFUNDED]: [],
  [TradeState.SETTLED_SPLIT]: [],
  [TradeState.DEFAULT_LIQUIDATED]: [],
  [TradeState.CANCELLED]: [],
  [TradeState.QUARANTINED_COMPLIANCE]: [
    // Strictly Compliance Override (resolveQuarantine) ONLY
    TradeState.SETTLED_RELEASED,
    TradeState.SETTLED_REFUNDED,
  ],
};

export function isTerminalState(state: TradeState): boolean {
  return TRADE_STATE_META[state].isTerminal;
}

export function canTransition(
  from: TradeState,
  to: TradeState,
  opts?: { mode?: TradeMode; incoterm?: Incoterm; isComplianceOverride?: boolean }
): GuardResult {
  if (isTerminalState(from)) {
    return {
      ok: false,
      code: 'TERMINAL_STATE_LOCKED',
      message: `State ${TRADE_STATE_META[from].shortLabel} is terminal; all further mutations deterministically revert.`,
    };
  }

  if (from === TradeState.QUARANTINED_COMPLIANCE && !opts?.isComplianceOverride) {
    return {
      ok: false,
      code: 'QUARANTINED_FROZEN',
      message:
        'Funds are frozen in QUARANTINED_COMPLIANCE by the TOCTOU sanctions firewall. Standard release/refund calls revert until explicit regulatory clearance.',
    };
  }

  const allowed = ALLOWED_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    return {
      ok: false,
      code: 'FORBIDDEN_TRANSITION',
      message: `Forbidden transition: ${TRADE_STATE_META[from].shortLabel} -> ${TRADE_STATE_META[to].shortLabel} violates the 12-state ApexEscrow state machine.`,
    };
  }

  if (
    from === TradeState.CREATED &&
    to === TradeState.SETTLED_RELEASED &&
    opts?.mode !== 'MODE_1_DIRECT'
  ) {
    return {
      ok: false,
      code: 'MODE_2_CANNOT_SKIP_ESCROW',
      message: 'Mode 2 Protected Trade Escrow cannot jump directly from CREATED to SETTLED_RELEASED.',
    };
  }

  if (
    (from === TradeState.FUNDED_IN_TRANSIT || from === TradeState.CUSTOMS_HOLD_EXTENDED) &&
    to === TradeState.SETTLED_RELEASED &&
    opts?.incoterm !== 'FOB_LOADING_PORT'
  ) {
    return {
      ok: false,
      code: 'DAP_REQUIRES_INSPECTION_WINDOW',
      message:
        'DAP/CIF shipments (including cleared Mombasa customs holds) must transition into the 48–72h INSPECTION_WINDOW before release.',
    };
  }

  return { ok: true };
}

/**
 * 100% Raw PDF Ban Guard (TRD Section 2 & 6)
 */
export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB client-side cap
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];

export function validateNoRawPdfUpload(
  fileName: string,
  mimeType?: string,
  fileSizeBytes?: number
): GuardResult {
  const lower = fileName.trim().toLowerCase();
  const mime = (mimeType || '').trim().toLowerCase();

  // 1. Hard Raw PDF Ban (both extension AND MIME type)
  if (lower.endsWith('.pdf') || mime === 'application/pdf' || mime.includes('pdf')) {
    return {
      ok: false,
      code: 'RAW_PDF_BANNED',
      message:
        'RAW PDF UPLOAD BLOCKED: Zawira enforces a 100% Raw PDF Ban on cargo & dispute proofs. Upload geotagged JPEG, PNG, or WebP evidence hashed with SHA-256.',
    };
  }

  // 2. Strict safe image format allowlist (extension + MIME)
  const hasAllowedExt = ALLOWED_IMAGE_EXTS.some((ext) => lower.endsWith(ext));
  const hasAllowedMime = !mime || ALLOWED_IMAGE_MIMES.has(mime);
  if (!hasAllowedExt || !hasAllowedMime) {
    return {
      ok: false,
      code: 'UNSAFE_FILE_TYPE',
      message:
        'UNSUPPORTED FILE FORMAT: Only safe image formats (JPEG, PNG, WebP) are permitted for geotagged cargo & dispute proofs.',
    };
  }

  // 3. Client-side 10 MB file size cap
  if (typeof fileSizeBytes === 'number' && Number.isFinite(fileSizeBytes)) {
    if (fileSizeBytes <= 0 || fileSizeBytes > MAX_UPLOAD_SIZE_BYTES) {
      return {
        ok: false,
        code: 'FILE_TOO_LARGE',
        message: 'FILE SIZE BLOCKED: Evidence image must be between 1 byte and 10 MB.',
      };
    }
  }

  return { ok: true };
}

/**
 * Safaricom M-Pesa Daraja 3.0 Rail Cap Guard (<= KES 250,000/tx)
 */
export function validateFundingRail(rail: FundingRail, amountKes: number): GuardResult {
  if (rail === 'MPESA_DARAJA' && amountKes > COMPLIANCE_LIMITS.DARAJA_MAX_TX_KES) {
    return {
      ok: false,
      code: 'DARAJA_CAP_EXCEEDED',
      message: `M-Pesa Daraja 3.0 is strictly capped at KES ${COMPLIANCE_LIMITS.DARAJA_MAX_TX_KES.toLocaleString()}/tx (KES 500,000/day) for small ancillary/arbitration fees only. Trade principal must fund via 1st-name Corporate RTGS or PesaLink.`,
    };
  }
  return { ok: true };
}

/**
 * KYB Tier >= 2 Guard
 */
export function validateKybGate(kybTier: number): GuardResult {
  if (kybTier < COMPLIANCE_LIMITS.REQUIRED_KYB_TIER) {
    return {
      ok: false,
      code: 'KYB_TIER_TOO_LOW',
      message: `SmileID/Prembly KYB Tier ${COMPLIANCE_LIMITS.REQUIRED_KYB_TIER} (CR12, KRA PIN, UBO >= 20%) is required before creating or funding trades. Current tier: ${kybTier}.`,
    };
  }
  return { ok: true };
}

/**
 * Funding Guard: checks RFQ 15-min expiry, Maker-Checker >$5k RBAC, Daraja cap, and state
 */
export function validateOrderFunding(
  order: TradeOrder,
  nowMs: number,
  kybTier: number
): GuardResult {
  const kyb = validateKybGate(kybTier);
  if (!kyb.ok) return kyb;

  const rail = validateFundingRail(order.fundingRail, order.totalBuyerKesInclTax);
  if (!rail.ok) return rail;

  if (order.state === TradeState.CREATED && nowMs > order.rfq.expiresAtMs) {
    return {
      ok: false,
      code: 'RFQ_EXPIRED',
      message:
        '15-minute Multi-OTC RFQ rate lock has expired. Cancel this order ($0 ledger movement) or request a fresh RFQ quote.',
    };
  }

  if (
    order.principalUsd > COMPLIANCE_LIMITS.MAKER_CHECKER_THRESHOLD_USD &&
    (!order.makerChecker.passkeySigned || !order.makerChecker.whatsappConfirmed)
  ) {
    return {
      ok: false,
      code: 'MAKER_CHECKER_REQUIRED',
      message:
        'Anti-WhatsApp-Hijack RBAC: Orders above $5,000 require CFO WebAuthn Passkey signature AND Meta HMAC-SHA256 WhatsApp confirmation prior to funding.',
    };
  }

  return { ok: true };
}

/**
 * Customs Hold Guard: Strictly KYB-vetted Mombasa Clearing Agent role + MAX_CUSTOMS_EXTENSIONS = 2
 */
export function validateCustomsExtension(order: TradeOrder, actorRole: ActorRole): GuardResult {
  if (actorRole !== 'CLEARING_AGENT') {
    return {
      ok: false,
      code: 'CLEARING_AGENT_ONLY',
      message:
        'Phase 1 Security Rule: Triggering a +30-day customs hold extension requires the KYB-vetted Mombasa Clearing Agent role (buyers cannot unilaterally extend).',
    };
  }

  if (
    order.state !== TradeState.FUNDED_IN_TRANSIT &&
    order.state !== TradeState.CUSTOMS_HOLD_EXTENDED
  ) {
    return {
      ok: false,
      code: 'INVALID_CUSTOMS_STATE',
      message: 'Customs hold extensions are only valid in FUNDED_IN_TRANSIT or CUSTOMS_HOLD_EXTENDED.',
    };
  }

  if (order.customsExtensionsUsed >= COMPLIANCE_LIMITS.MAX_CUSTOMS_EXTENSIONS) {
    return {
      ok: false,
      code: 'MAX_CUSTOMS_EXTENSIONS_REACHED',
      message: `MAX_CUSTOMS_EXTENSIONS (${COMPLIANCE_LIMITS.MAX_CUSTOMS_EXTENSIONS}) reached. Unresolved shipments must move to DISPUTED_MULTISIG or SETTLED_REFUNDED after lock expiry.`,
    };
  }

  return { ok: true };
}

/**
 * Timeout Refund Guard: Checks timers not frozen and lockExpirationMs elapsed
 */
export function validateTimeoutRefund(order: TradeOrder, nowMs: number): GuardResult {
  if (order.timersFrozen || order.state === TradeState.DISPUTED_MULTISIG) {
    return {
      ok: false,
      code: 'TIMERS_FROZEN',
      message: 'Timeout refunds are strictly blocked while timers are frozen in DISPUTED_MULTISIG or QUARANTINED_COMPLIANCE.',
    };
  }

  if (
    order.state !== TradeState.FUNDED_IN_TRANSIT &&
    order.state !== TradeState.CUSTOMS_HOLD_EXTENDED &&
    order.state !== TradeState.PARTIALLY_FUNDED
  ) {
    return {
      ok: false,
      code: 'INVALID_TIMEOUT_STATE',
      message: 'Timeout refund is only permitted from FUNDED_IN_TRANSIT, CUSTOMS_HOLD_EXTENDED, or PARTIALLY_FUNDED.',
    };
  }

  if (!order.lockExpirationMs || nowMs < order.lockExpirationMs) {
    return {
      ok: false,
      code: 'LOCK_NOT_EXPIRED',
      message:
        'Escrow lock expiration timestamp has not elapsed yet. Early buyer refunds revert to protect overseas suppliers.',
    };
  }

  return { ok: true };
}

/**
 * Inspection Release Guard: Buyer CFO can confirm immediately; anyone can trigger auto-release after 48-72h expiry
 */
export function validateInspectionRelease(
  order: TradeOrder,
  actorRole: ActorRole,
  nowMs: number
): GuardResult {
  if (order.state !== TradeState.INSPECTION_WINDOW) {
    return {
      ok: false,
      code: 'NOT_IN_INSPECTION',
      message: 'Order is not currently in INSPECTION_WINDOW.',
    };
  }

  if (order.timersFrozen) {
    return {
      ok: false,
      code: 'TIMERS_FROZEN',
      message: 'Inspection release blocked because timers are frozen.',
    };
  }

  const expired = Boolean(order.inspectionDeadlineMs && nowMs >= order.inspectionDeadlineMs);
  if (actorRole !== 'CFO' && !expired) {
    return {
      ok: false,
      code: 'AWAITING_BUYER_OR_EXPIRY',
      message:
        'Only the Importer CFO can release early during the 48–72h Inspection Window. Auto-release unlocks automatically when the timer hits 00:00.',
    };
  }

  return { ok: true };
}