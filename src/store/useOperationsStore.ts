import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { REFERENCE_FX } from '@/config/constants';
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
  Phase23RefundChoice,
  WhitelistedBankAccount,
  WormApiEndpoint,
  WormEndpointAuditRecord,
} from '@/types/operations';

const OPS_STORAGE_KEY = 'zawira-operations-state-v1';
const COOLING_OFF_MS = 24 * 60 * 60 * 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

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
  bucketAAnnualizedApyPct: 4.5,
  bucketBSimulatorEnabled: false, // STRICTLY LOCKED OFF in Phase 1
  bucketBGovernanceCap: 'PHASE_2_40_60',
  bucketBTvlUsd: 1_000_000,
  bucketBCircuitBreakerTripped: false,
  bucketBDepegPriceUsd: 1.0,
  bucketBLastAtomicRecallSec: null,
  bucketBLastRecallAt: null,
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
    // Balance: DR 2015 (gross) + DR 1030 (fee) = gross + fee
    //          CR 1010 (netToBank + fee = gross) + CR 4010 (fee) = gross + fee -> Variance $0.00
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

  // Actions
  submitCallRequest: (input: CreateCallRequestInput) => CallRequestRecord;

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

  // Admin Treasury & Yield Engine
  runWeeklyCorporateSweep: (availableProfitUsd: number) => OperationsActionResult;
  setBucketBSimulatorEnabled: (enabled: boolean) => void;
  setBucketBGovernanceCap: (cap: BucketBGovernanceCap) => void;
  setBucketBTvlUsd: (tvlUsd: number) => void;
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
        const isSameBank =
          destBank.bankName.toLowerCase() === biz.bankName.toLowerCase();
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
            summary: '+24h cooling-off window elapsed; newly whitelisted corporate bank accounts are now eligible for payout.',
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

        // Hard Regulatory Block 1: M-Pesa Mobile Money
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

        // Hard Regulatory Block 2: Third-Party Domestic Kenyan Bank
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

        const amountUsd = round2(input.amountUsd);
        if (amountUsd <= 0) {
          return { ok: false, httpStatus: 422, message: 'Enter a withdrawal amount greater than $0.00.' };
        }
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

        // Guardrail 2: 24-Hour Cooling-Off Lock enforcement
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
            message: 'CFO Maker-Checker Passkey authorization is required to execute corporate cash-out.',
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

          // Guardrail 3: 70% Cross-Border Anti-Round-Tripping Fee Gate
          if (ratio < 70) {
            domesticProcessingFeeUsd = round2(amountUsd * 0.003); // 0.30%
          }
        } else {
          // Phase 2-3 Standing Multi-Currency Treasury Reverse Multi-OTC Off-Ramp
          railUsed = 'Reverse Multi-OTC Off-Ramp (Yellow Card / HoneyCoin · 15–120 min)';
          otcSpreadUsd = round2(amountUsd * 0.0035); // 0.35% midpoint of 0.20%-0.50%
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

      runWeeklyCorporateSweep: (availableProfitUsd) => {
        const sweepable = round2(Math.max(0, availableProfitUsd));
        const delta = sweepable > 0 ? sweepable : 12_500; // Demo corporate retained reserve sweep if early seed
        const nowIso = new Date().toISOString();
        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            bucketASweptUsd: round2(s.treasuryYield.bucketASweptUsd + delta),
            bucketALastSweepAt: nowIso,
          },
          wormEndpointLogs: appendWormRecord(s.wormEndpointLogs, {
            endpoint: 'POST /v1/treasury/corporate-sweep',
            httpStatus: 200,
            actorLabel: 'Zawira Corporate Treasury (Bucket A — Own Funds Only)',
            entityRef: 'ACCT-1030-SWEEP',
            railUsed: 'Delaware Master Reserve · Circle USYC / U.S. Treasury MMF (4.50% APY)',
            coolingOffStatus: 'ZERO_CLIENT_FUNDS_TOUCHED',
            ledgerVarianceUsd: 0,
            summary: `Weekly Bucket A sweep routed $${delta.toLocaleString()} of Zawira retained corporate fees into Tier 3 Delaware Master Reserve. Acct 4090 Client Float Yield remains $0.00.`,
          }),
        }));
        return {
          ok: true,
          httpStatus: 200,
          message: `Swept $${delta.toLocaleString()} of retained corporate fees (Acct 1030) to Tier 3 Delaware Master Reserve at 4.50% APY. Zero client trust funds touched.`,
        };
      },

      setBucketBSimulatorEnabled: (enabled) => {
        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            bucketBSimulatorEnabled: enabled,
            bucketBCircuitBreakerTripped: enabled ? s.treasuryYield.bucketBCircuitBreakerTripped : false,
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

      triggerBucketBAtomicRecall: () => {
        const recallSec = 38;
        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            bucketBLastAtomicRecallSec: recallSec,
            bucketBLastRecallAt: new Date().toISOString(),
          },
        }));
        return {
          ok: true,
          message: `Atomic Milestone Recall executed in ${recallSec}s (<60s SLA): 100% principal returned from ApexTreasury.sol back to ApexEscrow.sol.`,
        };
      },

      triggerBucketBDepegBreaker: () => {
        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            bucketBCircuitBreakerTripped: true,
            bucketBDepegPriceUsd: 0.994,
          },
        }));
        return {
          ok: true,
          message:
            'CHAINLINK DON CIRCUIT BREAKER TRIPPED (USDC = $0.994, >0.5% de-peg): New deployments halted; one-way Emergency Guardian evacuation back to liquid reserves executed.',
        };
      },

      resetBucketBBreaker: () => {
        set((s) => ({
          treasuryYield: {
            ...s.treasuryYield,
            bucketBCircuitBreakerTripped: false,
            bucketBDepegPriceUsd: 1.0,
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