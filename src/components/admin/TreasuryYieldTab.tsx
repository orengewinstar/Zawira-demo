import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Landmark,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import { formatUsd } from '@/components/shared/StatusBadge';
import { useOperationsStore } from '@/store/useOperationsStore';

interface TreasuryYieldTabProps {
  corporateFeeBalanceUsd: number;
  netContributionUsd: number;
  onFeedback: (msg: string) => void;
}

const APY = 0.045; // 4.50% APY

function getProtocolLadderStage(tvlUsd: number) {
  if (tvlUsd < 500_000) {
    return {
      stage: 1,
      range: '$50k–$500k',
      label: 'Stage 1 · Conservative DeFi Prime',
      allocation: '40% Aave V3 Prime · 60% Liquid USDC',
      venues: [
        { name: 'Aave V3 Prime (USDC)', pct: 40 },
        { name: 'Liquid USDC Buffer (Instant)', pct: 60 },
      ],
    };
  }
  if (tvlUsd < 5_000_000) {
    return {
      stage: 2,
      range: '$500k–$5M',
      label: 'Stage 2 · Tokenized T-Bills + Prime',
      allocation: '50% Circle USYC & Ondo OUSG · 10% Aave V3 · 40% Liquid USDC',
      venues: [
        { name: 'Circle USYC & Ondo OUSG (T-Bills)', pct: 50 },
        { name: 'Aave V3 Prime', pct: 10 },
        { name: 'Liquid USDC Buffer (Instant)', pct: 40 },
      ],
    };
  }
  return {
    stage: 3,
    range: '$5M+',
    label: 'Stage 3 · Institutional RWA Scale',
    allocation: '50% BlackRock BUIDL & Circle USYC · 30% Ondo & Aave · 20% Liquid USDC',
    venues: [
      { name: 'BlackRock BUIDL & Circle USYC', pct: 50 },
      { name: 'Ondo OUSG & Aave V3 Prime', pct: 30 },
      { name: 'Liquid USDC Buffer (Instant)', pct: 20 },
    ],
  };
}

