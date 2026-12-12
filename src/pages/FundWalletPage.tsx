import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Landmark,
  Loader2,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { REFERENCE_FX } from '@/config/constants';
import { MAX_DEMO_TX_USD, parseSafeAmount, sanitizeCurrencyInput } from '@/utils/sanitizeAmount';
import { CashOutDrawer } from '@/components/shared/CashOutDrawer';
import { formatKes, formatUsd } from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import type {
  PartnerTrustBank,
  WalletFundingRail,
  WalletTopUpRecord,
} from '@/types/auth';

const KE_PARTNER_BANKS: PartnerTrustBank[] = [
  'NCBA Bank Kenya',
  'Equity Bank Kenya',
  'Family Bank Kenya',
];

const DARAJA_SINGLE_TX_CAP_KES = 250_000;
const ARCSCAN_TX_BASE = 'https://testnet.arcscan.app/tx/';

type PipelinePhase = 'IDLE' | 'STEP_1' | 'STEP_2' | 'STEP_3' | 'STEP_4' | 'DONE' | 'BLOCKED';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function FundWalletPage() {
  const navigate = useNavigate();
  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const walletTopUps = useZawiraStore((s) => s.walletTopUps);
  const topUpZawiraWallet = useZawiraStore((s) => s.topUpZawiraWallet);

  const currentBusiness =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  const [selectedBank, setSelectedBank] = useState<PartnerTrustBank>(
    currentBusiness && KE_PARTNER_BANKS.includes(currentBusiness.bankName)
      ? currentBusiness.bankName
      : 'NCBA Bank Kenya'
  );
  const [rail, setRail] = useState<WalletFundingRail>('RTGS_PESALINK');
  const [rawAmount, setRawAmount] = useState<string>('50,000');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [phase, setPhase] = useState<PipelinePhase>('IDLE');
  const [lastRecord, setLastRecord] = useState<WalletTopUpRecord | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [cashOutOpen, setCashOutOpen] = useState(false);

  if (!currentBusiness) return null;

  const amountUsd = parseSafeAmount(rawAmount, MAX_DEMO_TX_USD);
  const amountKes = Math.round(amountUsd * REFERENCE_FX.KES_PER_USD * 100) / 100;
  const darajaExceeded = rail === 'MPESA_DARAJA' && amountKes > DARAJA_SINGLE_TX_CAP_KES;
  const isRunning =
    phase === 'STEP_1' || phase === 'STEP_2' || phase === 'STEP_3' || phase === 'STEP_4';

  const myTopUps = walletTopUps.filter((t) => t.businessId === currentBusiness.id);

  const handleCopy = (label: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleAmountChange = (val: string) => {
    setRawAmount(sanitizeCurrencyInput(val, MAX_DEMO_TX_USD));
  };

  const runDeposit = async (simulateFlaggedSender: boolean) => {
    setInlineError(null);
    setLastRecord(null);

    if (amountUsd <= 0) {
      setInlineError('Enter a deposit amount greater than $0.');
      return;
    }
    if (darajaExceeded) {
      setInlineError(
        `M-Pesa Daraja 3.0 cap exceeded: KES ${amountKes.toLocaleString()} > KES 250,000/tx limit.`
      );
      return;
    }

    setPhase('STEP_1');
    await sleep(360);
    setPhase('STEP_2');
    await sleep(380);
    setPhase('STEP_3');
    await sleep(420);

    if (simulateFlaggedSender) {
      const res = await topUpZawiraWallet({
        amountUsd,
        bankName: selectedBank,
        rail,
        simulateFlaggedSender: true,
      });
      setLastRecord(res.record ?? null);
      setPhase('BLOCKED');
      setInlineError(res.message);
      return;
    }

    setPhase('STEP_4');
    const res = await topUpZawiraWallet({
      amountUsd,
      bankName: selectedBank,
      rail,
      simulateFlaggedSender: false,
    });
    await sleep(320);

    if (!res.ok) {
      setPhase('IDLE');
      setInlineError(res.message);
      return;
    }
    setLastRecord(res.record ?? null);
    setPhase('DONE');
  };

  const pipelineSteps = [
    {
      id: 1,
      title: 'Segregated 1st-Name Fiat Custody',
      detail: `${selectedBank} · vIBAN ${currentBusiness.viban}`,
      activeAt: 'STEP_1',
      doneAt: ['STEP_2', 'STEP_3', 'STEP_4', 'DONE', 'BLOCKED'],
      failed: false,
      isPhase2Preview: false,
    },
    {
      id: 2,
      title: 'Encrypted mTLS Bank Webhook',
      detail: `${rail === 'RTGS_PESALINK' ? 'Corporate RTGS / PesaLink' : 'M-Pesa Daraja 3.0'} · ISO 20022 camt.054`,
      activeAt: 'STEP_2',
      doneAt: ['STEP_3', 'STEP_4', 'DONE', 'BLOCKED'],
      failed: false,
      isPhase2Preview: false,
    },
    {
      id: 3,
      title: 'SmileID KYB + TRM Labs Screening',
      detail:
        phase === 'BLOCKED'
          ? 'Risk Score: 94/100 — Flagged Sender Blocked ($0.00 credited)'
          : `KYB Tier ${currentBusiness.kybTier} Verified · Risk Score: 2/100 — Clean`,
      activeAt: 'STEP_3',
      doneAt: ['STEP_4', 'DONE'],
      failed: phase === 'BLOCKED',
      isPhase2Preview: false,
    },
    {
      id: 4,
      title: '1:1 Digital Dollar Mint & Balanced Ledger',
      detail:
        lastRecord && lastRecord.status === 'CREDITED'
          ? `1:1 MockSettlementUSDC (${lastRecord.executionMode}) · DR 1010 / CR 2015 ($0.00 Variance)`
          : '1:1 MockSettlementUSDC (zUSDC) · DR 1010 / CR 2015 ($0.00 Variance)',
      activeAt: 'STEP_4',
      doneAt: ['DONE'],
      failed: false,
      isPhase2Preview: true,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to="/app/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Command Center
          </Link>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E] mt-2">
            1st-Name Corporate Treasury Funding
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#18181B]">
            Add Funds to Zawira Wallet
          </h1>
          <p className="mt-1 text-sm text-[#44403C]">
            Wire KES via your segregated corporate vIBAN and receive 1:1 USD digital dollars at{' '}
            <strong className="text-[#18181B]">0.00% deposit fee</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-xl border border-[#E7E5DF] bg-white px-4 py-2 text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
              Live Wallet Balance
            </p>
            <p className="font-sans tabular-nums text-base font-bold text-[#18181B]">
              {formatUsd(currentBusiness.walletBalanceUsd)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCashOutOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium bg-white hover:bg-[#EFECE6] text-[#18181B] border border-[#D6D3CB] transition-colors"
          >
            <Landmark className="h-3.5 w-3.5 text-[#0F5132]" />
            Withdraw / Cash Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: 1st-Name vIBAN Instructions & Deposit Controls */}
        <div className="lg:col-span-7 space-y-5">
          <div className="zawira-card p-6 space-y-5">
            {/* Partner Bank Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#18181B]">
                Select 1st-Name Kenyan Corporate Trust Bank
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {KE_PARTNER_BANKS.map((bank) => (
                  <button
                    key={bank}
                    type="button"
                    onClick={() => setSelectedBank(bank)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold text-left transition-colors ${
                      selectedBank === bank
                        ? 'bg-[#18181B] border-[#18181B] text-white'
                        : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#18181B] hover:border-[#18181B]'
                    }`}
                  >
                    {bank}
                  </button>
                ))}
              </div>
            </div>

            {/* Dedicated 1st-Name Corporate vIBAN Card */}
            <div className="rounded-xl border border-[#E7E5DF] bg-[#F7F5F0] p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#18181B]">
                  Segregated 1st-Name Trust Instructions
                </span>
                <span className="rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                  0.00% Deposit Fee
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { label: 'Beneficiary Account Name', value: `${currentBusiness.legalName} — Trust`, mono: false },
                  { label: '1st-Name Corporate vIBAN', value: currentBusiness.viban, mono: true },
                  { label: 'Zawira Payment Reference', value: currentBusiness.zawiraId, mono: true },
                  { label: 'Settlement Partner Bank', value: selectedBank, mono: false },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="rounded-lg bg-white border border-[#E5E1D8] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] text-[#57534E]">{row.label}</p>
                      <p
                        className={`text-xs font-semibold text-[#18181B] truncate ${
                          row.mono ? 'font-mono' : 'font-sans'
                        }`}
                      >
                        {row.value}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(row.label, row.value)}
                      className="p-1 rounded hover:bg-[#F7F5F0] text-[#57534E]"
                    >
                      {copiedField === row.label ? (
                        <Check className="h-3.5 w-3.5 text-[#0F5132]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Rail Selector & Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#18181B]">Deposit Rail</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRail('RTGS_PESALINK');
                      setInlineError(null);
                    }}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      rail === 'RTGS_PESALINK'
                        ? 'bg-[#18181B] border-[#18181B] text-white'
                        : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#18181B]'
                    }`}
                  >
                    <Landmark className="h-3.5 w-3.5" />
                    RTGS / PesaLink
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRail('MPESA_DARAJA');
                      setInlineError(null);
                    }}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      rail === 'MPESA_DARAJA'
                        ? 'bg-[#18181B] border-[#18181B] text-white'
                        : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#18181B]'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    M-Pesa Daraja
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#18181B]">Deposit Amount (USD)</label>
                  <span className="font-sans tabular-nums text-[11px] text-[#57534E]">
                    {formatKes(amountKes)}
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={rawAmount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2 text-base font-sans tabular-nums font-bold text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                />
              </div>
            </div>

            {/* Daraja Hard Cap Inline Block */}
            {darajaExceeded && (
              <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-3.5 text-xs text-[#BE123C] flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Safaricom M-Pesa Daraja 3.0 Cap Blocked:</strong> {formatKes(amountKes)}{' '}
                  exceeds the KES 250,000/tx statutory ancillary cap. Switch to{' '}
                  <strong>Corporate RTGS / PesaLink</strong> for trade principal.
                </span>
              </div>
            )}

            {inlineError && !darajaExceeded && (
              <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-3.5 text-xs text-[#BE123C] flex items-start gap-2">
                <Ban className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{inlineError}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={isRunning || darajaExceeded || amountUsd <= 0}
                onClick={() => runDeposit(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 text-white text-xs font-medium transition-colors"
              >
                {isRunning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wallet className="h-4 w-4" />
                )}
                Simulate Verified 1st-Name Wire (+{formatUsd(amountUsd)})
              </button>

              <button
                type="button"
                disabled={isRunning || darajaExceeded || amountUsd <= 0}
                onClick={() => runDeposit(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3] text-xs font-semibold transition-colors"
              >
                <Ban className="h-3.5 w-3.5" />
                Test TRM Labs Flagged Wire (Risk 94/100)
              </button>
            </div>
          </div>

          {/* Recent Deposits Table */}
          {myTopUps.length > 0 && (
            <div className="zawira-card overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E7E5DF]">
                <h2 className="font-display text-sm font-semibold text-[#18181B]">
                  Recent 1st-Name Trust Deposits ({myTopUps.length})
                </h2>
              </div>
              <div className="divide-y divide-[#E7E5DF]">
                {myTopUps.slice(0, 6).map((t) => (
                  <div
                    key={t.id}
                    className="px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#18181B] mr-2">{t.id}</span>
                      <span className="text-[#57534E]">{t.bankName}</span>
                    </div>
                    <div className="flex items-center gap-3 font-sans tabular-nums">
                      <span className="font-semibold text-[#18181B]">
                        {formatUsd(t.amountUsd)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                          t.status === 'CREDITED'
                            ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                            : 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
                        }`}
                      >
                        {t.status === 'CREDITED'
                          ? `Credited · Risk ${t.trmRiskScore}/100`
                          : `Blocked · Risk ${t.trmRiskScore}/100`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Animated 4-Step Minting & Compliance Pipeline */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="zawira-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#18181B]">
                1:1 Custody &amp; Minting Pipeline
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F5132]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Zero-Custody Concierge
              </span>
            </div>

            <ol className="space-y-3">
              {pipelineSteps.map((step) => {
                const isActive = phase === step.activeAt;
                const isDone = step.doneAt.includes(phase);
                return (
                  <li
                    key={step.id}
                    className={`rounded-xl border p-3.5 text-xs transition-all ${
                      step.failed
                        ? 'bg-[#FFF1F2] border-[#FECDD3]'
                        : isDone
                          ? 'bg-[#ECFDF5]/60 border-[#A7F3D0]'
                          : isActive
                            ? 'bg-white border-[#18181B] shadow-xs'
                            : 'bg-[#FAF9F6] border-[#EFECE6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#18181B] flex flex-wrap items-center gap-2">
                        <span>
                          {step.id}. {step.title}
                        </span>
                        {step.isPhase2Preview && (
                          <span className="text-[10px] font-medium uppercase tracking-wide bg-stone-200/80 text-stone-700 px-2 py-0.5 rounded">
                            Phase 2 Preview
                          </span>
                        )}
                      </span>
                      {step.failed ? (
                        <Ban className="h-4 w-4 text-[#BE123C] shrink-0" />
                      ) : isDone ? (
                        <CheckCircle2 className="h-4 w-4 text-[#0F5132] shrink-0" />
                      ) : isActive ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#18181B] shrink-0" />
                      ) : null}
                    </div>
                    <p
                      className={`text-[11px] mt-1 ${
                        step.failed ? 'text-[#BE123C] font-medium' : 'text-[#57534E]'
                      }`}
                    >
                      {step.detail}
                    </p>
                    {step.isPhase2Preview && (
                      <div className="mt-2 bg-stone-100 border border-stone-200 rounded-md px-2.5 py-1.5 text-[11px] leading-snug text-stone-600">
                        <strong className="font-semibold text-[#0F5132]">
                          Phase 2 Licensed Flow (Demo Preview):
                        </strong>{' '}
                        Phase 1 pre-license keeps KES in 1st-name bank trust per invoice and
                        converts via licensed OTC rails only at payout release.
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>

            {phase === 'DONE' && lastRecord && (
              <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-2.5 text-xs text-[#0F5132]">
                <p className="font-bold">
                  +{formatUsd(lastRecord.amountUsd)} Credited to {currentBusiness.legalName}
                </p>
                {lastRecord.txHash && (
                  <a
                    href={`${ARCSCAN_TX_BASE}${lastRecord.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] underline"
                  >
                    ArcScan Mint Tx: {lastRecord.txHash.slice(0, 12)}...
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('/app/orders/new')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#18181B] text-white text-xs font-medium hover:bg-[#27272A]"
                  >
                    Send / Create Trade Order
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      <CashOutDrawer open={cashOutOpen} onClose={() => setCashOutOpen(false)} />
    </div>
  );
}