export type MonthlyVolumeBand = '$10k–$50k' | '$50k–$250k' | '$250k–$1M' | '$1M+';

export type CallCorridorOption =
  | 'Kenya ↔ China RMB'
  | 'Kenya ↔ UAE AED'
  | 'Kenya → EAC';

export interface CallRequestRecord {
  id: string; // CALL-2026-XXXX
  fullName: string;
  companyName: string;
  workEmail: string;
  phoneWhatsApp: string;
  monthlyVolume: MonthlyVolumeBand;
  primaryCorridor: CallCorridorOption;
  preferredSlotEat: string;
  createdAt: string;
  status: 'SCHEDULED' | 'CALLBACK_PENDING';
}

export interface CreateCallRequestInput {
  fullName: string;
  companyName: string;
  workEmail: string;
  phoneWhatsApp: string;
  monthlyVolume: MonthlyVolumeBand;
  primaryCorridor: CallCorridorOption;
  preferredSlotEat: string;
}

export type CashOutPhaseMode = 'PHASE_1_TRUST' | 'PHASE_2_3_OTC';

export type CashOutDestinationType =
  | 'OWN_WHITELISTED_BANK'
  | 'MPESA_MOBILE_MONEY'
  | 'THIRD_PARTY_KE_BANK';

export interface WhitelistedBankAccount {
  id: string;
  businessId: string;
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  branchCode: string;
  swiftCode: string;
  addedAtMs: number;
  coolingOffEndsAtMs: number; // 0 = unlocked; > Date.now() = 24h lock active
  isDefault: boolean;
  verifiedAgainstCr12: boolean;
  directorAlertDispatched: boolean;
}

export interface CashOutRecord {
  id: string;
  businessId: string;
  businessName: string;
  phaseMode: CashOutPhaseMode;
  destinationBankId: string;
  destinationBankName: string;
  destinationAccountNumber: string;
  railUsed: string;
  amountUsd: number;
  amountKes: number;
  railFeeKes: number;
  domesticProcessingFeeUsd: number;
  otcSpreadUsd: number;
  netPayoutKes: number;
  status: 'SETTLED_INSTANT' | 'QUEUED_KEPSS_NEXT_DAY';
  trmStatus: 'CLEAR' | 'NOT_REQUIRED_DOMESTIC';
  ivms101Ref?: string;
  createdAt: string;
}

export type WormApiEndpoint =
  | 'POST /v1/payouts/withdraw'
  | 'POST /v1/bank-accounts/whitelist'
  | 'POST /v1/treasury/auto-sweep'
  | 'POST /v1/treasury/corporate-sweep';

export interface WormEndpointAuditRecord {
  id: string;
  timestamp: string;
  endpoint: WormApiEndpoint;
  httpStatus: 200 | 403 | 422;
  actorLabel: string;
  entityRef: string;
  railUsed: string;
  coolingOffStatus: string;
  ledgerVarianceUsd: number;
  summary: string;
  wormSha256: string;
}

export type BucketBGovernanceCap = 'PHASE_2_40_60' | 'PHASE_3_80_20';

export interface AdminTreasuryYieldState {
  // Bucket A — Active Phase 1 Corporate Treasury (Own Retained Fees ONLY)
  bucketASweptUsd: number;
  bucketALastSweepAt: string | null;
  bucketAAnnualizedApyPct: number;

  // Bucket B — Phase 2/3 Client Float Yield Simulator (LOCKED OFF in Phase 1)
  bucketBSimulatorEnabled: boolean;
  bucketBGovernanceCap: BucketBGovernanceCap;
  bucketBTvlUsd: number;
  bucketBCircuitBreakerTripped: boolean;
  bucketBDepegPriceUsd: number;
  bucketBLastAtomicRecallSec: number | null;
  bucketBLastRecallAt: string | null;
}

export type Phase23RefundChoice = 'RETAIN_USD' | 'REVERSE_OFFRAMP_KES';