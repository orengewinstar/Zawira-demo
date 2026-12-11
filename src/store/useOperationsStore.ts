import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { REFERENCE_FX } from '@/config/constants';
import { validateFinancialAmount } from '@/utils/sanitizeAmount';
import { useZawiraStore } from '@/store/useZawiraStore';
import type { JournalEntry, JournalLine } from '@/types/ledger';
import type {
  AdminTreasuryYieldState,
  BucketBGovernanceCap,
  CallRequestRecord,
  CashOutDestinationType,
  CashOutPhaseMode,
  CashOutRecord,
  CreateCallRequestInput,
  MorphoVaultTxRecord,
  Phase23RefundChoice,
  UsycAtmTxRecord,
  WhitelistedBankAccount,
  WormEndpointAuditRecord,
} from '@/types/operations';

const OPS_STORAGE_KEY = 'zawira-operations-state-v2';
const COOLING_OFF_MS = 24 * 60 * 60 * 1000;
const USYC_APY = 0.0465; // 4.65% APY Circle USYC T-Bill
const MORPHO_APY = 0.0505; // 5.05% APY Morpho Arc Vault
const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

function computeDeterministicSha256(seed: string): string {
  const chunks: string[] = [];
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let round = 0; round < 8; round += 1) {
    for (let i = 0; i < seed.length; i += 1) {
      const ch = seed.charCodeAt(i);
      h1 ^= ch + round * 19;
      h1 = Math.imul(h1, 16777619);
      h2 ^= (ch << 3) ^ (h1 >>> 5);
      h2 = Math.imul(h2, 2246822519);
    }
    chunks.push(((h1 ^ h2) >>> 0).toString(16).padStart(8, '0'));
  }
  return `0x${chunks.join('')}`;
}

function normalizeLegalName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

const INITIAL_CALL_REQUESTS: CallRequestRecord[] = [
  {
    id: 'CALL-2026-1042',
    fullName: 'David Kamau',
    companyName: 'Rift Valley Solar & Borehole Engineering Ltd',
    workEmail: 'dkamau@rvsolar.co.ke',
    phoneWhatsApp: '+254 722 419 880',
    monthlyVolume: '$250k–$1M',
    primaryCorridor: 'Kenya ↔ China RMB',
    preferredSlotEat: 'Tomorrow, 10:30 AM EAT',
    createdAt: '2026-12-09T09:40:00.000Z',
    status: 'SCHEDULED',
  },
];

const INITIAL_WHITELISTED_BANKS: WhitelistedBankAccount[] = [
  {
    id: 'wbank-savannah-ncba',
    businessId: 'biz-savannah',
    bankName: 'NCBA Bank Kenya',
    accountHolderName: 'Savannah Hardware & Solar Distributors Ltd',
    accountNumber: '01004489102201',
    branchCode: '07000 (Upper Hill Corporate)',
    swiftCode: 'CBAFKENX',
    addedAtMs: Date.now() - 12 * 86_400_000,
    coolingOffEndsAtMs: 0,
    isDefault: true,
    verifiedAgainstCr12: true,
    directorAlertDispatched: true,
  },
  {
    id: 'wbank-alfuttaim-enbd',
    businessId: 'biz-alfuttaim',
    bankName: 'Emirates NBD',
    accountHolderName: 'Al-Futtaim Industrial Trading LLC',
    accountNumber: 'AE440260001015448201',
    branchCode: 'DXB-CORP-01',
    swiftCode: 'EBILAEAD',
    addedAtMs: Date.now() - 20 * 86_400_000,
    coolingOffEndsAtMs: 0,
    isDefault: true,
    verifiedAgainstCr12: true,
    directorAlertDispatched: true,
  },
  {
    id: 'wbank-sunpeak-boc',
    businessId: 'biz-sunpeak',
    bankName: 'Bank of China HK',
    accountHolderName: 'Shenzhen SunPeak Power Technology Co., Ltd',
    accountNumber: 'CN88755901128840',
    branchCode: 'SZX-FTZ-88',
    swiftCode: 'BKCHCNBJ',
    addedAtMs: Date.now() - 18 * 86_400_000,
    coolingOffEndsAtMs: 0,
    isDefault: true,
    verifiedAgainstCr12: true,
    directorAlertDispatched: true,
  },
];

const INITIAL_TREASURY_YIELD: AdminTreasuryYieldState = {
  bucketASweptUsd: 0,
  bucketALastSweepAt: null,
  bucketAAnnualizedApyPct: 4.65,
  corporateLiquidUsdcUsd: 0,
  usycSharesHeld: 0,
  usycNavPriceUsd: 1.042,
  usycPrincipalBasisUsd: 0,
  usycAccruedDays: 0,
  usycTotalRealizedYieldUsd: 0,
  usycTxLog: [],

  bucketBSimulatorEnabled: false, // STRICTLY LOCKED OFF in Phase 1
  bucketBGovernanceCap: 'PHASE_2_40_60',
  bucketBTvlUsd: 500_000,
  bucketBCircuitBreakerTripped: false,
  bucketBDepegPriceUsd: 1.0,
  bucketBLastAtomicRecallSec: null,
  bucketBLastRecallAt: null,

  morphoDepositedUsd: 0,
  morphoSharesHeld: 0,
  morphoSharePriceUsd: 1.0,
  morphoUtilizationPct: 82,
  morphoAccruedDays: 0,
  morphoTxLog: [],
};

function buildBalancedCashOutJournal(params: {
  id: string;
  ref: string;
  eventType: 'CORPORATE_CASHOUT' | 'IDLE_TRUST_AUTO_SWEEP';
  description: string;
  grossAmountUsd: number;
  feeUsd: number;
  feeLabel?: string;
}): JournalEntry {
  const gross = round2(params.grossAmountUsd);
  const fee = round2(params.feeUsd);
  const netToBank = round2(Math.max(0, gross - fee));
  const lines: JournalLine[] = [
    {
      accountCode: '2015',
      accountName: 'Client Available Wallet Liability (1:1 Ring-Fenced)',
      category: 'LIABILITY',
      debitUsd: gross,
      creditUsd: 0,
      memo: `Debit client wallet liability for ${params.ref}`,
    },
    {
      accountCode: '1010',
      accountName: '1st-Name KE Bank Trust Sub-Accounts',
      category: 'ASSET',
      debitUsd: 0,
      creditUsd: netToBank,
      memo: `Outgoing payout to OWN_WHITELISTED_BANK (${params.ref})`,
    },
  ];

  if (fee > 0) {
    lines.push(
      {
        accountCode: '1010',
        accountName: '1st-Name KE Bank Trust Sub-Accounts',
        category: 'ASSET',
        debitUsd: 0,
        creditUsd: fee,
        memo: params.feeLabel ?? 'Domestic / OTC Cash-Out Processing Fee Transfer',
      },
      {
        accountCode: '1030',
        accountName: 'Zawira Corporate USD Fee Account (Bucket A)',
        category: 'ASSET',
        debitUsd: fee,
        creditUsd: 0,
        memo: params.feeLabel ?? 'Retained Cash-Out Processing Fee',
      },
      {
        accountCode: '4010',
        accountName: 'FX Spread Share Revenue',
        category: 'REVENUE',
        debitUsd: 0,
        creditUsd: fee,
        memo: params.feeLabel ?? 'Recognized Cash-Out Fee Revenue',
      }
    );
  }

  const totalDebitsUsd = round2(lines.reduce((acc, l) => acc + l.debitUsd, 0));
  const totalCreditsUsd = round2(lines.reduce((acc, l) => acc + l.creditUsd, 0));

  return {
    id: params.id,
    timestamp: new Date().toISOString(),
    orderId: params.id,
    orderRef: params.ref,
    eventType: params.eventType,
    description: params.description,
    lines,
    totalDebitsUsd,
    totalCreditsUsd,
    varianceUsd: round2(Math.abs(totalDebitsUsd - totalCreditsUsd)),
  };
}

