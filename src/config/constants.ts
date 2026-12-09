export const REFERENCE_FX = {
  KES_PER_USD: 130.08,
  CNY_PER_USD: 6.6646,
  AED_PER_USD: 3.6725,
} as const;

export const FEE_RULES = {
  // Mode 2 Protected Trade Escrow (1.25% blended all-in)
  MODE_2_FX_SPREAD_BPS: 75,        // 0.75% ($375 on $50k)
  MODE_2_ESCROW_WORKFLOW_BPS: 50,  // 0.50% ($250 on $50k)
  MODE_2_BLENDED_BPS: 125,         // 1.25% ($625 on $50k)

  // Mode 1 Direct B2B Repeat Settlement (0.90% midpoint; 0.85%-1.00% band)
  MODE_1_FX_MIDPOINT_BPS: 90,      // 0.90% ($450 on $50k)
  MODE_1_ESCROW_BPS: 0,

  // Consolidator Embedded Channel Revenue Share (0.25% default; 0.20%-0.50% range)
  CONSOLIDATOR_REV_SHARE_DEFAULT_BPS: 25, // $125 on $50k

  // Dispute Arbitration Neutrality Fee (deducted FIRST from gross disputed principal)
  ARBITRATION_NEUTRALITY_BPS: 100, // 1.00% ($500 on $50k)

  // Direct Costs per $50k trade
  KE_BANK_TRUST_RAIL_USD: 50,
  ASIA_UAE_OTC_PAYOUT_USD: 50,
  COMPLIANCE_APIS_USD: 5,

  // Phase 1 VASP Hard Yield Fence
  CLIENT_FLOAT_YIELD_USD: 0 as const,

  // Kenyan Bank Comparison Baseline (for Surface 0 & RFQ savings display)
  LEGACY_BANK_SPREAD_PCT: 5.5,
  LEGACY_SWIFT_WIRE_USD: 65,
} as const;

/**
 * Locked Kenya 2026 Statutory Tax Rules on VASP / Digital Payment Fees:
 * - 10% Excise Duty (Kenya Excise Duty Act, First Schedule — effective July 1, 2025)
 * - 16% KRA VAT on (Fee + Excise) base (Kenya Finance Act 2026 — effective July 1, 2026)
 */
export const KRA_TAX_RULES = {
  EXCISE_DUTY_RATE: 0.10,
  VAT_RATE: 0.16,
  ZAWIRA_KENYA_ENTITY: 'Zawira Payments Ltd (Nairobi, Kenya)',
  ZAWIRA_PARENT_ENTITY: 'Zawira Inc. (Delaware C-Corp)',
  ZAWIRA_KRA_PIN: 'P052398411Z',
  VASP_LICENSE_REF: 'CBK-VASP-2025/LN134-APP-019',
} as const;

export const COMPLIANCE_LIMITS = {
  MAKER_CHECKER_THRESHOLD_USD: 5_000,
  TRAVEL_RULE_THRESHOLD_USD: 1_000,
  DARAJA_MAX_TX_KES: 250_000,
  DARAJA_MAX_DAILY_KES: 500_000,
  REQUIRED_KYB_TIER: 2,
  RFQ_LOCK_MINUTES: 15,
  DEFAULT_ESCROW_LOCK_DAYS: 30,
  CUSTOMS_EXTENSION_DAYS: 30,
  MAX_CUSTOMS_EXTENSIONS: 2,
  MIN_INSPECTION_HOURS: 48,
  MAX_INSPECTION_HOURS: 72,
  DISPUTE_EVIDENCE_DAYS: 7,
  WAR_ROOM_SLA_MINUTES: 15,
  DEFAULT_ALIVE_MONTHLY_BURN_USD: 4_000,
} as const;

export const DEMO_ACTOR_ADDRESSES = {
  // Distinct Ethereum/Arc addresses so Arbitrator !== Buyer !== Seller (onchain invariant)
  BUYER_DEPLOYER: '0xdabab8caadd18f2d223007f994b6bdc8f09be2d7' as `0x${string}`,
  SUPPLIER_CHINA: '0x2222222222222222222222222222222222222222' as `0x${string}`,
  SUPPLIER_UAE: '0x3333333333333333333333333333333333333333' as `0x${string}`,
  CONSOLIDATOR_GZ: '0xdabab8caadd18f2d223007f994b6bdc8f09be2d7' as `0x${string}`,
  CLEARING_AGENT_MBA: '0xdabab8caadd18f2d223007f994b6bdc8f09be2d7' as `0x${string}`,
  ARBITRATOR_KEY3: '0x9999999999999999999999999999999999999999' as `0x${string}`,
} as const;