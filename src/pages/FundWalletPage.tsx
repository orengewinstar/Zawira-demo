import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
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

  if (!currentBusiness) return null;

  const amountUsd = Math.max(0, Number(rawAmount.replace(/[^0-9.]/g, '')) || 0);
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
    const cleaned = val.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setRawAmount('');
      return;
    }
    setRawAmount(Number(cleaned).toLocaleString('en-US'));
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
    },
    {
      id: 2,
      title: 'Encrypted mTLS Bank Webhook',
      detail: `${rail === 'RTGS_PESALINK' ? 'Corporate RTGS / PesaLink' : 'M-Pesa Daraja 3.0'} · ISO 20022 camt.054`,
      activeAt: 'STEP_2',
      doneAt: ['STEP_3', 'STEP_4', 'DONE', 'BLOCKED'],
      failed: false,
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
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
            1st-Name Corporate Treasury Funding
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#18181B]">
            Add Funds to Zawira Wallet
          </h1>
          <p className="mt-1 text-sm text-[#64615B]">
            Wire KES via your segregated corporate vIBAN and receive 1:1 USD digital dollars at{' '}
            <strong className="text-[#18181B]">0.00% deposit fee</strong>.
          </p>
        </div>
        <Link
          to="/app/dashboard"
          className="text-xs font-medium text-[#64615B] hover:text-[#18181B] transition-colors"
        >
          ← Back to Command Center
        </Link>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: 1st-Name vIBAN Instructions & Funding Simulator */}
        <section className="lg:col-span-7 zawira-card p-6 space-y-6">
          {/* Partner Bank Selector */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
              1. Select Segregated Trust Partner Bank
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {KE_PARTNER_BANKS.map((bank) => (
                <button
                  key={bank}
                  type="button"
                  onClick={() => setSelectedBank(bank)}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all text-left ${
                    selectedBank === bank
                      ? 'bg-[#18181B] border-[#18181B] text-white'
                      : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#64615B] hover:text-[#18181B] hover:border-[#18181B]'
                  }`}
                >
                  <Landmark className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{bank.replace(' Bank Kenya', '')}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 1st-Name Corporate vIBAN Card */}
          <div className="rounded-xl border border-[#E7E5DF] bg-[#F7F5F0] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#18181B]">
                1st-Name Corporate Trust Instructions ({selectedBank})
              </span>
              <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                0.00% Deposit Fee · Never Pooled
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-white border border-[#E7E5DF] p-3">
                <p className="text-[11px] text-[#64615B]">Beneficiary Account Name</p>
                <p className="mt-0.5 font-semibold text-[#18181B] truncate">
                  {currentBusiness.legalName}
                </p>
              </div>
              <div className="rounded-lg bg-white border border-[#E7E5DF] p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64615B]">Dedicated Corporate vIBAN</p>
                  <p className="mt-0.5 font-mono font-bold text-[#18181B] truncate">
                    {currentBusiness.viban}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('viban', currentBusiness.viban)}
                  className="p-1.5 rounded-lg border border-[#E5E1D8] hover:border-[#18181B] text-[#64615B] hover:text-[#18181B] shrink-0"
                  title="Copy vIBAN"
                >
                  {copiedField === 'viban' ? (
                    <Check className="h-3.5 w-3.5 text-[#0F5132]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Rail Tabs */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
              2. Payment Rail
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setRail('RTGS_PESALINK');
                  setInlineError(null);
                }}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  rail === 'RTGS_PESALINK'
                    ? 'bg-white border-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.06)]'
                    : 'bg-[#FAF9F6] border-[#E5E1D8] hover:border-[#18181B]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
                    <Landmark className="h-3.5 w-3.5 text-[#0F5132]" />
                    Corporate RTGS / PesaLink
                  </span>
                  <span className="text-[10px] font-semibold text-[#0F5132]">Unlimited</span>
                </div>
                <p className="mt-1 text-[11px] text-[#64615B]">
                  Built for $10,000–$500,000+ trade invoices. Same-day clearing.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRail('MPESA_DARAJA')}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  rail === 'MPESA_DARAJA'
                    ? 'bg-white border-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.06)]'
                    : 'bg-[#FAF9F6] border-[#E5E1D8] hover:border-[#18181B]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
                    <Smartphone className="h-3.5 w-3.5 text-[#B45309]" />
                    M-Pesa Daraja 3.0
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#B45309]">
                    &le; KES 250k/tx
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#64615B]">
                  Strictly capped at KES 250k/tx (KES 500k/day) for ancillary fees only.
                </p>
              </button>
            </div>
          </div>

          {/* Deposit Amount + Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                3. Deposit Amount (USD Equivalent)
              </label>
              <span className="font-mono-num text-xs text-[#64615B]">
                KES {amountKes.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                <span className="text-[11px]">@ {REFERENCE_FX.KES_PER_USD}</span>
              </span>
            </div>

            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-mono-num text-lg font-bold text-[#64615B]">
                $
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={rawAmount}
                onChange={(e) => handleAmountChange(e.target.value)}
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] pl-9 pr-20 py-3 font-mono-num text-xl font-bold text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-[#64615B]">
                USD
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { label: '$1,000 (Daraja OK)', val: '1,000' },
                { label: '+$10,000', val: '10,000' },
                { label: '+$50,000', val: '50,000' },
                { label: '+$100,000', val: '100,000' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setRawAmount(preset.val)}
                  className="px-3 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs font-mono-num font-medium text-[#18181B] hover:border-[#18181B] transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Inline Daraja Cap Warning */}
          {darajaExceeded && (
            <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#BE123C]">
                <Ban className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    M-Pesa Daraja 3.0 Hard Limit Exceeded (KES 250,000/tx Cap)
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    KES {amountKes.toLocaleString()} exceeds Safaricom&apos;s Daraja 3.0 single
                    transaction cap. Trade principals must use Corporate RTGS / PesaLink.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRail('RTGS_PESALINK')}
                className="shrink-0 rounded-lg bg-[#18181B] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#27272A]"
              >
                Switch to RTGS
              </button>
            </div>
          )}

          {inlineError && !darajaExceeded && (
            <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C] flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{inlineError}</span>
            </div>
          )}

          {/* Primary Deposit CTA + Subtle TRM Flagged Sender Test */}
          <div className="space-y-3 pt-1">
            <button
              type="button"
              disabled={isRunning || darajaExceeded || amountUsd <= 0}
              onClick={() => runDeposit(false)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 disabled:cursor-not-allowed px-5 py-3.5 text-sm font-semibold text-white transition-colors"
            >
              {isRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Clearing Corporate Wire &amp; Minting 1:1...
                </>
              ) : (
                <>
                  Simulate Bank Wire &amp; Credit Test USDC
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between text-xs">
              <span className="text-[#64615B]">
                Instant 1:1 credit · Balanced DR 1010 / CR 2015 ledger entry
              </span>
              <button
                type="button"
                disabled={isRunning || darajaExceeded || amountUsd <= 0}
                onClick={() => runDeposit(true)}
                className="font-medium text-[#B45309] hover:text-[#BE123C] underline underline-offset-4 disabled:opacity-40"
              >
                Test Flagged Sender (TRM Labs Block)
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Live Balance Card + 4-Step Animated Minting Pipeline */}
        <aside className="lg:col-span-5 space-y-5">
          {/* Live Digital Dollar Balance Card */}
          <div className="zawira-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                <Wallet className="h-3.5 w-3.5 text-[#18181B]" />
                Available Zawira Wallet
              </span>
              <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                1:1 USD · 0.00% Fee
              </span>
            </div>

            <div>
              <p className="font-mono-num text-3xl font-extrabold tracking-tight text-[#18181B]">
                $
                {currentBusiness.walletBalanceUsd.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </p>
              <p className="mt-1 font-mono-num text-xs text-[#64615B]">
                ≈ KES{' '}
                {(currentBusiness.walletBalanceUsd * REFERENCE_FX.KES_PER_USD).toLocaleString(
                  'en-US',
                  { maximumFractionDigits: 0 }
                )}{' '}
                · Backed 1:1 by MockSettlementUSDC
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate('/app/orders/new?rail=ZAWIRA_BALANCE')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] px-4 py-2.5 text-xs font-semibold text-white transition-colors"
            >
              Send Money / Create Order
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Animated 4-Step Minting Pipeline */}
          <div className="zawira-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#18181B]">
                4-Step Compliance &amp; Minting Pipeline
              </h2>
              <span className="text-[11px] font-mono text-[#64615B]">
                {phase === 'IDLE'
                  ? 'Ready'
                  : phase === 'DONE'
                    ? 'Credited 1:1'
                    : phase === 'BLOCKED'
                      ? 'TRM Blocked'
                      : 'Processing...'}
              </span>
            </div>

            <ol className="space-y-3">
              {pipelineSteps.map((step) => {
                const isActive = phase === step.activeAt;
                const isDone = step.doneAt.includes(phase);
                return (
                  <li
                    key={step.id}
                    className={`rounded-xl border p-3.5 transition-all ${
                      step.failed
                        ? 'border-[#FECDD3] bg-[#FFF1F2]'
                        : isDone
                          ? 'border-[#A7F3D0] bg-[#ECFDF5]/60'
                          : isActive
                            ? 'border-[#18181B] bg-white shadow-sm'
                            : 'border-[#E7E5DF] bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        {step.failed ? (
                          <Ban className="h-4 w-4 text-[#BE123C]" />
                        ) : isDone ? (
                          <CheckCircle2 className="h-4 w-4 text-[#0F5132]" />
                        ) : isActive ? (
                          <Loader2 className="h-4 w-4 animate-spin text-[#18181B]" />
                        ) : (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full border border-[#D4CFC4] text-[10px] font-mono font-semibold text-[#64615B]">
                            {step.id}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-semibold ${
                            step.failed ? 'text-[#BE123C]' : 'text-[#18181B]'
                          }`}
                        >
                          {step.title}
                        </p>
                        <p
                          className={`mt-0.5 text-[11px] leading-snug ${
                            step.failed ? 'text-[#BE123C]' : 'text-[#64615B]'
                          }`}
                        >
                          {step.detail}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>

            {lastRecord?.txHash && (
              <div className="rounded-xl border border-[#E7E5DF] bg-[#F7F5F0] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-[#0F5132] font-medium">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Audit Hash ({lastRecord.id})
                </span>
                <a
                  href={`${ARCSCAN_TX_BASE}${lastRecord.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[#18181B] hover:underline"
                >
                  {lastRecord.txHash.slice(0, 10)}...{lastRecord.txHash.slice(-6)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>

          {/* Recent Deposits Log */}
          {myTopUps.length > 0 && (
            <div className="zawira-card p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                Recent Deposits ({myTopUps.length})
              </h3>
              <div className="space-y-2">
                {myTopUps.slice(0, 4).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#FAF9F6] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-[#18181B]">{rec.id}</p>
                      <p className="text-[11px] text-[#64615B] truncate">
                        {rec.bankName} · TRM {rec.trmRiskScore}/100
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-num font-bold text-[#18181B]">
                        ${rec.amountUsd.toLocaleString()}
                      </p>
                      <span
                        className={`text-[10px] font-semibold ${
                          rec.status === 'CREDITED' ? 'text-[#0F5132]' : 'text-[#BE123C]'
                        }`}
                      >
                        {rec.status === 'CREDITED' ? 'Credited 1:1' : 'Blocked TRM'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}