function buildUsycYieldRedemptionJournal(params: {
  id: string;
  ref: string;
  realizedYieldUsd: number;
  txHash: string;
  description: string;
}): JournalEntry {
  const yieldAmt = round2(Math.max(0, params.realizedYieldUsd));
  const lines: JournalLine[] = [
    {
      accountCode: '1030',
      accountName: 'Zawira Corporate USD Fee Account (Bucket A)',
      category: 'ASSET',
      debitUsd: yieldAmt,
      creditUsd: 0,
      memo: `Circle USYC 24/7 ATM realized corporate yield credited (${params.ref})`,
    },
    {
      accountCode: '4080',
      accountName: 'Corporate Treasury Yield Revenue (Bucket A — Circle USYC)',
      category: 'REVENUE',
      debitUsd: 0,
      creditUsd: yieldAmt,
      memo: `Bucket A Corporate Treasury Yield recognized (Zero client funds; Acct 4090 = $0.00)`,
    },
  ];

  return {
    id: params.id,
    timestamp: new Date().toISOString(),
    orderId: params.id,
    orderRef: params.ref,
    eventType: 'CORPORATE_USYC_YIELD_REDEMPTION',
    description: params.description,
    lines,
    totalDebitsUsd: yieldAmt,
    totalCreditsUsd: yieldAmt,
    varianceUsd: 0,
    txHash: params.txHash,
  };
}

export interface OperationsActionResult {
  ok: boolean;
  message: string;
  httpStatus?: 200 | 403 | 422;
  recordId?: string;
}

interface OperationsStoreState {
  callRequests: CallRequestRecord[];
  idleTrustDays: number;
  whitelistedBanks: WhitelistedBankAccount[];
  monthlyCrossBorderRatio: number;
  kepssAfterHoursSim: boolean;
  cashOutRecords: CashOutRecord[];
  wormEndpointLogs: WormEndpointAuditRecord[];
  treasuryYield: AdminTreasuryYieldState;
  orderRefundChoices: Record<string, Phase23RefundChoice>;

  // Inbound Calls
  submitCallRequest: (input: CreateCallRequestInput) => CallRequestRecord;

  // FR-11 Cash-Out & Four Guardrails
  setIdleTrustDays: (days: number) => void;
  executeDay14AutoSweep: () => OperationsActionResult;
  addWhitelistedBank: (input: {
    bankName: string;
    accountHolderName: string;
    accountNumber: string;
    branchCode: string;
    swiftCode: string;
    makerCheckerConfirmed: boolean;
  }) => OperationsActionResult;
  clearAllCoolingOffLocks: () => void;
  toggleRoundTrippingSim: () => void;
  toggleKepssAfterHours: () => void;
  executeCorporateCashOut: (input: {
    phaseMode: CashOutPhaseMode;
    destinationType: CashOutDestinationType;
    bankId: string;
    amountUsd: number;
    makerCheckerConfirmed: boolean;
  }) => OperationsActionResult & { record?: CashOutRecord };
  setOrderRefundChoice: (orderId: string, choice: Phase23RefundChoice) => void;

  // Bucket A: Complete Circle USYC 24/7 ATM Treasury Desk (Active Phase 1 · Own Funds ONLY)
  allocateCorporateCapital: (amountUsd: number, sourceLabel: string) => OperationsActionResult;
  mintCircleUsyc: (amountUsd: number) => OperationsActionResult;
  accrueUsycYieldDays: (days: 30 | 90) => OperationsActionResult;
  redeemUsycToUsdc: () => OperationsActionResult;
  runWeeklyCorporateSweep: (availableProfitUsd: number) => OperationsActionResult;

  // Bucket B: Phase 2/3 Client Float Yield & Morpho Lending Vault Simulator (LOCKED OFF in Phase 1)
  setBucketBSimulatorEnabled: (enabled: boolean) => void;
  setBucketBGovernanceCap: (cap: BucketBGovernanceCap) => void;
  setBucketBTvlUsd: (tvlUsd: number) => void;
  deployFloatToMorphoVault: () => OperationsActionResult;
  accrueMorphoInterest30d: () => OperationsActionResult;
  triggerBucketBAtomicRecall: () => OperationsActionResult;
  triggerBucketBDepegBreaker: () => OperationsActionResult;
  resetBucketBBreaker: () => void;

  resetOperationsState: () => void;
}

function appendWormRecord(
  existing: WormEndpointAuditRecord[],
  entry: Omit<WormEndpointAuditRecord, 'id' | 'timestamp' | 'wormSha256'>
): WormEndpointAuditRecord[] {
  const id = `WORM-API-${Math.floor(100000 + Math.random() * 900000)}`;
  const timestamp = new Date().toISOString();
  const wormSha256 = computeDeterministicSha256(
    `${id}|${timestamp}|${entry.endpoint}|${entry.httpStatus}|${entry.entityRef}|${entry.summary}`
  );
  return [{ ...entry, id, timestamp, wormSha256 }, ...existing];
}

