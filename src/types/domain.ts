export type ActorRole =
  | 'ACCOUNTANT'
  | 'CFO'
  | 'CONSOLIDATOR'
  | 'CLEARING_AGENT'
  | 'SUPPLIER'
  | 'ARBITRATOR';

export type TradeMode = 'MODE_1_DIRECT' | 'MODE_2_ESCROW';

export type Incoterm =
  | 'FOB_LOADING_PORT'
  | 'DAP_BUYER_WAREHOUSE'
  | 'CIF_DESTINATION';

export type AcquisitionChannel = 'DIRECT' | 'EMBEDDED_CONSOLIDATOR';

export type OriginationChannel = 'DIRECT' | 'PARTNER_REFERRAL';

export type PartnerRoleType = 'CONSOLIDATOR' | 'CLEARING_AGENT';

export type PartnerKybStageStatus = 'CLEARED' | 'IN_PROGRESS' | 'PENDING';

export type PartnerCommissionPayoutRole =
  | 'ORIGINATOR_AND_VERIFIER'
  | 'ORIGINATOR_TAIL'
  | 'ACTIVE_VERIFIER'
  | 'ORIGINATION_CREDIT';

export interface PartnerCommissionPayout {
  partnerId: string;
  partnerName: string;
  role: PartnerCommissionPayoutRole;
  bps: number;
  usd: number;
  label: string;
}

export type CorridorCode = 'KE_CN' | 'KE_AE';

export type PayoutCurrency = 'RMB' | 'AED';

export type FundingRail = 'RTGS' | 'PESALINK' | 'MPESA_DARAJA' | 'ZAWIRA_BALANCE';

export type CounterpartyType = 'EXTERNAL_TRUST_LINK' | 'ZAWIRA_NETWORK';

export type SupplierLanguage = 'en' | 'zh' | 'ar' | 'tr';

export enum TradeState {
  CREATED = 0,
  PARTIALLY_FUNDED = 1,
  FUNDED_IN_TRANSIT = 2,
  CUSTOMS_HOLD_EXTENDED = 3,
  INSPECTION_WINDOW = 4,
  DISPUTED_MULTISIG = 5,
  SETTLED_RELEASED = 6,
  SETTLED_REFUNDED = 7,
  SETTLED_SPLIT = 8,
  DEFAULT_LIQUIDATED = 9,
  CANCELLED = 10,
  QUARANTINED_COMPLIANCE = 11,
}

export type DisputeOutcome =
  | 'NONE'
  | 'FULL_RELEASE'
  | 'FULL_REFUND'
  | 'PROPORTIONAL_SPLIT';

export interface LogisticsPartnerProfile {
  partnerId: string;
  legalName: string;
  shortName: string;
  roleType: PartnerRoleType;
  hubLocation: string;
  corridorFocus: string;
  mode2RevShareBps: number;
  mode1TailBps: number;
  settlementRail: string;
  licenseRef: string;
  contactDesk: string;
}

export interface PartnerKybReferral {
  id: string;
  partnerId: string;
  partnerName: string;
  importerTagId: string;
  companyName: string;
  kraPin: string;
  cr12Ref: string;
  directorContact: string;
  submittedAtIso: string;
  elapsedMinutes: number;
  slaTargetHours: number;
  stages: {
    cr12Kra: PartnerKybStageStatus;
    smileIdUbo: PartnerKybStageStatus;
    trmAml: PartnerKybStageStatus;
  };
  status: 'PENDING_REVIEW' | 'KYB_TIER_2_CLEARED';
  clearedAtIso?: string;
  clearedDurationLabel?: string;
}

export interface NetworkBusiness {
  businessId: string;
  handle: string;
  legalName: string;
  city: string;
  country: string;
  kybTier: 2 | 3;
  viban: string;
  corridor: CorridorCode;
  isSameCurrencyKe: boolean;
  settlementCurrency: PayoutCurrency | 'USD';
  walletAddress: `0x${string}`;
}

