import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Fingerprint,
  Landmark,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { REFERENCE_FX } from '@/config/constants';
import { formatKes, formatUsd } from '@/components/shared/StatusBadge';
import { useOperationsStore } from '@/store/useOperationsStore';
import { useZawiraStore } from '@/store/useZawiraStore';
import type {
  CashOutDestinationType,
  CashOutPhaseMode,
  CashOutRecord,
} from '@/types/operations';

interface CashOutDrawerProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: 'withdraw' | 'whitelist';
}

const KE_CORPORATE_BANKS = [
  'NCBA Bank Kenya',
  'Equity Bank Kenya',
  'KCB Bank Kenya',
  'Stanbic Bank Kenya',
  'Family Bank Kenya',
];

function formatRemainingHms(targetMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CashOutDrawer: React.FC<CashOutDrawerProps> = ({
  open,
  onClose,
  defaultTab = 'withdraw',
}) => {
  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);

  const whitelistedBanks = useOperationsStore((s) => s.whitelistedBanks);
  const monthlyCrossBorderRatio = useOperationsStore((s) => s.monthlyCrossBorderRatio);
  const kepssAfterHoursSim = useOperationsStore((s) => s.kepssAfterHoursSim);
  const toggleRoundTrippingSim = useOperationsStore((s) => s.toggleRoundTrippingSim);
  const toggleKepssAfterHours = useOperationsStore((s) => s.toggleKepssAfterHours);
  const executeCorporateCashOut = useOperationsStore((s) => s.executeCorporateCashOut);
  const addWhitelistedBank = useOperationsStore((s) => s.addWhitelistedBank);
  const clearAllCoolingOffLocks = useOperationsStore((s) => s.clearAllCoolingOffLocks);

  const [tab, setTab] = useState<'withdraw' | 'whitelist'>(defaultTab);
  const [phaseMode, setPhaseMode] = useState<CashOutPhaseMode>('PHASE_1_TRUST');
  const [destinationType, setDestinationType] =
    useState<CashOutDestinationType>('OWN_WHITELISTED_BANK');
  const [rawAmountUsd, setRawAmountUsd] = useState<string>('10,000');
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [cfoPasskeySigned, setCfoPasskeySigned] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastCashOut, setLastCashOut] = useState<CashOutRecord | null>(null);

  // Whitelist Form State
  const [newBankName, setNewBankName] = useState<string>('Equity Bank Kenya');
  const [newHolderName, setNewHolderName] = useState<string>('');
  const [newAccountNumber, setNewAccountNumber] = useState<string>('0180299441820');
  const [newBranchCode, setNewBranchCode] = useState<string>('068 (Corporate Nairobi)');
  const [newSwiftCode, setNewSwiftCode] = useState<string>('EQBLKENA');
  const [whitelistMakerChecker, setWhitelistMakerChecker] = useState<boolean>(false);
  const [whitelistMsg, setWhitelistMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const currentBusiness = useMemo(
    () =>
      authSession?.kind === 'BUSINESS'
        ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
        : null,
    [authSession, businessAccounts]
  );

  const myBanks = useMemo(
    () =>
      currentBusiness
        ? whitelistedBanks.filter((b) => b.businessId === currentBusiness.id)
        : [],
    [whitelistedBanks, currentBusiness]
  );

  const activeBank = myBanks.find((b) => b.id === selectedBankId) ?? myBanks[0] ?? null;
  const amountUsd = Math.max(0, Number(rawAmountUsd.replace(/[^0-9.]/g, '')) || 0);
  const amountKes = Math.round(amountUsd * REFERENCE_FX.KES_PER_USD * 100) / 100;

  const isSameBank =
    Boolean(activeBank && currentBusiness) &&
    activeBank!.bankName.toLowerCase() === currentBusiness!.bankName.toLowerCase();

  // All hooks declared BEFORE any conditional return
  const autoRail = useMemo(() => {
    if (phaseMode === 'PHASE_2_3_OTC') {
      return {
        label: 'Reverse Multi-OTC Off-Ramp (USDC/USD → KES/NGN/ZAR)',
        eta: '15–120 mins · TOCTOU TRM #2 + IVMS 101',
        railFeeKes: 0,
        queuedAfterHours: false,
      };
    }
    if (isSameBank) {
      return {
        label: `Same-Bank Book Transfer (${activeBank?.bankName ?? currentBusiness?.bankName ?? 'Partner Bank'})`,
        eta: 'Instant 24/7 · Same-Bank Core Ledger',
        railFeeKes: 0,
        queuedAfterHours: false,
      };
    }
    if (amountKes <= 999_999) {
      return {
        label: 'IPSL PesaLink (<= KES 999,999)',
        eta: 'Instant 24/7 including weekends & holidays',
        railFeeKes: 20,
        queuedAfterHours: false,
      };
    }
    return {
      label: 'CBK KEPSS / RTGS (>= KES 1,000,000 · No Ceiling)',
      eta: kepssAfterHoursSim
        ? 'Queued for 7:00 AM EAT next business day (Outside 7:00 AM–7:00 PM EAT)'
        : 'Same-Day Settlement (7:00 AM – 7:00 PM EAT, Mon–Fri)',
      railFeeKes: 500,
      queuedAfterHours: kepssAfterHoursSim,
    };
  }, [
    phaseMode,
    isSameBank,
    activeBank?.bankName,
    currentBusiness?.bankName,
    amountKes,
    kepssAfterHoursSim,
  ]);

  useEffect(() => {
    if (!open) return;
    setTab(defaultTab);
    setErrorMsg(null);
    setLastCashOut(null);
    setWhitelistMsg(null);
    if (currentBusiness) {
      setNewHolderName(currentBusiness.legalName);
    }
    if (myBanks[0] && (!selectedBankId || !myBanks.some((b) => b.id === selectedBankId))) {
      setSelectedBankId(myBanks[0].id);
    }
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTab, currentBusiness?.id]);

  if (!open || !currentBusiness) return null;

  const bankLocked = Boolean(activeBank && activeBank.coolingOffEndsAtMs > nowMs);

  const domesticFeeUsd =
    phaseMode === 'PHASE_1_TRUST' && monthlyCrossBorderRatio < 70
      ? Math.round(amountUsd * 0.003 * 100) / 100
      : 0;
  const otcSpreadUsd =
    phaseMode === 'PHASE_2_3_OTC' ? Math.round(amountUsd * 0.0035 * 100) / 100 : 0;
  const netPayoutKes = Math.max(
    0,
    Math.round(
      ((amountUsd - domesticFeeUsd - otcSpreadUsd) * REFERENCE_FX.KES_PER_USD -
        autoRail.railFeeKes) *
        100
    ) / 100
  );

  const handleAmountChange = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setRawAmountUsd('');
      return;
    }
    setRawAmountUsd(Number(cleaned).toLocaleString('en-US'));
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLastCashOut(null);

    const res = executeCorporateCashOut({
      phaseMode,
      destinationType,
      bankId: activeBank?.id ?? '',
      amountUsd,
      makerCheckerConfirmed: cfoPasskeySigned,
    });

    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    if (res.record) {
      setLastCashOut(res.record);
      setCfoPasskeySigned(false);
    }
  };

  const handleWhitelistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setWhitelistMsg(null);
    const res = addWhitelistedBank({
      bankName: newBankName,
      accountHolderName: newHolderName,
      accountNumber: newAccountNumber,
      branchCode: newBranchCode,
      swiftCode: newSwiftCode,
      makerCheckerConfirmed: whitelistMakerChecker,
    });
    setWhitelistMsg({ ok: res.ok, text: res.message });
    if (res.ok && res.recordId) {
      setSelectedBankId(res.recordId);
      setWhitelistMakerChecker(false);
    }
  };

  const hardBlockedDestination =
    destinationType === 'MPESA_MOBILE_MONEY' || destinationType === 'THIRD_PARTY_KE_BANK';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#18181B]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="FR-11 Corporate Cash-Out & Whitelisted Banks"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="w-full max-w-lg h-full bg-white border-l border-[#E7E5DF] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-[#F7F5F0] border-b border-[#E7E5DF] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#18181B] text-white flex items-center justify-center shrink-0">
              <Landmark className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-semibold text-[#18181B]">
                Corporate Cash-Out &amp; FR-11 Guardrails
              </h2>
              <p className="text-[11px] text-[#57534E] font-sans tabular-nums">
                Available Balance:{' '}
                <strong className="text-[#18181B]">
                  {formatUsd(currentBusiness.walletBalanceUsd)}
                </strong>{' '}
                ({formatKes(currentBusiness.walletBalanceUsd * REFERENCE_FX.KES_PER_USD)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cash-out drawer"
            className="p-1.5 rounded-lg text-[#57534E] hover:text-[#18181B] hover:bg-[#EFECE6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Tab Switcher */}
        <div className="px-6 pt-4 pb-2 bg-white border-b border-[#EFECE6] shrink-0">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EFECE6] p-1 border border-[#E5E1D8]">
            <button
              type="button"
              onClick={() => setTab('withdraw')}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-all ${
                tab === 'withdraw'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              Withdraw / Cash Out
            </button>
            <button
              type="button"
              onClick={() => setTab('whitelist')}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-all ${
                tab === 'whitelist'
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              Whitelisted Bank Accounts ({myBanks.length})
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'withdraw' ? (
            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              {/* 1. Phase Mode Toggle */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Settlement Perimeter Mode
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F7F5F0] border border-[#E7E5DF]">
                  <button
                    type="button"
                    onClick={() => {
                      setPhaseMode('PHASE_1_TRUST');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-2.5 rounded-lg text-[11px] font-semibold text-left transition-all ${
                      phaseMode === 'PHASE_1_TRUST'
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#57534E] hover:text-[#18181B]'
                    }`}
                  >
                    <div>Phase 1 · KES Trust</div>
                    <div className="text-[10px] font-normal text-[#57534E]">
                      Zero-Custody Closed Loop
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPhaseMode('PHASE_2_3_OTC');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-2.5 rounded-lg text-[11px] font-semibold text-left transition-all ${
                      phaseMode === 'PHASE_2_3_OTC'
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#57534E] hover:text-[#18181B]'
                    }`}
                  >
                    <div>Phase 2–3 · Multi-OTC</div>
                    <div className="text-[10px] font-normal text-[#57534E]">
                      0.20–0.50% · TRM + IVMS
                    </div>
                  </button>
                </div>
              </div>

              {/* 2. Guardrail 3: 70% Cross-Border Anti-Round-Tripping Ratio Strip */}
              <div
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  monthlyCrossBorderRatio >= 70
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F5132]'
                    : 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]'
                }`}
              >
                <div className="space-y-0.5">
                  <p className="font-semibold font-sans tabular-nums">
                    Monthly Cross-Border Trade Ratio: {monthlyCrossBorderRatio}%
                  </p>
                  <p className="text-[11px]">
                    {monthlyCrossBorderRatio >= 70
                      ? 'Pass-Through Rail Fee Only (>= 70% cross-border threshold met)'
                      : 'Domestic Round-Tripping (<70%): 0.30% Domestic Processing Fee applied'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleRoundTrippingSim}
                  className="px-2.5 py-1 rounded-lg bg-white/90 border border-current/25 text-[10.5px] font-semibold hover:bg-white transition-colors"
                >
                  {monthlyCrossBorderRatio >= 70
                    ? 'Simulate <70% Round-Tripping'
                    : 'Restore 84% Trade Ratio'}
                </button>
              </div>

              {/* 3. Destination Type Selector */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Destination Type (Phase 1 Regulatory Perimeter)
                </label>
                <div className="space-y-1.5">
                  {(
                    [
                      {
                        id: 'OWN_WHITELISTED_BANK',
                        label: 'Own Whitelisted Corporate Bank (CR12 Verified)',
                        tag: 'Allowed',
                      },
                      {
                        id: 'MPESA_MOBILE_MONEY',
                        label: 'M-Pesa / Mobile Money Cash-Out',
                        tag: 'Blocked',
                      },
                      {
                        id: 'THIRD_PARTY_KE_BANK',
                        label: 'Third-Party Domestic Kenyan Bank',
                        tag: 'Blocked',
                      },
                    ] as { id: CashOutDestinationType; label: string; tag: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDestinationType(opt.id);
                        setErrorMsg(null);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs flex items-center justify-between transition-colors ${
                        destinationType === opt.id
                          ? opt.tag === 'Blocked'
                            ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C] font-semibold'
                            : 'bg-[#FAF9F6] border-[#18181B] text-[#18181B] font-semibold'
                          : 'bg-white border-[#E5E1D8] text-[#44403C] hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          opt.tag === 'Blocked'
                            ? 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
                            : 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                        }`}
                      >
                        {opt.tag}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {destinationType === 'MPESA_MOBILE_MONEY' && (
                <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 space-y-2 text-xs text-[#BE123C]">
                  <div className="flex items-start gap-2 font-bold">
                    <Ban className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      HTTP 403 FORBIDDEN: Disabled in Phase 1 (Daraja KES 250k cap &amp; domestic
                      PSP perimeter).
                    </span>
                  </div>
                  <button
                    type="submit"
                    className="text-[11px] font-semibold underline hover:text-[#9F1239]"
                  >
                    Test API Guard &amp; Log HTTP 403 to Reg 22 WORM →
                  </button>
                </div>
              )}

              {destinationType === 'THIRD_PARTY_KE_BANK' && (
                <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 space-y-2 text-xs text-[#BE123C]">
                  <div className="flex items-start gap-2 font-bold">
                    <Ban className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      HTTP 403 FORBIDDEN: Closed-loop Phase 1 perimeter allows withdrawals strictly
                      to OWN_WHITELISTED_BANK.
                    </span>
                  </div>
                  <button
                    type="submit"
                    className="text-[11px] font-semibold underline hover:text-[#9F1239]"
                  >
                    Test API Guard &amp; Log HTTP 403 to Reg 22 WORM →
                  </button>
                </div>
              )}

              {!hardBlockedDestination && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#18181B]">
                        CR12-Verified Destination Account
                      </label>
                      <button
                        type="button"
                        onClick={() => setTab('whitelist')}
                        className="text-[11px] font-medium text-[#0F5132] hover:underline"
                      >
                        + Add / Manage Banks
                      </button>
                    </div>
                    <select
                      value={activeBank?.id ?? ''}
                      onChange={(e) => {
                        setSelectedBankId(e.target.value);
                        setErrorMsg(null);
                      }}
                      className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2.5 text-xs text-[#18181B] focus:outline-none focus:border-[#18181B]"
                    >
                      {myBanks.map((b) => {
                        const locked = b.coolingOffEndsAtMs > nowMs;
                        return (
                          <option key={b.id} value={b.id}>
                            {b.bankName} · {b.accountNumber}{' '}
                            {locked ? '(24h Cooling-Off Lock)' : '(CR12 Verified)'}
                          </option>
                        );
                      })}
                    </select>

                    {bankLocked && activeBank && (
                      <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-3.5 text-xs text-[#BE123C] space-y-1.5">
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span className="inline-flex items-center gap-1.5">
                            <Lock className="h-3.5 w-3.5" />
                            24-Hour Cooling-Off Lock Active
                          </span>
                          <span className="font-sans tabular-nums">
                            {formatRemainingHms(activeBank.coolingOffEndsAtMs, nowMs)}
                          </span>
                        </div>
                        <p className="text-[11px]">
                          Director Security Alert Dispatched. Withdrawals to newly whitelisted
                          bank accounts are blocked for 24 hours. Use{' '}
                          <strong>+24h Clear Cooling-Off Lock</strong> in Demo Controls to unlock.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Amount Input */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#18181B]">
                        Withdrawal Amount (USD Equivalent)
                      </label>
                      <div className="flex items-center gap-1.5 text-[10.5px] font-sans tabular-nums">
                        <button
                          type="button"
                          onClick={() => setRawAmountUsd('5,000')}
                          className="px-2 py-0.5 rounded bg-[#F7F5F0] border border-[#E5E1D8] hover:border-[#18181B] text-[#18181B]"
                        >
                          $5k (PesaLink)
                        </button>
                        <button
                          type="button"
                          onClick={() => setRawAmountUsd('15,000')}
                          className="px-2 py-0.5 rounded bg-[#F7F5F0] border border-[#E5E1D8] hover:border-[#18181B] text-[#18181B]"
                        >
                          $15k (KEPSS RTGS)
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={rawAmountUsd}
                      onChange={(e) => handleAmountChange(e.target.value)}
                      className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-base font-sans tabular-nums font-bold text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                    />
                    <p className="text-[11px] text-[#57534E] font-sans tabular-nums">
                      Gross KES Value: <strong>{formatKes(amountKes)}</strong> at{' '}
                      {REFERENCE_FX.KES_PER_USD} KES/USD
                    </p>
                  </div>

                  {/* Automatic Rail Selection & Payout Summary */}
                  <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0] p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#57534E]">
                          Auto-Selected Payout Rail
                        </p>
                        <p className="font-semibold text-[#18181B] mt-0.5">{autoRail.label}</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            autoRail.queuedAfterHours
                              ? 'text-[#B45309] font-semibold'
                              : 'text-[#0F5132]'
                          }`}
                        >
                          {autoRail.eta}
                        </p>
                      </div>
                      {phaseMode === 'PHASE_1_TRUST' && amountKes >= 1_000_000 && !isSameBank && (
                        <button
                          type="button"
                          onClick={toggleKepssAfterHours}
                          className="px-2 py-1 rounded-lg bg-white border border-[#E5E1D8] text-[10px] font-semibold text-[#18181B] shrink-0"
                        >
                          {kepssAfterHoursSim ? '7AM–7PM EAT' : 'Test After-Hours'}
                        </button>
                      )}
                    </div>

                    <div className="h-px bg-[#E5E1D8]" />

                    <dl className="space-y-1.5 font-sans tabular-nums text-[11.5px]">
                      <div className="flex justify-between text-[#57534E]">
                        <span>Gross Principal</span>
                        <span className="text-[#18181B] font-medium">
                          {formatUsd(amountUsd)} ({formatKes(amountKes)})
                        </span>
                      </div>
                      <div className="flex justify-between text-[#57534E]">
                        <span>Kenyan Rail Pass-Through Fee</span>
                        <span className="text-[#18181B] font-medium">
                          {formatKes(autoRail.railFeeKes)}
                        </span>
                      </div>
                      {domesticFeeUsd > 0 && (
                        <div className="flex justify-between text-[#B45309] font-semibold">
                          <span>Domestic Processing Fee (0.30% · &lt;70% Ratio)</span>
                          <span>−{formatUsd(domesticFeeUsd)}</span>
                        </div>
                      )}
                      {otcSpreadUsd > 0 && (
                        <div className="flex justify-between text-[#57534E]">
                          <span>Reverse Multi-OTC Spread (0.35%)</span>
                          <span className="text-[#18181B]">−{formatUsd(otcSpreadUsd)}</span>
                        </div>
                      )}
                      {phaseMode === 'PHASE_2_3_OTC' && amountUsd >= 1000 && (
                        <div className="flex justify-between text-[#0F5132] font-medium">
                          <span>Compliance Gate</span>
                          <span>TRM Check #2 + Notabene IVMS 101</span>
                        </div>
                      )}
                      <div className="h-px bg-[#E5E1D8]" />
                      <div className="flex justify-between text-xs font-bold text-[#18181B]">
                        <span>Net Corporate Bank Credit</span>
                        <span>{formatKes(netPayoutKes)}</span>
                      </div>
                    </dl>
                  </div>

                  {/* CFO Maker-Checker Passkey Confirmation */}
                  <button
                    type="button"
                    onClick={() => setCfoPasskeySigned((v) => !v)}
                    className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 text-xs transition-colors ${
                      cfoPasskeySigned
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F5132]'
                        : 'bg-white border-[#E5E1D8] text-[#18181B] hover:border-[#18181B]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Fingerprint className="h-4 w-4 shrink-0" />
                      {cfoPasskeySigned
                        ? 'CFO WebAuthn Passkey Assertion Signed'
                        : 'Click to Sign CFO WebAuthn Passkey'}
                    </span>
                    {cfoPasskeySigned && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                  </button>

                  {errorMsg && (
                    <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-3 text-xs text-[#BE123C] flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {lastCashOut && (
                    <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-2 text-xs text-[#0F5132]">
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" />
                          {lastCashOut.status === 'QUEUED_KEPSS_NEXT_DAY'
                            ? 'Queued for 7:00 AM EAT Next Business Day'
                            : 'Corporate Cash-Out Executed'}
                        </span>
                        <span className="font-mono text-[11px]">{lastCashOut.id}</span>
                      </div>
                      <p className="text-[#18181B]">
                        {formatKes(lastCashOut.netPayoutKes)} →{' '}
                        <strong>{lastCashOut.destinationBankName}</strong> (
                        <span className="font-mono">{lastCashOut.destinationAccountNumber}</span>)
                      </p>
                      <p className="text-[11px]">
                        Rail: {lastCashOut.railUsed} · Ledger Variance: <strong>$0.00</strong> ·
                        Logged to Reg 22 WORM (<code>POST /v1/payouts/withdraw</code>)
                      </p>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={bankLocked || !cfoPasskeySigned || amountUsd <= 0}
                    className="w-full py-2.5 px-4 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-40 text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                    Execute Corporate Cash-Out
                  </button>
                </>
              )}
            </form>
          ) : (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                    Verified Corporate Payout Accounts ({myBanks.length})
                  </p>
                  {myBanks.some((b) => b.coolingOffEndsAtMs > nowMs) && (
                    <button
                      type="button"
                      onClick={clearAllCoolingOffLocks}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F5132] hover:underline"
                    >
                      <Unlock className="h-3 w-3" />
                      +24h Clear Lock
                    </button>
                  )}
                </div>

                {myBanks.map((bank) => {
                  const locked = bank.coolingOffEndsAtMs > nowMs;
                  return (
                    <div
                      key={bank.id}
                      className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                        locked
                          ? 'bg-[#FFFDF5] border-[#FDE68A]'
                          : 'bg-[#FAF9F6] border-[#E7E5DF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#18181B] inline-flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-[#0F5132]" />
                          {bank.bankName}
                        </span>
                        {locked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 text-[10px] font-semibold font-sans tabular-nums text-[#B45309]">
                            <Clock className="h-3 w-3" />
                            Lock: {formatRemainingHms(bank.coolingOffEndsAtMs, nowMs)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                            <ShieldCheck className="h-3 w-3" />
                            CR12 Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#44403C]">{bank.accountHolderName}</p>
                      <p className="font-mono text-[11px] text-[#57534E]">
                        Acct: {bank.accountNumber} · SWIFT: {bank.swiftCode}
                      </p>
                      {locked && (
                        <p className="text-[10.5px] font-semibold text-[#B45309] inline-flex items-center gap-1">
                          <ShieldAlert className="h-3 w-3" />
                          Director Security Alert Dispatched · 24h cooling-off mandatory
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleWhitelistSubmit}
                className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0]/70 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    Add Whitelisted Corporate Account
                  </p>
                  <button
                    type="button"
                    onClick={() => setNewHolderName('John Doe Personal Trading')}
                    className="text-[10.5px] font-semibold text-[#BE123C] hover:underline"
                  >
                    Test CR12 Mismatch
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#57534E] mb-1">
                    Kenyan Partner Bank
                  </label>
                  <select
                    value={newBankName}
                    onChange={(e) => setNewBankName(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs text-[#18181B]"
                  >
                    {KE_CORPORATE_BANKS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-[#57534E]">
                      Account Holder Name (Must Match CR12 Legal Name)
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewHolderName(currentBusiness.legalName)}
                      className="text-[10px] font-semibold text-[#0F5132] hover:underline"
                    >
                      Use CR12 Name
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={newHolderName}
                    onChange={(e) => setNewHolderName(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs text-[#18181B]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-[#57534E] mb-1">
                      Account Number
                    </label>
                    <input
                      type="text"
                      required
                      value={newAccountNumber}
                      onChange={(e) => setNewAccountNumber(e.target.value)}
                      className="w-full rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs font-mono text-[#18181B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#57534E] mb-1">
                      SWIFT / BIC
                    </label>
                    <input
                      type="text"
                      required
                      value={newSwiftCode}
                      onChange={(e) => setNewSwiftCode(e.target.value)}
                      className="w-full rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs font-mono text-[#18181B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#57534E] mb-1">
                    Branch Code / Name
                  </label>
                  <input
                    type="text"
                    value={newBranchCode}
                    onChange={(e) => setNewBranchCode(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs text-[#18181B]"
                  />
                </div>

                <label className="flex items-start gap-2 rounded-xl bg-white border border-[#E5E1D8] p-2.5 text-[11px] text-[#44403C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whitelistMakerChecker}
                    onChange={(e) => setWhitelistMakerChecker(e.target.checked)}
                    className="mt-0.5 rounded border-[#D6D3CB]"
                  />
                  <span>
                    Confirm Maker-Checker WebAuthn Passkey + Meta WhatsApp HMAC-SHA256 &amp;
                    dispatch Director Security Alert (24-hour cooling-off lock).
                  </span>
                </label>

                {whitelistMsg && (
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      whitelistMsg.ok
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F5132]'
                        : 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]'
                    }`}
                  >
                    {whitelistMsg.text}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium transition-colors"
                >
                  Whitelist Corporate Bank (24h Lock)
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-[#F7F5F0] border-t border-[#E7E5DF] flex items-center justify-between text-[11px] text-[#57534E] shrink-0">
          <span>FR-11 · Kenya VASP Legal Notice No. 134 Compliant</span>
          <button
            type="button"
            onClick={onClose}
            className="font-semibold text-[#18181B] hover:underline"
          >
            Close
          </button>
        </div>
      </aside>
    </div>
  );
};