export const useOperationsStore = create<OperationsStoreState>()(
  persist(
    (set, get) => ({
      callRequests: INITIAL_CALL_REQUESTS,
      idleTrustDays: 3,
      whitelistedBanks: INITIAL_WHITELISTED_BANKS,
      monthlyCrossBorderRatio: 84,
      kepssAfterHoursSim: false,
      cashOutRecords: [],
      wormEndpointLogs: [],
      treasuryYield: INITIAL_TREASURY_YIELD,
      orderRefundChoices: {},

      submitCallRequest: (input) => {
        const refNum = Math.floor(2000 + Math.random() * 7999);
        const record: CallRequestRecord = {
          ...input,
          id: `CALL-2026-${refNum}`,
          createdAt: new Date().toISOString(),
          status: 'SCHEDULED',
        };
        set((s) => ({ callRequests: [record, ...s.callRequests] }));
        useZawiraStore
          .getState()
          .setBannerMessage(
            `Nairobi Trade Desk call booked (${record.id}) for ${record.companyName}.`
          );
        return record;
      },

      setIdleTrustDays: (days) => {
        const clamped = Math.max(0, Math.min(14, Math.round(days)));
        set({ idleTrustDays: clamped });
        if (clamped >= 11 && clamped < 14) {
          useZawiraStore
            .getState()
            .setBannerMessage(
              `T+14 Idle Trust Warning (Day ${clamped} of 14): 72 hours remaining before automated sweep to OWN_WHITELISTED_BANK (Legal Notice No. 134 Part XI).`
            );
        }
      },

      executeDay14AutoSweep: () => {
        const zawira = useZawiraStore.getState();
        const biz = zawira.getCurrentBusiness() ?? zawira.businessAccounts[0];
        if (!biz) {
          return { ok: false, message: 'No corporate business account available to sweep.' };
        }
        const sweepUsd = round2(biz.walletBalanceUsd);
        if (sweepUsd <= 0) {
          set({ idleTrustDays: 14 });
          return {
            ok: false,
            message: `${biz.legalName} has $0.00 idle trust balance to sweep.`,
          };
        }

        const banks = get().whitelistedBanks.filter((b) => b.businessId === biz.id);
        const destBank = banks.find((b) => b.isDefault) ?? banks[0] ?? {
          id: 'wbank-default',
          businessId: biz.id,
          bankName: biz.bankName,
          accountHolderName: biz.legalName,
          accountNumber: biz.viban,
          branchCode: 'CORP-HQ',
          swiftCode: 'CBAFKENX',
          addedAtMs: Date.now(),
          coolingOffEndsAtMs: 0,
          isDefault: true,
          verifiedAgainstCr12: true,
          directorAlertDispatched: true,
        };

        const amountKes = round2(sweepUsd * REFERENCE_FX.KES_PER_USD);
        const isSameBank = destBank.bankName.toLowerCase() === biz.bankName.toLowerCase();
        const railUsed = isSameBank
          ? `Same-Bank Book Transfer (${destBank.bankName} · T+14 Auto-Sweep)`
          : amountKes <= 999_999
            ? 'IPSL PesaLink (T+14 Auto-Sweep)'
            : 'CBK KEPSS / RTGS (T+14 Auto-Sweep)';

        const sweepRef = `SWEEP-T14-${Math.floor(1000 + Math.random() * 8999)}`;
        const journal = buildBalancedCashOutJournal({
          id: `jrn-${Date.now()}`,
          ref: sweepRef,
          eventType: 'IDLE_TRUST_AUTO_SWEEP',
          description: `Legal Notice No. 134 Part XI T+14 automated idle trust sweep ($${sweepUsd.toFixed(2)}) for ${biz.legalName} -> ${destBank.bankName} (${destBank.accountNumber})`,
          grossAmountUsd: sweepUsd,
          feeUsd: 0,
        });

        useZawiraStore.setState((s) => ({
          businessAccounts: s.businessAccounts.map((acct) =>
            acct.id === biz.id ? { ...acct, walletBalanceUsd: 0 } : acct
          ),
          journals: [journal, ...s.journals],
          lastBannerMessage: `T+14 Automated Idle Trust Sweep executed (${sweepRef}): $${sweepUsd.toLocaleString()} returned to ${destBank.bankName} ($0.00 ledger variance).`,
        }));

        const record: CashOutRecord = {
          id: sweepRef,
          businessId: biz.id,
          businessName: biz.legalName,
          phaseMode: 'PHASE_1_TRUST',
          destinationBankId: destBank.id,
          destinationBankName: destBank.bankName,
          destinationAccountNumber: destBank.accountNumber,
          railUsed,
          amountUsd: sweepUsd,
          amountKes,
          railFeeKes: 0,
          domesticProcessingFeeUsd: 0,
          otcSpreadUsd: 0,
          netPayoutKes: amountKes,
          status: 'SETTLED_INSTANT',
          trmStatus: 'NOT_REQUIRED_DOMESTIC',
          createdAt: new Date().toISOString(),
        };

        set((s) => ({
          idleTrustDays: 14,
          cashOutRecords: [record, ...s.cashOutRecords],
          wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
            endpoint: 'POST /v1/treasury/auto-sweep',
            httpStatus: 200,
            actorLabel: 'Legal Notice No. 134 T+14 Automated Sweeper',
            entityRef: sweepRef,
            railUsed,
            coolingOffStatus: 'VERIFIED_DEFAULT_OWN_BANK',
            ledgerVarianceUsd: journal.varianceUsd,
            summary: `T+14 idle-balance auto-sweep returned $${sweepUsd.toLocaleString()} (${amountKes.toLocaleString()} KES) to ${destBank.bankName} (${destBank.accountNumber}).`,
          }),
        }));

        return {
          ok: true,
          httpStatus: 200,
          recordId: sweepRef,
          message: `T+14 Auto-Sweep complete (${sweepRef}): $${sweepUsd.toLocaleString()} returned to ${destBank.bankName}. Ledger variance: $0.00.`,
        };
      },

      addWhitelistedBank: (input) => {
        const zawira = useZawiraStore.getState();
        const biz = zawira.getCurrentBusiness();
        if (!biz) {
          return { ok: false, httpStatus: 403, message: 'Corporate session required.' };
        }

        const expected = normalizeLegalName(biz.legalName);
        const provided = normalizeLegalName(input.accountHolderName);
        if (!provided || expected !== provided) {
          set((s) => ({
            wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
              endpoint: 'POST /v1/bank-accounts/whitelist',
              httpStatus: 422,
              actorLabel: `${biz.legalName} (${zawira.activeRole})`,
              entityRef: biz.zawiraId,
              railUsed: input.bankName,
              coolingOffStatus: 'REJECTED_CR12_MISMATCH',
              ledgerVarianceUsd: 0,
              summary: `Blocked bank whitelist: Holder "${input.accountHolderName}" does not match CR12 Legal Name "${biz.legalName}".`,
            }),
          }));
          return {
            ok: false,
            httpStatus: 422,
            message: `HTTP 422 CR12 NAME MISMATCH: Account Holder Name must exactly match registered CR12 Legal Name "${biz.legalName}". Third-party bank accounts are strictly prohibited.`,
          };
        }

        if (!input.makerCheckerConfirmed) {
          return {
            ok: false,
            httpStatus: 403,
            message:
              'Maker-Checker WebAuthn Passkey + WhatsApp HMAC confirmation is required to whitelist a new corporate payout account.',
          };
        }

        const nowMs = Date.now();
        const newBank: WhitelistedBankAccount = {
          id: `wbank-${nowMs.toString().slice(-6)}`,
          businessId: biz.id,
          bankName: input.bankName.trim(),
          accountHolderName: input.accountHolderName.trim(),
          accountNumber: input.accountNumber.trim(),
          branchCode: input.branchCode.trim() || 'CORP-001',
          swiftCode: input.swiftCode.trim().toUpperCase() || 'CBAFKENX',
          addedAtMs: nowMs,
          coolingOffEndsAtMs: nowMs + COOLING_OFF_MS,
          isDefault: false,
          verifiedAgainstCr12: true,
          directorAlertDispatched: true,
        };

        set((s) => ({
          whitelistedBanks: [newBank, ...s.whitelistedBanks],
          wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
            endpoint: 'POST /v1/bank-accounts/whitelist',
            httpStatus: 200,
            actorLabel: `${biz.legalName} (CFO Passkey + WhatsApp)`,
            entityRef: biz.zawiraId,
            railUsed: `${newBank.bankName} (${newBank.accountNumber})`,
            coolingOffStatus: 'LOCKED_24H_COOLING_OFF',
            ledgerVarianceUsd: 0,
            summary: `CR12-verified corporate account whitelisted (${newBank.bankName} ${newBank.accountNumber}). 24-hour cooling-off lock active; Director Security Alert dispatched.`,
          }),
        }));

        useZawiraStore
          .getState()
          .setBannerMessage(
            `Director Security Alert Dispatched: ${newBank.bankName} (${newBank.accountNumber}) added with mandatory 24-hour cooling-off lock.`
          );

        return {
          ok: true,
          httpStatus: 200,
          recordId: newBank.id,
          message: `Account whitelisted with CR12 match. Mandatory 24-hour cooling-off lock active and Director Security Alert dispatched.`,
        };
      },

      clearAllCoolingOffLocks: () => {
        set((s) => ({
          whitelistedBanks: s.whitelistedBanks.map((b) => ({
            ...b,
            coolingOffEndsAtMs: 0,
          })),
          wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
            endpoint: 'POST /v1/bank-accounts/whitelist',
            httpStatus: 200,
            actorLabel: 'Demo Time Fast-Forward (+24h)',
            entityRef: 'COOLING-OFF-CLEARED',
            railUsed: 'OWN_WHITELISTED_BANK',
            coolingOffStatus: 'UNLOCKED_AFTER_24H',
            ledgerVarianceUsd: 0,
            summary:
              '+24h cooling-off window elapsed; newly whitelisted corporate bank accounts are now eligible for payout.',
          }),
        }));
        useZawiraStore
          .getState()
          .setBannerMessage(
            '+24h Cooling-Off Lock cleared — newly whitelisted OWN_WHITELISTED_BANK accounts are now unlocked for withdrawal.'
          );
      },

      toggleRoundTrippingSim: () => {
        const nextRatio = get().monthlyCrossBorderRatio >= 70 ? 45 : 84;
        set({ monthlyCrossBorderRatio: nextRatio });
      },

      toggleKepssAfterHours: () => {
        const next = !get().kepssAfterHoursSim;
        set({ kepssAfterHoursSim: next });
        useZawiraStore
          .getState()
          .setBannerMessage(
            next
              ? 'CBK KEPSS After-Hours Simulator ON (outside 7:00 AM–7:00 PM EAT Mon–Fri). RTGS payouts >= KES 1,000,000 will queue for next business day.'
              : 'CBK KEPSS Business Hours restored (7:00 AM–7:00 PM EAT Mon–Fri).'
          );
      },

      executeCorporateCashOut: (input) => {
        const zawira = useZawiraStore.getState();
        const biz = zawira.getCurrentBusiness();
        if (!biz) {
          return { ok: false, httpStatus: 403, message: 'Corporate session required.' };
        }

        if (input.destinationType === 'MPESA_MOBILE_MONEY') {
          const err =
            'HTTP 403 FORBIDDEN: Disabled in Phase 1 (Daraja KES 250k cap & domestic PSP perimeter).';
          set((s) => ({
            wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
              endpoint: 'POST /v1/payouts/withdraw',
              httpStatus: 403,
              actorLabel: `${biz.legalName} (${zawira.activeRole})`,
              entityRef: biz.zawiraId,
              railUsed: 'MPESA_MOBILE_MONEY (BLOCKED)',
              coolingOffStatus: 'BLOCKED_PHASE_1_PERIMETER',
              ledgerVarianceUsd: 0,
              summary: err,
            }),
          }));
          return { ok: false, httpStatus: 403, message: err };
        }

        if (input.destinationType === 'THIRD_PARTY_KE_BANK') {
          const err =
            'HTTP 403 FORBIDDEN: Closed-loop Phase 1 perimeter allows withdrawals strictly to OWN_WHITELISTED_BANK.';
          set((s) => ({
            wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
              endpoint: 'POST /v1/payouts/withdraw',
              httpStatus: 403,
              actorLabel: `${biz.legalName} (${zawira.activeRole})`,
              entityRef: biz.zawiraId,
              railUsed: 'THIRD_PARTY_KE_BANK (BLOCKED)',
              coolingOffStatus: 'BLOCKED_NON_WHITELISTED',
              ledgerVarianceUsd: 0,
              summary: err,
            }),
          }));
          return { ok: false, httpStatus: 403, message: err };
        }

        const amtCheck = validateFinancialAmount(input.amountUsd, {
          label: 'Withdrawal amount',
        });
        if (!amtCheck.ok) {
          return {
            ok: false,
            httpStatus: 422,
            message: amtCheck.message!,
          };
        }
        const amountUsd = amtCheck.amount;
        if (amountUsd > biz.walletBalanceUsd) {
          return {
            ok: false,
            httpStatus: 422,
            message: `Insufficient available balance ($${biz.walletBalanceUsd.toLocaleString()} available).`,
          };
        }

        const bank = get().whitelistedBanks.find(
          (b) => b.id === input.bankId && b.businessId === biz.id
        );
        if (!bank) {
          return {
            ok: false,
            httpStatus: 422,
            message: 'Select a CR12-verified OWN_WHITELISTED_BANK account.',
          };
        }

        if (bank.coolingOffEndsAtMs > Date.now()) {
          const err = `HTTP 403 COOLING-OFF LOCK ACTIVE: ${bank.bankName} (${bank.accountNumber}) is within its mandatory 24-hour whitelist cooling-off window. Withdrawals are blocked until cleared.`;
          set((s) => ({
            wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
              endpoint: 'POST /v1/payouts/withdraw',
              httpStatus: 403,
              actorLabel: `${biz.legalName} (${zawira.activeRole})`,
              entityRef: biz.zawiraId,
              railUsed: `${bank.bankName} (${bank.accountNumber})`,
              coolingOffStatus: 'BLOCKED_24H_COOLING_OFF',
              ledgerVarianceUsd: 0,
              summary: err,
            }),
          }));
          return { ok: false, httpStatus: 403, message: err };
        }

        if (!input.makerCheckerConfirmed) {
          return {
            ok: false,
            httpStatus: 403,
            message:
              'CFO Maker-Checker Passkey authorization is required to execute corporate cash-out.',
          };
        }

        const amountKes = round2(amountUsd * REFERENCE_FX.KES_PER_USD);
        const ratio = get().monthlyCrossBorderRatio;
        const afterHours = get().kepssAfterHoursSim;

        let railUsed = '';
        let railFeeKes = 0;
        let status: CashOutRecord['status'] = 'SETTLED_INSTANT';
        let domesticProcessingFeeUsd = 0;
        let otcSpreadUsd = 0;
        let trmStatus: CashOutRecord['trmStatus'] = 'NOT_REQUIRED_DOMESTIC';
        let ivms101Ref: string | undefined;

        if (input.phaseMode === 'PHASE_1_TRUST') {
          const isSameBank = bank.bankName.toLowerCase() === biz.bankName.toLowerCase();
          if (isSameBank) {
            railUsed = `Same-Bank Book Transfer (${bank.bankName} · Instant 24/7)`;
            railFeeKes = 0;
          } else if (amountKes <= 999_999) {
            railUsed = 'IPSL PesaLink (Instant 24/7 · <= KES 999,999)';
            railFeeKes = 20;
          } else {
            railUsed = 'CBK KEPSS / RTGS (>= KES 1,000,000)';
            railFeeKes = 500;
            if (afterHours) {
              status = 'QUEUED_KEPSS_NEXT_DAY';
            }
          }

          if (ratio < 70) {
            domesticProcessingFeeUsd = round2(amountUsd * 0.003);
          }
        } else {
          railUsed = 'Reverse Multi-OTC Off-Ramp (Yellow Card / HoneyCoin · 15–120 min)';
          otcSpreadUsd = round2(amountUsd * 0.0035);
          trmStatus = 'CLEAR';
          if (amountUsd >= 1000) {
            ivms101Ref = `NB-IVMS101-OUT-${Math.floor(10000 + Math.random() * 89999)}`;
          }
        }

        const totalFeeUsd = round2(domesticProcessingFeeUsd + otcSpreadUsd);
        const netPayoutKes = round2(
          Math.max(0, (amountUsd - totalFeeUsd) * REFERENCE_FX.KES_PER_USD - railFeeKes)
        );
        const payoutId = `WDR-2026-${Math.floor(1000 + Math.random() * 8999)}`;

        const journal = buildBalancedCashOutJournal({
          id: `jrn-${Date.now()}`,
          ref: payoutId,
          eventType: 'CORPORATE_CASHOUT',
          description: `FR-11 Corporate Cash-Out (${payoutId}) via ${railUsed} to ${bank.bankName} (${bank.accountNumber})`,
          grossAmountUsd: amountUsd,
          feeUsd: totalFeeUsd,
          feeLabel:
            domesticProcessingFeeUsd > 0
              ? '0.30% Domestic Round-Tripping Processing Fee'
              : 'Phase 2-3 Reverse Multi-OTC Off-Ramp Spread (0.35%)',
        });

        const nextBalanceUsd = round2(Math.max(0, biz.walletBalanceUsd - amountUsd));
        useZawiraStore.setState((s) => ({
          businessAccounts: s.businessAccounts.map((acct) =>
            acct.id === biz.id ? { ...acct, walletBalanceUsd: nextBalanceUsd } : acct
          ),
          journals: [journal, ...s.journals],
          lastBannerMessage:
            status === 'QUEUED_KEPSS_NEXT_DAY'
              ? `Cash-Out ${payoutId} queued for 7:00 AM EAT next business day via CBK KEPSS RTGS ($0.00 ledger variance).`
              : `Corporate Cash-Out ${payoutId} settled via ${railUsed} ($0.00 ledger variance).`,
        }));

        const record: CashOutRecord = {
          id: payoutId,
          businessId: biz.id,
          businessName: biz.legalName,
          phaseMode: input.phaseMode,
          destinationBankId: bank.id,
          destinationBankName: bank.bankName,
          destinationAccountNumber: bank.accountNumber,
          railUsed,
          amountUsd,
          amountKes,
          railFeeKes,
          domesticProcessingFeeUsd,
          otcSpreadUsd,
          netPayoutKes,
          status,
          trmStatus,
          ivms101Ref,
          createdAt: new Date().toISOString(),
        };

        set((s) => ({
          idleTrustDays: nextBalanceUsd <= 0 ? 0 : s.idleTrustDays,
          cashOutRecords: [record, ...s.cashOutRecords],
          wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
            endpoint: 'POST /v1/payouts/withdraw',
            httpStatus: 200,
            actorLabel: `${biz.legalName} (CFO Passkey)`,
            entityRef: payoutId,
            railUsed,
            coolingOffStatus: 'CLEARED_CR12_MATCH',
            ledgerVarianceUsd: journal.varianceUsd,
            summary: `Withdrew $${amountUsd.toLocaleString()} (${netPayoutKes.toLocaleString()} KES net) to ${bank.bankName} (${bank.accountNumber}). Status: ${status}.${ivms101Ref ? ` Travel Rule: ${ivms101Ref}.` : ''}`,
          }),
        }));

        return {
          ok: true,
          httpStatus: 200,
          recordId: payoutId,
          record,
          message:
            status === 'QUEUED_KEPSS_NEXT_DAY'
              ? `Withdrawal ${payoutId} accepted & queued for 7:00 AM EAT next business day via CBK KEPSS RTGS.`
              : `Withdrawal ${payoutId} executed via ${railUsed}. Double-entry ledger balanced ($0.00 variance).`,
        };
      },

      setOrderRefundChoice: (orderId, choice) => {
        set((s) => ({
          orderRefundChoices: { ...s.orderRefundChoices, [orderId]: choice },
        }));
      },

      // =========================================================================
      // BUCKET A: COMPLETE CIRCLE USYC 24/7 ATM TREASURY DESK (OWN FUNDS ONLY)
      // =========================================================================
      allocateCorporateCapital: (amountUsd, sourceLabel) => {
        const amtCheck = validateFinancialAmount(amountUsd, {
          label: 'Corporate allocation',
        });
        if (!amtCheck.ok) {
          return { ok: false, httpStatus: 422, message: amtCheck.message! };
        }
        const amt = amtCheck.amount;
        const nowIso = new Date().toISOString();
        const txHash = computeDeterministicSha256(`ALLOC|${nowIso}|${amt}|${sourceLabel}`);
        const entry: UsycAtmTxRecord = {
          id: `USYC-ALLOC-${Date.now().toString().slice(-5)}`,
          timestamp: nowIso,
          action: 'ALLOCATE_CAPITAL',
          contractMethod: 'ZawiraTreasury.allocateCorporateUSDC()',
          amountUsd: amt,
          usycSharesDelta: 0,
          navPriceUsd: get().treasuryYield.usycNavPriceUsd,
          txHash,
          note: `Allocated $${amt.toLocaleString()} from ${sourceLabel} (Own Corporate Funds · Zero client trust touched).`,
        };

        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            corporateLiquidUsdcUsd: round2(s.treasuryYield.corporateLiquidUsdcUsd + amt),
            bucketALastSweepAt: nowIso,
            usycTxLog: [entry, ...s.treasuryYield.usycTxLog],
          },
          wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
            endpoint: 'POST /v1/treasury/corporate-sweep',
            httpStatus: 200,
            actorLabel: 'Zawira Corporate Treasury (Bucket A — Own Funds)',
            entityRef: entry.id,
            railUsed: sourceLabel,
            coolingOffStatus: 'ZERO_CLIENT_FUNDS_TOUCHED',
            ledgerVarianceUsd: 0,
            summary: entry.note,
          }),
        }));

        return {
          ok: true,
          httpStatus: 200,
          message: `Allocated $${amt.toLocaleString()} corporate USDC from ${sourceLabel} into Bucket A USYC ATM desk.`,
        };
      },

      mintCircleUsyc: (amountUsd) => {
        const st = get().treasuryYield;
        const amtCheck = validateFinancialAmount(amountUsd, {
          label: 'USYC mint amount',
        });
        if (!amtCheck.ok) {
          return { ok: false, httpStatus: 422, message: amtCheck.message! };
        }
        const amt = amtCheck.amount;
        if (amt > st.corporateLiquidUsdcUsd) {
          return {
            ok: false,
            message: `Insufficient liquid corporate USDC ($${st.corporateLiquidUsdcUsd.toLocaleString()} available). Allocate retained fees or seed Delaware reserve in Step 1 first.`,
          };
        }

        const nav = st.usycNavPriceUsd;
        const mintedShares = round4(amt / nav);
        const nowIso = new Date().toISOString();
        const txHash = computeDeterministicSha256(`MINT_USYC|${nowIso}|${amt}|${nav}`);
        const entry: UsycAtmTxRecord = {
          id: `USYC-MINT-${Date.now().toString().slice(-5)}`,
          timestamp: nowIso,
          action: 'MINT_USYC',
          contractMethod: 'ApexUSYCTeller.depositToUSYC(uint256)',
          amountUsd: amt,
          usycSharesDelta: mintedShares,
          navPriceUsd: nav,
          txHash,
          note: `Minted ${mintedShares.toLocaleString()} USYC shares @ $${nav.toFixed(4)} NAV (4.65% APY U.S. T-Bill Reserve).`,
        };

        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            corporateLiquidUsdcUsd: round2(s.treasuryYield.corporateLiquidUsdcUsd - amt),
            usycSharesHeld: round4(s.treasuryYield.usycSharesHeld + mintedShares),
            usycPrincipalBasisUsd: round2(s.treasuryYield.usycPrincipalBasisUsd + amt),
            bucketASweptUsd: round2(s.treasuryYield.bucketASweptUsd + amt),
            bucketALastSweepAt: nowIso,
            usycTxLog: [entry, ...s.treasuryYield.usycTxLog],
          },
          wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
            endpoint: 'POST /v1/treasury/usyc-atm',
            httpStatus: 200,
            actorLabel: 'ApexUSYCTeller (Circle USYC 24/7 ATM)',
            entityRef: entry.id,
            railUsed: 'Circle USYC · 24/7 Smart Contract ATM (4.65% APY)',
            coolingOffStatus: 'BUCKET_A_OWN_CORPORATE_FUNDS',
            ledgerVarianceUsd: 0,
            summary: entry.note,
          }),
        }));

        return {
          ok: true,
          httpStatus: 200,
          message: `ApexUSYCTeller.depositToUSYC succeeded: Invested $${amt.toLocaleString()} corporate USDC -> ${mintedShares.toLocaleString()} Circle USYC shares @ $${nav.toFixed(4)} NAV.`,
        };
      },

      accrueUsycYieldDays: (days) => {
        const st = get().treasuryYield;
        if (st.usycSharesHeld <= 0) {
          return {
            ok: false,
            message: 'Mint Circle USYC shares in Step 2 before fast-forwarding T-Bill yield accrual.',
          };
        }

        const oldNav = st.usycNavPriceUsd;
        const factor = 1 + USYC_APY * (days / 365);
        const newNav = round4(oldNav * factor);
        const newValueUsd = round2(st.usycSharesHeld * newNav);
        const totalAccruedYield = round2(Math.max(0, newValueUsd - st.usycPrincipalBasisUsd));
        const nowIso = new Date().toISOString();
        const txHash = computeDeterministicSha256(`ACCRUE_USYC|${nowIso}|${days}|${newNav}`);

        const entry: UsycAtmTxRecord = {
          id: `USYC-NAV-${Date.now().toString().slice(-5)}`,
          timestamp: nowIso,
          action: 'ACCRUE_TBILL',
          contractMethod: `USYCOracle.updateNav(+${days}d @ 4.65% APY)`,
          amountUsd: newValueUsd,
          usycSharesDelta: 0,
          navPriceUsd: newNav,
          realizedYieldUsd: totalAccruedYield,
          txHash,
          note: `Fast-forwarded +${days} days T-Bill accrual: NAV $${oldNav.toFixed(4)} -> $${newNav.toFixed(4)}. Mark-to-market yield: $${totalAccruedYield.toLocaleString()}.`,
        };

        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            usycNavPriceUsd: newNav,
            usycAccruedDays: s.treasuryYield.usycAccruedDays + days,
            usycTxLog: [entry, ...s.treasuryYield.usycTxLog],
          },
        }));

        return {
          ok: true,
          httpStatus: 200,
          message: `+${days} Days Circle USYC T-Bill Accrual applied: NAV updated to $${newNav.toFixed(4)} (Accrued Yield = $${totalAccruedYield.toLocaleString()}).`,
        };
      },

      redeemUsycToUsdc: () => {
        const st = get().treasuryYield;
        if (st.usycSharesHeld <= 0) {
          return { ok: false, message: 'No Circle USYC shares currently held to redeem.' };
        }

        const sharesBurned = st.usycSharesHeld;
        const nav = st.usycNavPriceUsd;
        const redeemedGrossUsd = round2(sharesBurned * nav);
        const principalBasisUsd = st.usycPrincipalBasisUsd;
        const realizedYieldUsd = round2(Math.max(0, redeemedGrossUsd - principalBasisUsd));
        const nowIso = new Date().toISOString();
        const txHash = computeDeterministicSha256(
          `REDEEM_USYC|${nowIso}|${redeemedGrossUsd}|${realizedYieldUsd}`
        );
        const redeemRef = `USYC-RDM-${Math.floor(1000 + Math.random() * 8999)}`;

        const entry: UsycAtmTxRecord = {
          id: redeemRef,
          timestamp: nowIso,
          action: 'REDEEM_USYC',
          contractMethod: 'ApexUSYCTeller.redeemFromUSYC(uint256)',
          amountUsd: redeemedGrossUsd,
          usycSharesDelta: -sharesBurned,
          navPriceUsd: nav,
          realizedYieldUsd,
          txHash,
          note: `Burned ${sharesBurned.toLocaleString()} USYC -> $${redeemedGrossUsd.toLocaleString()} liquid corporate USDC ($${principalBasisUsd.toLocaleString()} principal + $${realizedYieldUsd.toLocaleString()} realized yield to Acct 4080).`,
        };

        if (realizedYieldUsd > 0) {
          const journal = buildUsycYieldRedemptionJournal({
            id: `jrn-usyc-${Date.now()}`,
            ref: redeemRef,
            realizedYieldUsd,
            txHash,
            description: `Bucket A Circle USYC 24/7 ATM Redemption (${redeemRef}): Realized Corporate Treasury Yield $${realizedYieldUsd.toFixed(2)} credited to Acct 1030 / Acct 4080 (Acct 4090 Client Yield remains $0.00).`,
          });
          useZawiraStore.setState((s) => ({
            journals: [journal, ...s.journals],
          }));
        }

        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            corporateLiquidUsdcUsd: round2(s.treasuryYield.corporateLiquidUsdcUsd + redeemedGrossUsd),
            usycSharesHeld: 0,
            usycPrincipalBasisUsd: 0,
            usycAccruedDays: 0,
            usycTotalRealizedYieldUsd: round2(
              s.treasuryYield.usycTotalRealizedYieldUsd + realizedYieldUsd
            ),
            bucketALastSweepAt: nowIso,
            usycTxLog: [entry, ...s.treasuryYield.usycTxLog],
          },
          wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
            endpoint: 'POST /v1/treasury/usyc-atm',
            httpStatus: 200,
            actorLabel: 'ApexUSYCTeller (24/7 Instant Redemption)',
            entityRef: redeemRef,
            railUsed: 'Circle USYC -> Liquid Corporate USDC (24/7 ATM)',
            coolingOffStatus: 'ACCT_4080_CORPORATE_YIELD_ONLY',
            ledgerVarianceUsd: 0,
            summary: entry.note,
          }),
        }));

        return {
          ok: true,
          httpStatus: 200,
          message: `24/7 ATM Redemption Complete (${redeemRef}): $${redeemedGrossUsd.toLocaleString()} USDC returned ($${realizedYieldUsd.toLocaleString()} yield posted to Acct 1030 / Acct 4080; Acct 4090 = $0.00).`,
        };
      },

      runWeeklyCorporateSweep: (availableProfitUsd) => {
        const sweepable = round2(Math.max(0, availableProfitUsd));
        const delta = sweepable > 0 ? sweepable : 12_500;
        const alloc = get().allocateCorporateCapital(delta, 'Retained Corporate Fees (Acct 1030)');
        if (!alloc.ok) return alloc;
        return get().mintCircleUsyc(delta);
      },

      // =========================================================================
      // BUCKET B: PHASE 2/3 CLIENT FLOAT & MORPHO LENDING VAULT ON ARC
      // =========================================================================
      setBucketBSimulatorEnabled: (enabled) => {
        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            bucketBSimulatorEnabled: enabled,
            bucketBCircuitBreakerTripped: enabled
              ? s.treasuryYield.bucketBCircuitBreakerTripped
              : false,
            bucketBDepegPriceUsd: enabled ? s.treasuryYield.bucketBDepegPriceUsd : 1.0,
          },
        }));
      },

      setBucketBGovernanceCap: (cap: BucketBGovernanceCap) => {
        set((s) => ({
          treasuryYield: { ...s.treasuryYield, bucketBGovernanceCap: cap },
        }));
      },

      setBucketBTvlUsd: (tvlUsd) => {
        set((s) => ({
          treasuryYield: { ...s.treasuryYield, bucketBTvlUsd: tvlUsd },
        }));
      },

      deployFloatToMorphoVault: () => {
        const st = get().treasuryYield;
        if (!st.bucketBSimulatorEnabled) {
          return { ok: false, message: 'Bucket B Phase 2/3 simulator is locked OFF.' };
        }
        if (st.bucketBCircuitBreakerTripped) {
          return {
            ok: false,
            message:
              'DEPLOYMENT BLOCKED: Chainlink DON USDC De-Peg Circuit Breaker is tripped ($0.994). Reset circuit breaker before deploying.',
          };
        }

        const capRatio = st.bucketBGovernanceCap === 'PHASE_2_40_60' ? 0.4 : 0.8;
        const targetDeployUsd = round2(st.bucketBTvlUsd * capRatio);
        const sharePrice = st.morphoSharePriceUsd;
        const mintedShares = round4(targetDeployUsd / sharePrice);
        const nowIso = new Date().toISOString();
        const txHash = computeDeterministicSha256(
          `MORPHO_DEPOSIT|${nowIso}|${targetDeployUsd}|${sharePrice}`
        );

        const entry: MorphoVaultTxRecord = {
          id: `MRPH-DEP-${Date.now().toString().slice(-5)}`,
          timestamp: nowIso,
          action: 'DEPLOY_MORPHO',
          vaultMethod: 'MorphoArcVault.deposit(uint256,address) [ERC-4626]',
          amountUsd: targetDeployUsd,
          sharePriceUsd: sharePrice,
          utilizationPct: 82,
          txHash,
          note: `Deployed $${targetDeployUsd.toLocaleString()} (${Math.round(capRatio * 100)}% Cap) into Morpho ERC-4626 Vault on Arc; $${round2(st.bucketBTvlUsd - targetDeployUsd).toLocaleString()} kept in liquid settlement buffer.`,
        };

        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            morphoDepositedUsd: targetDeployUsd,
            morphoSharesHeld: mintedShares,
            morphoUtilizationPct: 82,
            morphoTxLog: [entry, ...s.treasuryYield.morphoTxLog],
          },
        }));

        return {
          ok: true,
          message: `Deployed $${targetDeployUsd.toLocaleString()} (${Math.round(capRatio * 100)}% Governed Cap) to Morpho ERC-4626 Vault on Arc @ 5.05% APY.`,
        };
      },

      accrueMorphoInterest30d: () => {
        const st = get().treasuryYield;
        if (st.morphoDepositedUsd <= 0 || st.morphoSharesHeld <= 0) {
          return {
            ok: false,
            message: 'Deploy eligible float to the Morpho Vault first before simulating lending interest.',
          };
        }
        if (st.bucketBCircuitBreakerTripped) {
          return {
            ok: false,
            message: 'Vault paused by Chainlink USDC De-Peg Circuit Breaker.',
          };
        }

        const oldSharePrice = st.morphoSharePriceUsd;
        const newSharePrice = round4(oldSharePrice * (1 + MORPHO_APY * (30 / 365)));
        const currentValueUsd = round2(st.morphoSharesHeld * newSharePrice);
        const accruedYieldUsd = round2(Math.max(0, currentValueUsd - st.morphoDepositedUsd));
        const nowIso = new Date().toISOString();
        const txHash = computeDeterministicSha256(
          `MORPHO_ACCRUE|${nowIso}|${newSharePrice}|${accruedYieldUsd}`
        );

        const entry: MorphoVaultTxRecord = {
          id: `MRPH-YLD-${Date.now().toString().slice(-5)}`,
          timestamp: nowIso,
          action: 'ACCRUE_MORPHO',
          vaultMethod: 'MorphoArcVault.accrueInterest(+30d @ 5.05% APY)',
          amountUsd: accruedYieldUsd,
          sharePriceUsd: newSharePrice,
          utilizationPct: 82,
          txHash,
          note: `Borrower utilization 82% · Share price $${oldSharePrice.toFixed(4)} -> $${newSharePrice.toFixed(4)} · Yield = max(0, $${currentValueUsd.toLocaleString()} - $${st.morphoDepositedUsd.toLocaleString()}) = $${accruedYieldUsd.toLocaleString()}.`,
        };

        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            morphoSharePriceUsd: newSharePrice,
            morphoAccruedDays: s.treasuryYield.morphoAccruedDays + 30,
            morphoUtilizationPct: 82,
            morphoTxLog: [entry, ...s.treasuryYield.morphoTxLog],
          },
        }));

        return {
          ok: true,
          message: `Simulated +30d Morpho Lending Interest @ 5.05% APY (82% utilization): Share price $${newSharePrice.toFixed(4)}, Segregated Accrued Yield = $${accruedYieldUsd.toLocaleString()}.`,
        };
      },

      triggerBucketBAtomicRecall: () => {
        const st = get().treasuryYield;
        const recalledPrincipal =
          st.morphoDepositedUsd > 0
            ? st.morphoDepositedUsd
            : round2(st.bucketBTvlUsd * (st.bucketBGovernanceCap === 'PHASE_2_40_60' ? 0.4 : 0.8));
        const recalledGross =
          st.morphoSharesHeld > 0
            ? round2(st.morphoSharesHeld * st.morphoSharePriceUsd)
            : recalledPrincipal;
        const recallSec = 38;
        const nowIso = new Date().toISOString();
        const txHash = computeDeterministicSha256(`MORPHO_RECALL|${nowIso}|${recalledGross}`);

        const entry: MorphoVaultTxRecord = {
          id: `MRPH-RCL-${Date.now().toString().slice(-5)}`,
          timestamp: nowIso,
          action: 'ATOMIC_RECALL',
          vaultMethod: 'ApexTreasury.atomicRecallFromMorpho() -> ApexEscrow.sol',
          amountUsd: recalledGross,
          sharePriceUsd: st.morphoSharePriceUsd,
          utilizationPct: 0,
          txHash,
          note: `Milestone settlement triggered: Redeemed 100% of lent principal ($${recalledPrincipal.toLocaleString()}) back to ApexEscrow.sol in ${recallSec}s (<60s SLA).`,
        };

        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            morphoDepositedUsd: 0,
            morphoSharesHeld: 0,
            morphoSharePriceUsd: 1.0,
            morphoAccruedDays: 0,
            bucketBLastAtomicRecallSec: recallSec,
            bucketBLastRecallAt: nowIso,
            morphoTxLog: [entry, ...s.treasuryYield.morphoTxLog],
          },
        }));
        return {
          ok: true,
          message: `Atomic Morpho Recall executed in ${recallSec}s (<60s SLA): 100% of lent principal ($${recalledPrincipal.toLocaleString()}) returned to ApexEscrow.sol.`,
        };
      },

      triggerBucketBDepegBreaker: () => {
        const st = get().treasuryYield;
        const evacuatedUsd = st.morphoDepositedUsd;
        const nowIso = new Date().toISOString();
        const txHash = computeDeterministicSha256(`DEPEG_EVAC|${nowIso}|0.994|${evacuatedUsd}`);

        const entry: MorphoVaultTxRecord = {
          id: `MRPH-EMG-${Date.now().toString().slice(-5)}`,
          timestamp: nowIso,
          action: 'EMERGENCY_EVACUATION',
          vaultMethod: 'EmergencyGuardian.evacuateOneWayToLiquidReserves() [Timelock-Exempt]',
          amountUsd: evacuatedUsd,
          sharePriceUsd: 0.994,
          utilizationPct: 0,
          txHash,
          note: `Chainlink DON De-Peg Breaker Tripped (USDC = $0.994, >0.5% deviation): Halted all Morpho/USYC deployments & evacuated $${evacuatedUsd.toLocaleString()} back to liquid reserves.`,
        };

        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            bucketBCircuitBreakerTripped: true,
            bucketBDepegPriceUsd: 0.994,
            morphoDepositedUsd: 0,
            morphoSharesHeld: 0,
            morphoSharePriceUsd: 1.0,
            morphoUtilizationPct: 0,
            morphoAccruedDays: 0,
            morphoTxLog: [entry, ...s.treasuryYield.morphoTxLog],
          },
        }));
        return {
          ok: true,
          message:
            'CHAINLINK DON CIRCUIT BREAKER TRIPPED (USDC = $0.994, >0.5% deviation): New Morpho/USYC deployments halted; Timelock-Exempt Emergency Guardian one-way evacuation executed.',
        };
      },

      resetBucketBBreaker: () => {
        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            bucketBCircuitBreakerTripped: false,
            bucketBDepegPriceUsd: 1.0,
            morphoUtilizationPct: 82,
          },
        }));
      },

      resetOperationsState: () => {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(OPS_STORAGE_KEY);
        }
        set({
          callRequests: INITIAL_CALL_REQUESTS,
          idleTrustDays: 3,
          whitelistedBanks: INITIAL_WHITELISTED_BANKS,
          monthlyCrossBorderRatio: 84,
          kepssAfterHoursSim: false,
          cashOutRecords: [],
          wormEndpointLogs: [],
          treasuryYield: INITIAL_TREASURY_YIELD,
          orderRefundChoices: {},
        });
      },
    }),
    {
      name: OPS_STORAGE_KEY,
    }
  )
);