export interface WalletTopUpRecord {
  id: string;
  timestamp: string;
  bankName: string;
  rail: 'RTGS' | 'PESALINK' | 'MPESA_DARAJA';
  vibanRef: string;
  amountUsd: number;
  amountKes: number;
  trmRiskScore: number;
  status: 'CREDITED' | 'BLOCKED_TRM';
  txHash?: string;
  explorerUrl?: string;
  txMode?: 'LIVE_ARC_TESTNET' | 'SIMULATED_FALLBACK';
}

export interface CorporateKybProfile {
  companyName: string;
  registrationNumber: string;
  kraPin: string;
  uboVerified: boolean;
  uboNames: string[];
  kybTier: 0 | 1 | 2;
  smileIdReference: string;
  verifiedAt?: string;
  trustBank:
    | 'NCBA Bank Kenya'
    | 'Equity Bank Kenya'
    | 'Family Bank Kenya'
    | 'KCB Bank Kenya'
    | 'Stanbic Bank Kenya';
  trustAccountName: string;
  trustAccountNumber: string;
  rtgsSwiftCode: string;
  pesalinkAlias: string;
  walletAddress: `0x${string}`;
}

export interface OtcDeskQuote {
  deskId: string;
  deskName: string;
  jurisdiction: string;
  regulator: string;
  side: 'EAST_AFRICA_ONRAMP' | 'ASIA_UAE_OFFRAMP';
  spreadBps: number;
  effectiveRate: number;
  etaMinutes: string;
  isWinner: boolean;
}

export interface MultiOtcRfq {
  quoteId: string;
  corridor: CorridorCode;
  fxRateKesPerUsd: number;
  payoutCurrency: PayoutCurrency;
  payoutRatePerUsd: number;
  wholesaleSpreadBps: number;
  winningEastAfricaDesk: string;
  winningAsiaUaeDesk: string;
  desks: OtcDeskQuote[];
  lockedAtMs: number;
  expiresAtMs: number;
}

export interface MakerCheckerApproval {
  required: boolean;
  makerName: string;
  makerSubmittedAt?: string;
  checkerName?: string;
  passkeySigned: boolean;
  passkeyAssertionId?: string;
  whatsappConfirmed: boolean;
  whatsappHmacRef?: string;
  approvedAt?: string;
}

export interface ComplianceChecks {
  kybTierPassed: boolean;
  trmFundingStatus: 'PENDING' | 'CLEAR' | 'FLAGGED';
  trmFundingRiskScore?: number;
  ivms101Required: boolean;
  ivms101Hash?: `0x${string}`;
  notabeneTransferId?: string;
  trmPreReleaseStatus: 'PENDING' | 'CLEAR' | 'FLAGGED';
  quarantineReason?: string;
  quarantinedAt?: string;
  regulatoryOrderHash?: `0x${string}`;
}

export interface AttestationRecord {
  id: string;
  type: 'ORIGIN_WAREHOUSE_RECEIPT' | 'PORT_ARRIVAL_PROOF' | 'CUSTOMS_HOLD_NOTICE';
  submittedByRole: 'CONSOLIDATOR' | 'CLEARING_AGENT';
  submittedByName: string;
  locationLabel: string;
  geoCoordinates: string;
  fileName: string;
  mimeType: string;
  sha256Hash: `0x${string}`;
  checklistConfirmed: boolean;
  notes: string;
  submittedAt: string;
}

export interface DisputeEvidenceItem {
  id: string;
  submittedByRole: ActorRole;
  submittedByName: string;
  fileName: string;
  mimeType: string;
  description: string;
  sha256Hash: `0x${string}`;
  submittedAt: string;
}

export interface DisputeSignature {
  keyRole: 'BUYER' | 'SELLER' | 'ARBITRATOR';
  signerName: string;
  outcome: DisputeOutcome;
  sellerBps: number;
  signedAt: string;
  txHash?: string;
}

