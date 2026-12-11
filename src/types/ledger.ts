export type AccountCategory = 'ASSET' | 'LIABILITY' | 'REVENUE' | 'COST';

export type AccountCode =
  | '1010' // 1st-Name KE Bank Trust Sub-Accounts (NCBA/Equity/Family)
  | '1020' // Arc Escrow Contract Ring-Fenced Principal ($0 Yield)
  | '1030' // Zawira Corporate USD Fee Account (Bucket A)
  | '1040' // Zawira Arbitration Fee Account
  | '2010' // Client Escrow Principal Liability
  | '2015' // Client Available Wallet Liability (1:1 Ring-Fenced)
  | '2020' // Deferred FX Spread Holding
  | '2030' // Deferred Escrow Fee Holding
  | '2040' // KRA Statutory Excise Duty Payable (10%)
  | '2050' // KRA Statutory VAT Payable (16%)
  | '2060' // Consolidator Rev-Share Payable (0.25%)
  | '2070' // Rail & Compliance Vendors Payable
  | '4010' // FX Spread Share Revenue
  | '4020' // B2B Escrow Workflow Revenue
  | '4030' // Dispute Arbitration Neutrality Revenue
  | '4080' // Corporate Treasury Yield Revenue (Bucket A — Circle USYC, Own Funds)
  | '4090' // Client Float Yield Revenue (LOCKED $0.00 Phase 1 VASP)
  | '5010' // KE Bank/PSP Trust Rail Cost ($50)
  | '5020' // Asia/UAE OTC Payout Rail Cost ($50)
  | '5030' // Compliance APIs Cost ($5)
  | '5040'; // Consolidator Rev-Share Expense (0.25%)

export interface AccountDefinition {
  code: AccountCode;
  name: string;
  category: AccountCategory;
  normalBalance: 'DEBIT' | 'CREDIT';
  vaspRingFenced?: boolean;
}

export interface JournalLine {
  accountCode: AccountCode;
  accountName: string;
  category: AccountCategory;
  debitUsd: number;
  creditUsd: number;
  memo?: string;
}

export interface JournalEntry {
  id: string;
  timestamp: string;
  orderId: string;
  orderRef: string;
  eventType:
    | 'WALLET_TOPUP'
    | 'ESCROW_FUNDING'
    | 'MODE_1_DIRECT_SETTLEMENT'
    | 'ESCROW_RELEASE_SETTLEMENT'
    | 'TIMEOUT_REFUND_OPTION_B'
    | 'DISPUTE_RULING_SETTLEMENT'
    | 'COMPLIANCE_QUARANTINE_FREEZE'
    | 'COMPLIANCE_QUARANTINE_RESOLUTION'
    | 'PARTIAL_FUNDING_PREVIEW'
    | 'CORPORATE_CASHOUT'
    | 'IDLE_TRUST_AUTO_SWEEP'
    | 'CORPORATE_USYC_YIELD_REDEMPTION';
  description: string;
  lines: JournalLine[];
  totalDebitsUsd: number;
  totalCreditsUsd: number;
  varianceUsd: number;
  txHash?: string;
}

export interface LedgerSummary {
  totalDebitsUsd: number;
  totalCreditsUsd: number;
  varianceUsd: number;
  isBalanced: boolean;
  totalAssetsUsd: number;
  totalLiabilitiesUsd: number;
  totalRevenueUsd: number;
  totalDirectCostsUsd: number;
  netContributionUsd: number;
  clientFloatYieldUsd: 0;
  balancesByAccount: Record<AccountCode, number>;
}

export interface KraEtimsInvoice {
  cuInvoiceNumber: string;
  idfReference: string;
  issuedAt: string;
  orderRef: string;
  supplierEntity: string;
  supplierPin: string;
  buyerEntity: string;
  buyerKraPin: string;
  corridor: string;
  tradeModeLabel: string;
  principalUsd: number;
  fxRateKesPerUsd: number;
  fxFeeUsd: number;
  escrowFeeUsd: number;
  arbitrationFeeUsd: number;
  taxableFeeBaseUsd: number;
  exciseDutyRatePct: 10;
  exciseDutyUsd: number;
  vatBaseUsd: number;
  vatRatePct: 16;
  vatUsd: number;
  totalTaxUsd: number;
  totalFeeInclTaxUsd: number;
  totalFeeInclTaxKes: number;
  qrVerificationHash: string;
}