export const TreasuryYieldTab: React.FC<TreasuryYieldTabProps> = ({
  corporateFeeBalanceUsd,
  netContributionUsd,
  onFeedback,
}) => {
  const treasuryYield = useOperationsStore((s) => s.treasuryYield);
  const runWeeklyCorporateSweep = useOperationsStore((s) => s.runWeeklyCorporateSweep);
  const setBucketBSimulatorEnabled = useOperationsStore((s) => s.setBucketBSimulatorEnabled);
  const setBucketBGovernanceCap = useOperationsStore((s) => s.setBucketBGovernanceCap);
  const setBucketBTvlUsd = useOperationsStore((s) => s.setBucketBTvlUsd);
  const triggerBucketBAtomicRecall = useOperationsStore((s) => s.triggerBucketBAtomicRecall);
  const triggerBucketBDepegBreaker = useOperationsStore((s) => s.triggerBucketBDepegBreaker);
  const resetBucketBBreaker = useOperationsStore((s) => s.resetBucketBBreaker);

  const [recalling, setRecalling] = useState(false);

  const availableCorporateSweep = Math.max(corporateFeeBalanceUsd, netContributionUsd, 0);
  const projectedBucketAAnnualYield = Math.round(treasuryYield.bucketASweptUsd * APY * 100) / 100;

  const capMaxDeployRatio = treasuryYield.bucketBGovernanceCap === 'PHASE_2_40_60' ? 0.4 : 0.8;
  const ladder = getProtocolLadderStage(treasuryYield.bucketBTvlUsd);
  const deployedUsd = treasuryYield.bucketBCircuitBreakerTripped
    ? 0
    : Math.round(treasuryYield.bucketBTvlUsd * capMaxDeployRatio);
  const liquidBufferUsd = treasuryYield.bucketBTvlUsd - deployedUsd;

  const transit30DayYieldUsd = Math.round(deployedUsd * APY * (30 / 365) * 100) / 100;
  const annualizedProFormaYieldUsd = Math.round(deployedUsd * APY * 100) / 100;

  const handleRunWeeklySweep = () => {
    const res = runWeeklyCorporateSweep(availableCorporateSweep);
    onFeedback(res.message);
  };

  const handleAtomicRecall = () => {
    if (recalling) return;
    setRecalling(true);
    window.setTimeout(() => {
      const res = triggerBucketBAtomicRecall();
      setRecalling(false);
      onFeedback(res.message);
    }, 850);
  };

  const handleDepegBreaker = () => {
    const res = triggerBucketBDepegBreaker();
    onFeedback(res.message);
  };

  return (
    <div className="space-y-6">
      {/* ================================================================= */}
      {/* BUCKET A: CORPORATE TREASURY YIELD (ACTIVE PHASE 1 — OWN FUNDS)   */}
      {/* ================================================================= */}
      <section className="zawira-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F5132]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Bucket A · Active Phase 1 · Zawira Own Corporate Funds Only
            </span>
            <h2 className="font-display text-xl font-semibold text-[#18181B] pt-0.5">
              Corporate Treasury Yield Waterfall (Acct 1030)
            </h2>
            <p className="text-xs text-[#44403C] max-w-2xl">
              Strictly deploys Zawira&apos;s own retained USD corporate fees after operating buffers.
              Zero client escrow principal or 1st-name trust balances are ever touched.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRunWeeklySweep}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium transition-colors shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Run Weekly Corporate Sweep
          </button>
        </div>

        {/* 3-Tier Weekly Sweep Waterfall */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#57534E]">Tier 1 · OpEx Priority</span>
              <span className="rounded-full bg-[#ECFDF5] text-[#0F5132] px-2 py-0.5 font-semibold">
                Funded
              </span>
            </div>
            <p className="font-display text-sm font-semibold text-[#18181B]">
              60-Day Kenya OpEx Buffer
            </p>
            <p className="font-sans tabular-nums text-lg font-bold text-[#18181B]">$8,000.00</p>
            <p className="text-[11px] text-[#57534E]">
              Held in NCBA / Equity KES operating account (2× $4,000/mo lean burn).
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#57534E]">Tier 2 · Liquidity</span>
              <span className="rounded-full bg-[#ECFDF5] text-[#0F5132] px-2 py-0.5 font-semibold">
                Active
              </span>
            </div>
            <p className="font-display text-sm font-semibold text-[#18181B]">
              Partner-Rail &amp; SLA Working Buffer
            </p>
            <p className="font-sans tabular-nums text-lg font-bold text-[#18181B]">
              {formatUsd(availableCorporateSweep)}
            </p>
            <p className="text-[11px] text-[#57534E]">
              Retained USD corporate fees (Acct 1030) ready for weekly sweep to Tier 3.
            </p>
          </div>

          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/50 p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#0F5132]">Tier 3 · 4.50% APY</span>
              <span className="font-sans tabular-nums text-[10px] font-semibold text-[#0F5132]">
                24/7 USDC Settlement
              </span>
            </div>
            <p className="font-display text-sm font-semibold text-[#18181B]">
              Delaware Master Reserve (USYC / T-Bill MMF)
            </p>
            <p className="font-sans tabular-nums text-lg font-bold text-[#18181B]">
              {formatUsd(treasuryYield.bucketASweptUsd)}
            </p>
            <p className="font-sans tabular-nums text-[11px] text-[#0F5132]">
              Projected Annual Yield: <strong>{formatUsd(projectedBucketAAnnualYield)}/yr</strong>{' '}
              ($100k inst. min target)
            </p>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* BUCKET B: CLIENT ESCROW FLOAT YIELD SIMULATOR (PHASE 2/3 ONLY)    */}
      {/* ================================================================= */}
      <section className="zawira-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFECE6] pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 text-[10.5px] font-bold text-[#B45309]">
                PHASE 2/3 SIMULATION
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0F5132]">
                <Lock className="h-3 w-3" />
                Live Phase 1 Acct 4090 Locked at $0.00
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold text-[#18181B]">
              Bucket B · Client Escrow Float Yield Simulator
            </h2>
            <p className="text-xs text-[#44403C] max-w-2xl">
              <strong>Phase 2/3 Pro-Forma Preview — Excluded from Phase 1 Default Alive.</strong>{' '}
              Locked OFF by default under Kenya VASP Regulations 2026 (Legal Notice No. 134
              no-encumbrance mandate).
            </p>
          </div>

          {/* Gated Simulator Toggle */}
          <label className="flex items-start gap-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-4 py-3 cursor-pointer max-w-sm">
            <input
              type="checkbox"
              checked={treasuryYield.bucketBSimulatorEnabled}
              onChange={(e) => setBucketBSimulatorEnabled(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#D6D3CB] accent-[#18181B]"
            />
            <span className="text-[11px] leading-snug text-[#18181B]">
              <strong>Preview Phase 2/3 Opt-In Yield Engine</strong>
              <span className="block text-[#57534E] mt-0.5">
                Requires CBK License + CRCO/Counsel Sign-Off + B2B MSA Consent
              </span>
            </span>
          </label>
        </div>

        {!treasuryYield.bucketBSimulatorEnabled ? (
          <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-center text-[#0F5132] shrink-0">
                <Lock className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-sm font-semibold text-[#18181B]">
                  LOCKED / OFF ($0.00 — Kenya VASP Regulations 2026, Legal Notice No. 134
                  No-Encumbrance Enforced)
                </p>
                <p className="text-xs text-[#44403C] max-w-2xl">
                  All client escrow principal in <code>ApexEscrow.sol</code> remains 100% idle and
                  unencumbered during Phase 1. Toggle the gated preview above to model Phase 2/3
                  opt-in RWA treasury mechanics for investors.
                </p>
              </div>
            </div>
            <span className="font-sans tabular-nums text-lg font-bold text-[#0F5132]">
              Acct 4090: $0.00
            </span>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Circuit Breaker Tripped Crimson Alert */}
            {treasuryYield.bucketBCircuitBreakerTripped && (
              <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#BE123C]">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-sm">
                      CHAINLINK DON CIRCUIT BREAKER TRIPPED — USDC = $
                      {treasuryYield.bucketBDepegPriceUsd.toFixed(3)} (&gt;0.5% De-Peg)
                    </p>
                    <p className="text-[#9F1239]">
                      New RWA deployments halted immediately ($0.00 deployed). One-way Emergency
                      Guardian evacuation executed — 100% of principal ({formatUsd(treasuryYield.bucketBTvlUsd)})
                      returned to liquid reserves.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetBucketBBreaker}
                  className="px-4 py-2 rounded-full bg-white border border-[#FECDD3] hover:bg-[#FFE4E6] text-[#BE123C] font-semibold shrink-0"
                >
                  Reset Circuit Breaker
                </button>
              </div>
            )}

            {/* (a) Governance Cap Selector & (b) TVL Stage Ladder Slider */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Governance Cap Selector */}
              <div className="lg:col-span-5 rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#18181B] flex items-center gap-1.5">
                  <Sliders className="h-3.5 w-3.5 text-[#0F5132]" />
                  Governance Deployment Cap
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setBucketBGovernanceCap('PHASE_2_40_60')}
                    className={`w-full rounded-xl border p-3 text-left text-xs transition-all ${
                      treasuryYield.bucketBGovernanceCap === 'PHASE_2_40_60'
                        ? 'bg-white border-[#18181B] shadow-xs'
                        : 'bg-[#F7F5F0] border-[#E5E1D8] text-[#57534E]'
                    }`}
                  >
                    <p className="font-semibold text-[#18181B]">
                      Phase 2 Conservative (40% Deployed / 60% Liquid Buffer)
                    </p>
                    <p className="text-[11px] text-[#57534E] mt-0.5">
                      Maximum instant liquidity headroom for fast FOB releases.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBucketBGovernanceCap('PHASE_3_80_20')}
                    className={`w-full rounded-xl border p-3 text-left text-xs transition-all ${
                      treasuryYield.bucketBGovernanceCap === 'PHASE_3_80_20'
                        ? 'bg-white border-[#18181B] shadow-xs'
                        : 'bg-[#F7F5F0] border-[#E5E1D8] text-[#57534E]'
                    }`}
                  >
                    <p className="font-semibold text-[#18181B]">
                      Phase 3 Scale (80% Deployed / 20% Liquid Buffer)
                    </p>
                    <p className="text-[11px] text-[#57534E] mt-0.5">
                      Gated by 48-hour Multi-Sig Timelock + automated atomic recall.
                    </p>
                  </button>
                </div>
              </div>

              {/* TVL Stage & Phased Protocol Ladder Slider */}
              <div className="lg:col-span-7 rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#18181B]">
                      Simulated Opt-In Escrow TVL &amp; Phased Protocol Ladder
                    </p>
                    <p className="text-[11px] text-[#0F5132] font-semibold mt-0.5">
                      {ladder.label} ({ladder.range})
                    </p>
                  </div>
                  <span className="font-sans tabular-nums text-xl font-bold text-[#18181B]">
                    {formatUsd(treasuryYield.bucketBTvlUsd)}
                  </span>
                </div>

                <input
                  type="range"
                  min={100_000}
                  max={10_000_000}
                  step={100_000}
                  value={treasuryYield.bucketBTvlUsd}
                  onChange={(e) => setBucketBTvlUsd(Number(e.target.value))}
                  className="w-full accent-[#18181B] cursor-pointer"
                />

                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px] font-sans tabular-nums">
                  {[
                    { label: '$250k (Stage 1)', val: 250_000 },
                    { label: '$1M (Stage 2)', val: 1_000_000 },
                    { label: '$3.5M (Stage 2)', val: 3_500_000 },
                    { label: '$7.5M (Stage 3)', val: 7_500_000 },
                    { label: '$10M+ (Stage 3)', val: 10_000_000 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setBucketBTvlUsd(preset.val)}
                      className={`px-2.5 py-1 rounded-lg border transition-colors ${
                        treasuryYield.bucketBTvlUsd === preset.val
                          ? 'bg-[#18181B] border-[#18181B] text-white font-semibold'
                          : 'bg-white border-[#E5E1D8] text-[#57534E] hover:text-[#18181B]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Phased Protocol Ladder Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                  {[
                    {
                      stage: 1,
                      title: 'Stage 1 ($50k–$500k)',
                      mix: '40% Aave V3 Prime · 60% Liquid USDC',
                    },
                    {
                      stage: 2,
                      title: 'Stage 2 ($500k–$5M)',
                      mix: '50% Circle USYC & Ondo OUSG · 10% Aave V3 · 40% Liquid USDC',
                    },
                    {
                      stage: 3,
                      title: 'Stage 3 ($5M+)',
                      mix: '50% BlackRock BUIDL & Circle USYC · 30% Ondo & Aave · 20% Liquid USDC',
                    },
                  ].map((s) => (
                    <div
                      key={s.stage}
                      className={`rounded-lg border p-2.5 ${
                        ladder.stage === s.stage
                          ? 'bg-[#ECFDF5] border-[#0F5132] text-[#18181B]'
                          : 'bg-white border-[#E7E5DF] text-[#57534E] opacity-70'
                      }`}
                    >
                      <p className="font-semibold">{s.title}</p>
                      <p className="text-[10px] mt-0.5 leading-snug">{s.mix}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* (c) End-to-End Pipeline Diagram & Live Accrual Readout */}
            <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0] p-5 space-y-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                End-to-End Smart Treasury Routing Pipeline (Phase 2/3 Pro-Forma)
              </p>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
                {[
                  {
                    step: '1. Escrow Vault',
                    title: 'ApexEscrow.sol Locked Principal',
                    value: formatUsd(treasuryYield.bucketBTvlUsd),
                    sub: '100% client-owned principal',
                  },
                  {
                    step: '2. Treasury Router',
                    title: 'ApexTreasury.sol Router',
                    value: `${Math.round(capMaxDeployRatio * 100)}% Cap / ${formatUsd(liquidBufferUsd)} Liquid`,
                    sub: treasuryYield.bucketBCircuitBreakerTripped
                      ? 'PAUSED · Emergency Guardian'
                      : 'Enforces liquid floor onchain',
                  },
                  {
                    step: '3. Whitelisted Venues',
                    title: 'Whitelisted RWA Venues (4.50% APY)',
                    value: formatUsd(deployedUsd),
                    sub: ladder.allocation,
                  },
                  {
                    step: '4. Yield Split',
                    title: 'Yield = max(0, Redeemed − Principal)',
                    value: `${formatUsd(transit30DayYieldUsd)} / 30d`,
                    sub: `Annualized: ${formatUsd(annualizedProFormaYieldUsd)}/yr (Pro-Forma)`,
                  },
                ].map((node, idx) => (
                  <div
                    key={node.step}
                    className="relative rounded-xl bg-white border border-[#E7E5DF] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-[#0F5132]">
                      <span>{node.step}</span>
                      {idx < 3 && (
                        <ArrowRight className="h-3 w-3 text-[#57534E] hidden md:inline" />
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#18181B] leading-snug">
                      {node.title}
                    </p>
                    <p className="font-sans tabular-nums text-sm font-bold text-[#18181B]">
                      {node.value}
                    </p>
                    <p className="text-[10px] text-[#57534E] leading-snug">{node.sub}</p>
                  </div>
                ))}
              </div>

              {/* Pro-Forma Accrual Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="rounded-xl bg-white border border-[#E7E5DF] p-3.5">
                  <p className="text-[11px] text-[#57534E]">Simulated 30-Day Transit Yield</p>
                  <p className="font-sans tabular-nums text-xl font-bold text-[#18181B]">
                    {formatUsd(transit30DayYieldUsd)}
                  </p>
                  <p className="text-[10.5px] text-[#57534E]">At 4.50% APY on {formatUsd(deployedUsd)}</p>
                </div>
                <div className="rounded-xl bg-white border border-[#E7E5DF] p-3.5">
                  <p className="text-[11px] text-[#57534E]">Annualized Pro-Forma Projection</p>
                  <p className="font-sans tabular-nums text-xl font-bold text-[#18181B]">
                    {formatUsd(annualizedProFormaYieldUsd)}
                  </p>
                  <p className="text-[10.5px] text-[#B45309] font-medium">
                    Excluded from Phase 1 Default Alive
                  </p>
                </div>
                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5">
                  <p className="text-[11px] text-[#0F5132] font-medium">
                    Live Phase 1 Trial Balance (Acct 4090)
                  </p>
                  <p className="font-sans tabular-nums text-xl font-bold text-[#18181B]">$0.00</p>
                  <p className="text-[10.5px] text-[#0F5132]">
                    Unaffected by Phase 2/3 simulator
                  </p>
                </div>
              </div>
            </div>

            {/* (d) Two Interactive Safety Stress-Test Buttons */}
            <div className="rounded-2xl border border-[#E7E5DF] bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#0F5132]" />
                  Interactive Smart-Treasury Safety Stress Tests
                </p>
                {treasuryYield.bucketBLastAtomicRecallSec && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[10.5px] font-semibold font-sans tabular-nums text-[#0F5132]">
                    <CheckCircle2 className="h-3 w-3" />
                    Last Atomic Recall: {treasuryYield.bucketBLastAtomicRecallSec}s (&lt;60s SLA)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={recalling}
                  onClick={handleAtomicRecall}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white text-xs font-medium transition-colors"
                >
                  {recalling ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Zap className="h-3.5 w-3.5" />
                  )}
                  {recalling
                    ? 'Recalling 100% Principal to ApexEscrow.sol...'
                    : 'Simulate Milestone Trigger (<60s Atomic Recall)'}
                </button>

                <button
                  type="button"
                  onClick={handleDepegBreaker}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3] text-xs font-semibold transition-colors"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Simulate &gt;0.5% USDC De-Peg Circuit Breaker (USDC = $0.994)
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};