export interface DisputeCase {
  openedAtMs: number;
  evidenceDeadlineMs: number;
  raisedBy: 'BUYER' | 'SELLER';
  reason: string;
  evidence: DisputeEvidenceItem[];
  copilotSummary: string;
  copilotRecommendedSplitSellerBps: number;
  copilotConfidence: number;
  signatures: DisputeSignature[];
  resolvedOutcome: DisputeOutcome;
  resolvedSellerBps?: number;
  arbitrationFeeUsd?: number;
  sellerPayoutUsd?: number;
  buyerRefundUsd?: number;
}

export interface OnchainTxRecord {
  id: string;
  action: string;
  txHash: string;
  mode: 'LIVE_ARC_TESTNET' | 'SIMULATED_FALLBACK';
  timestamp: string;
  explorerUrl: string;
  gasToken: 'USDC (Native Arc Gas)';
  note?: string;
}

export interface StateTransitionEvent {
  id: string;
  from: TradeState | null;
  to: TradeState;
  actorRole: ActorRole;
  actorName: string;
  timestamp: string;
  summary: string;
  txHash?: string;
}

export interface TradeOrder {
  id: string;
  orderRef: string;
  onchainTradeId?: number;
  invoiceNumber: string;
  cargoDescription: string;
  mode: TradeMode;
  incoterm: Incoterm;
  channel: AcquisitionChannel;
  originationChannel?: OriginationChannel;
  originatingPartnerId?: string;
  originatingPartnerName?: string;
  partnerTagId?: string;
  verifyingPartnerId?: string;
  verifyingPartnerName?: string;
  partnerCommissionBps?: number;
  partnerCommissionUsd?: number;
  partnerCommissionPayouts?: PartnerCommissionPayout[];
  commissionSplitNote?: string;
  hsCode?: string;
  cartonCount?: number;
  idfUcrRef?: string;
  buyerKraPin?: string;
  corridor: CorridorCode;
  payoutCurrency: PayoutCurrency;
  counterpartyType?: CounterpartyType;
  networkBusinessId?: string;
  networkHandle?: string;
  state: TradeState;
  createdAtMs: number;
  fundedAtMs?: number;
  lockExpirationMs?: number;
  inspectionWindowHours: number;
  inspectionDeadlineMs?: number;
  customsExtensionsUsed: number;
  timersFrozen: boolean;

  buyerCompany: string;
  buyerAddress: `0x${string}`;
  supplierCompany: string;
  supplierCity: string;
  supplierBankRef: string;
  supplierAddress: `0x${string}`;
  consolidatorName: string;
  consolidatorHub: string;
  consolidatorAddress: `0x${string}`;
  clearingAgentName: string;
  clearingAgentAddress: `0x${string}`;
  arbitratorAddress: `0x${string}`;

  principalUsd: number;
  fundedPrincipalUsd: number;
  fxFeeUsd: number;
  escrowFeeUsd: number;
  blendedFeeUsd: number;
  kraExciseUsd: number;
  kraVatUsd: number;
  totalTaxUsd: number;
  consolidatorRevShareBps: number;
  consolidatorRevShareUsd: number;
  fxRateKesPerUsd: number;
  payoutRatePerUsd: number;
  totalBuyerKesExclTax: number;
  totalBuyerKesInclTax: number;
  supplierPayoutFiat: number;

  rfq: MultiOtcRfq;
  makerChecker: MakerCheckerApproval;
  fundingRail: FundingRail;
  bankReference?: string;
  lastPaymentError?: string;
  compliance: ComplianceChecks;
  attestations: AttestationRecord[];
  dispute?: DisputeCase;
  onchainTxs: OnchainTxRecord[];
  history: StateTransitionEvent[];
  supplierPayoutSettledAt?: string;
}

export interface WarRoomTicket {
  id: string;
  orderRef?: string;
  raisedByRole: ActorRole;
  subject: string;
  slaTargetMinutes: number;
  createdAt: string;
  status: 'DISPATCHED' | 'RESOLVED';
  assignedLead: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  timestamp: string;
  orderRef?: string;
}