import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  FileCheck2,
  Landmark,
  Lock,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { formatUsd } from '@/components/shared/StatusBadge';
import { computeApexTradeScore, useTradeScoreStore } from '@/engine/tradeScore';
import { useZawiraStore } from '@/store/useZawiraStore';

/** Clean Institutional Semi-Circular Arc Gauge (300 - 850 scale) */
const ApexScoreGauge: React.FC<{ score: number; tier: 0 | 1 | 2 }> = ({ score, tier }) => {
  const clamped = Math.max(300, Math.min(850, score));
  const pct = (clamped - 300) / 550; // 0.0 -> 1.0
  const radius = 84;
  const cx = 110;
  const cy = 104;
  const arcLength = Math.PI * radius; // semicircle circumference
  const dashOffset = arcLength * (1 - pct);

  const strokeColor = tier === 2 ? '#0F5132' : tier === 1 ? '#18181B' : '#B45309';

  return (
    <div className="relative flex flex-col items-center">
      <svg viewBox="0 0 220 124" className="w-60 h-34 overflow-visible" aria-label={`Apex Trade Score ${score}`}>
        {/* Background Track */}
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="#EFECE6"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Active Progress Arc */}
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={arcLength}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 600ms ease, stroke 300ms ease' }}
        />

        {/* Scale Labels */}
        <text x="18" y="120" fill="#57534E" fontSize="10" fontFamily="DM Sans, sans-serif">
          300
        </text>
        <text x="128" y="20" fill="#57534E" fontSize="9.5" fontFamily="DM Sans, sans-serif">
          650 T1
        </text>
        <text x="176" y="42" fill="#0F5132" fontSize="9.5" fontFamily="DM Sans, sans-serif">
          750 T2
        </text>
        <text x="186" y="120" fill="#57534E" fontSize="10" fontFamily="DM Sans, sans-serif">
          850
        </text>
      </svg>

      <div className="-mt-14 text-center">
        <p className="font-sans tabular-nums text-4xl font-bold tracking-tight text-[#18181B]">
          {score}
        </p>
        <p className="text-[11px] font-medium text-[#57534E] mt-0.5">out of 850</p>
      </div>
    </div>
  );
};

export const TradeScorePage: React.FC = () => {
  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const orders = useZawiraStore((s) => s.orders);
  const walletTopUps = useZawiraStore((s) => s.walletTopUps);

  const boostToPrimeActive = useTradeScoreStore((s) => s.boostToPrimeActive);
  const resetPrimeBoost = useTradeScoreStore((s) => s.resetPrimeBoost);

  const [manualPreview2080, setManualPreview2080] = useState(false);
  const [waterfallMode, setWaterfallMode] = useState<'NORMAL_REPAYMENT' | 'DEFAULT_LIQUIDATED'>(
    'NORMAL_REPAYMENT'
  );

  const currentBusiness =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  const report = useMemo(() => {
    if (!currentBusiness) return null;
    return computeApexTradeScore({
      business: currentBusiness,
      orders,
      topUps: walletTopUps,
      boostToPrime: boostToPrimeActive,
    });
  }, [currentBusiness, orders, walletTopUps, boostToPrimeActive]);

  if (!currentBusiness || !report) return null;

  const show2080Simulator = report.score >= 750 || manualPreview2080;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
            Verifiable Onchain &amp; Fiat Trade Credit Profile
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#18181B]">
            Apex Trade Score &amp; Smart LC Graduation
          </h1>
          <p className="mt-1 text-sm text-[#44403C]">
            {currentBusiness.legalName} · Every Phase 1 settled shipment builds your verified
            underwriting score for Phase 3 external credit pools.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {report.isBoostedToPrime && (
            <button
              type="button"
              onClick={resetPrimeBoost}
              className="px-3.5 py-2 rounded-full border border-[#D6D3CB] bg-white hover:bg-[#EFECE6] text-xs font-medium text-[#18181B]"
            >
              Restore Live Phase 1 Score
            </button>
          )}
          <Link
            to="/app/orders/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium transition-colors"
          >
            Settle Trade to Build Score
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Hero Row: Score Gauge Card (Left) + Active Tier & External Credit Decoupling (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Radial Gauge Card */}
        <div className="lg:col-span-5 zawira-card p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Live Apex Trade Score
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                report.tier === 2
                  ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                  : report.tier === 1
                    ? 'bg-[#F7F5F0] text-[#18181B] border-[#D6D3CB]'
                    : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
              }`}
            >
              {report.tierBadge}
            </span>
          </div>

          <div className="py-1">
            <ApexScoreGauge score={report.score} tier={report.tier} />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#EFECE6] text-center font-sans tabular-nums">
            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-2.5">
              <p className="text-[10px] text-[#57534E]">Settled Vol</p>
              <p className="text-xs font-bold text-[#18181B] mt-0.5">
                {formatUsd(report.metrics.settledVolumeUsd)}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-2.5">
              <p className="text-[10px] text-[#57534E]">Dispute-Free</p>
              <p className="text-xs font-bold text-[#18181B] mt-0.5">
                {report.metrics.disputeFreeTradeCount} trades
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-2.5">
              <p className="text-[10px] text-[#57534E]">Quality Pass</p>
              <p className="text-xs font-bold text-[#0F5132] mt-0.5">
                {report.metrics.supplierPassRatePct}%
              </p>
            </div>
          </div>
        </div>

        {/* Right: Active Tier Status & External Credit Decoupling */}
        <div className="lg:col-span-7 zawira-card p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5132]">
                <Award className="h-4 w-4" />
                Active Merchant Standing
              </span>
              <span className="rounded-full bg-[#F7F5F0] border border-[#E5E1D8] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#18181B]">
                External Credit Decoupling · Zero Balance-Sheet Lending
              </span>
            </div>

            <h2 className="font-display text-xl font-semibold text-[#18181B]">
              {report.tierName}
            </h2>

            {report.nextTierThreshold ? (
              <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-sans tabular-nums">
                  <span className="font-semibold text-[#18181B]">
                    Next Milestone: {report.nextTierHint}
                  </span>
                  <span className="text-[#57534E] font-medium">
                    {report.score} / {report.nextTierThreshold}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#E5E1D8] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0F5132] transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.round((report.score / report.nextTierThreshold) * 100))}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#57534E]">
                  Settle additional Mode 2 or Mode 1 shipments via your 1st-name corporate vIBAN
                  to advance your score live on this dashboard.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 flex items-center gap-3 text-xs text-[#0F5132]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <div>
                  <p className="font-bold text-[#18181B]">
                    Prime Enterprise Threshold Achieved ({report.score} / 850)
                  </p>
                  <p className="mt-0.5">
                    Eligible for Phase 3 20/80 Usance Smart LC tranches backed by UNCITRAL MLETR
                    eBL title lock and external RWA/bank liquidity pools.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Mandatory Institutional Decoupling Note */}
          <div className="rounded-xl border border-[#E7E5DF] bg-[#F7F5F0] p-4 flex items-start gap-3 text-xs text-[#44403C]">
            <ShieldCheck className="h-4 w-4 text-[#0F5132] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Computed from verified settlement, vIBAN, and logistics telemetry. Phase 3 credit
              tranches are underwritten exclusively by external RWA liquidity pools (Mansa) and
              Tier-1 partner banks (AfDB-backed)—Zawira never lends off its own balance sheet.
            </p>
          </div>
        </div>
      </div>

      {/* 5-Factor Algorithmic Underwriting Breakdown (Exact Section 6.6.2 Weights) */}
      <section className="zawira-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Section 6.6.2 Algorithmic Underwriting Telemetry
            </p>
            <h2 className="font-display text-lg font-semibold text-[#18181B] mt-0.5">
              5-Factor Apex Trade Score Breakdown (850 Points Maximum)
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-sans tabular-nums font-semibold text-[#0F5132]">
            <TrendingUp className="h-4 w-4" />
            Live Score: {report.score} / 850 pts
          </span>
        </div>

        <div className="space-y-4">
          {report.factors.map((f, idx) => {
            const pct = Math.min(100, Math.round((f.earnedPoints / f.maxPoints) * 100));
            return (
              <div
                key={f.id}
                className="rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-full bg-[#18181B] text-white text-[10px] font-semibold font-sans tabular-nums inline-flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-[#18181B]">{f.label}</span>
                    <span className="rounded-full bg-white border border-[#E5E1D8] px-2 py-0.5 text-[10.5px] font-sans tabular-nums font-semibold text-[#57534E]">
                      {f.weightPct}% Weight
                    </span>
                  </div>
                  <span className="font-sans tabular-nums font-bold text-[#18181B]">
                    {f.earnedPoints} / {f.maxPoints} pts{' '}
                    <span className="text-[#0F5132] font-semibold">({pct}%)</span>
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-[#E5E1D8] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#18181B] transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#57534E]">
                  <span>Source: {f.telemetrySource}</span>
                  <span className="font-sans tabular-nums font-medium text-[#18181B]">
                    {f.metricReadout}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3-Tier Merchant Graduation Ladder */}
      <section className="space-y-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Merchant Credit Graduation Path
          </p>
          <h2 className="font-display text-lg font-semibold text-[#18181B]">
            3-Tier Graduation Ladder (Zero Balance-Sheet Risk to Zawira)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              tierNum: 0 as const,
              phaseTag: 'Active Phase 1–2',
              title: 'Tier 0 — New Merchant',
              structure: '100% Cash-Upfront Escrow',
              criteria: [
                'SmileID / Prembly KYB Tier 2 Verified',
                '1st-Name Segregated KES Trust Sub-Account',
                'Builds verifiable onchain & vIBAN trade history',
              ],
            },
            {
              tierNum: 1 as const,
              phaseTag: 'Phase 3 Preview',
              title: 'Tier 1 — Verified Velocity',
              structure: '50% Upfront / 50% Externally Financed',
              criteria: [
                'Apex Trade Score >= 650',
                '$250,000+ settled corridor volume',
                '>= 5 dispute-free trades · eBL title lock',
              ],
            },
            {
              tierNum: 2 as const,
              phaseTag: 'Phase 3 Preview',
              title: 'Tier 2 — Prime Enterprise',
              structure: '20/80 Usance Smart LC (30–60d)',
              criteria: [
                'Apex Trade Score >= 750',
                '$1,000,000+ settled corridor volume',
                '>95% supplier pass rate · 20% down / 80% external pool',
              ],
            },
          ].map((card) => {
            const isActive = report.tier === card.tierNum;
            return (
              <div
                key={card.tierNum}
                className={`zawira-card p-6 space-y-4 transition-all ${
                  isActive ? 'border-[#18181B] ring-1 ring-[#18181B]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border ${
                      card.tierNum === 0
                        ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                        : 'bg-[#F7F5F0] text-[#57534E] border-[#E5E1D8]'
                    }`}
                  >
                    {card.phaseTag}
                  </span>
                  {isActive && (
                    <span className="rounded-full bg-[#18181B] text-white px-2.5 py-0.5 text-[10px] font-semibold">
                      Current Tier
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="font-display text-base font-semibold text-[#18181B]">
                    {card.title}
                  </h3>
                  <p className="text-xs font-semibold text-[#0F5132] mt-1">{card.structure}</p>
                </div>

                <ul className="space-y-2 text-xs text-[#44403C]">
                  {card.criteria.map((c) => (
                    <li key={c} className="flex items-start gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#0F5132] shrink-0 mt-0.5" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Phase 3 Preview: $100,000 20/80 eBL Smart LC & Liquidation Waterfall Simulator */}
      <section className="zawira-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFECE6] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 text-[10.5px] font-bold text-[#B45309]">
                PHASE 3 CREDIT DECOUPLING PREVIEW
              </span>
              <span className="text-[11px] font-medium text-[#57534E]">
                External RWA Pools (Mansa) &amp; AfDB-Backed Partner Banks
              </span>
            </div>
            <h2 className="font-display text-lg font-semibold text-[#18181B]">
              $100,000 20/80 eBL Smart LC &amp; Liquidation Waterfall Simulator
            </h2>
          </div>

          {report.score < 750 && (
            <button
              type="button"
              onClick={() => setManualPreview2080((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D6D3CB] bg-white hover:bg-[#EFECE6] text-xs font-medium text-[#18181B] transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#0F5132]" />
              {manualPreview2080 ? 'Hide 20/80 Preview' : 'Preview 20/80 Mechanics'}
            </button>
          )}
        </div>

        {!show2080Simulator ? (
          <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-start gap-3">
              <Lock className="h-5 w-5 text-[#57534E] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#18181B]">
                  Tier 2 Prime Enterprise (Score &gt;= 750) Required for Live 20/80 Smart LC
                </p>
                <p className="text-[#57534E] mt-0.5">
                  Click <strong>Preview 20/80 Mechanics</strong> above (or use{' '}
                  <strong>Boost Trade Score → Tier 2 Prime (785)</strong> in Demo Controls) to
                  inspect the UNCITRAL MLETR eBL title lock and liquidation waterfall.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setManualPreview2080(true)}
              className="px-4 py-2 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white font-medium shrink-0"
            >
              Preview 20/80 Mechanics
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* 3-Step Origination & eBL Lock Pipeline */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Step 1 · Co-Funded Capital Stack
                </p>
                <p className="font-sans tabular-nums text-base font-bold text-[#18181B]">
                  $20,000 (20%) + $80,000 (80%)
                </p>
                <p className="text-[11px] text-[#44403C]">
                  Importer posts <strong>$20,000</strong> equity margin; External RWA Pool (Mansa /
                  AfDB-backed partner bank) injects <strong>$80,000</strong> liquidity tranche.
                </p>
              </div>

              <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Step 2 · Upfront Supplier Settlement
                </p>
                <p className="font-sans tabular-nums text-base font-bold text-[#0F5132]">
                  $100,000 → ¥666,460.00 RMB
                </p>
                <p className="text-[11px] text-[#44403C]">
                  Shenzhen factory receives <strong>100% upfront onshore RMB</strong> via HashKey /
                  StraitsX upon verified container loading (zero supplier credit exposure).
                </p>
              </div>

              <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Step 3 · Programmable Title Collateral
                </p>
                <p className="font-mono text-xs font-semibold text-[#18181B]">
                  eblTokenId: 0xEBL-MLETR-2026-8841
                </p>
                <p className="text-[11px] text-[#44403C]">
                  UNCITRAL MLETR electronic Bill of Lading locked inside{' '}
                  <code>ApexEscrowV2</code> until 30–60 day usance repayment completes.
                </p>
              </div>
            </div>

            {/* Interactive Outcome Switcher: Normal Repayment vs. Default Waterfall */}
            <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold text-[#18181B]">
                  Simulate Day 45–60 Settlement Outcome
                </p>
                <div className="inline-flex rounded-xl border border-[#E5E1D8] bg-[#EFECE6] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setWaterfallMode('NORMAL_REPAYMENT')}
                    className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all ${
                      waterfallMode === 'NORMAL_REPAYMENT'
                        ? 'bg-white text-[#0F5132] shadow-xs'
                        : 'text-[#57534E] hover:text-[#18181B]'
                    }`}
                  >
                    Normal Repayment (eBL Released)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaterfallMode('DEFAULT_LIQUIDATED')}
                    className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all ${
                      waterfallMode === 'DEFAULT_LIQUIDATED'
                        ? 'bg-[#FFF1F2] text-[#BE123C] shadow-xs'
                        : 'text-[#57534E] hover:text-[#18181B]'
                    }`}
                  >
                    Default Waterfall (DEFAULT_LIQUIDATED)
                  </button>
                </div>
              </div>

              {waterfallMode === 'NORMAL_REPAYMENT' ? (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0F5132] inline-flex items-center gap-1.5">
                      <Landmark className="h-3.5 w-3.5" />
                      1. Usance Repayment (Day 45)
                    </p>
                    <p className="font-sans tabular-nums text-base font-bold text-[#18181B]">
                      $80,000 + $1,200 Fee
                    </p>
                    <p className="text-[#44403C]">
                      Importer wires KES equivalent to repay the 80% external liquidity tranche +
                      1.50% financing fee.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0F5132] inline-flex items-center gap-1.5">
                      <FileCheck2 className="h-3.5 w-3.5" />
                      2. Atomic eBL Title Transfer
                    </p>
                    <p className="font-mono text-xs font-semibold text-[#18181B]">
                      0xEBL-MLETR-2026-8841 → Buyer
                    </p>
                    <p className="text-[#44403C]">
                      <code>ApexEscrowV2</code> releases electronic Bill of Lading title to the
                      importer for instant Mombasa ICD clearance.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0F5132] inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      3. External Lender Made Whole
                    </p>
                    <p className="font-sans tabular-nums text-base font-bold text-[#0F5132]">
                      $0 Zawira Credit Exposure
                    </p>
                    <p className="text-[#44403C]">
                      Mansa / Partner Bank earns yield; Zawira collects orchestration fee with zero
                      balance-sheet lending.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#BE123C]">
                      <AlertTriangle className="h-4 w-4" />
                      State 9 · DEFAULT_LIQUIDATED — Programmatic Off-Taker Liquidation Waterfall
                    </span>
                    <span className="font-sans tabular-nums text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white border border-[#FECDD3] text-[#BE123C]">
                      Zero Court Litigation · Lender 100% Whole
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 font-sans tabular-nums">
                    <div className="rounded-lg bg-white border border-[#FECDD3] p-3 space-y-1">
                      <p className="text-[10.5px] font-semibold uppercase text-[#57534E]">
                        1. Off-Taker eBL Reassignment
                      </p>
                      <p className="text-sm font-bold text-[#18181B]">
                        $85,000 Recovery (15% Discount)
                      </p>
                      <p className="text-[11px] text-[#44403C]">
                        Upon Day 60 default, <code>ApexEscrowV2</code> reassigns{' '}
                        <span className="font-mono">eblTokenId</span> to a pre-vetted Nairobi
                        wholesale off-taker at 85¢ on the dollar.
                      </p>
                    </div>

                    <div className="rounded-lg bg-white border border-[#FECDD3] p-3 space-y-1">
                      <p className="text-[10.5px] font-semibold uppercase text-[#57534E]">
                        2. Senior External Lender Recovery
                      </p>
                      <p className="text-sm font-bold text-[#0F5132]">
                        $81,200 Paid (100% Whole)
                      </p>
                      <p className="text-[11px] text-[#44403C]">
                        External RWA pool / partner bank receives 100% of its $80,000 principal +
                        $1,200 accrued yield automatically before any junior claim.
                      </p>
                    </div>

                    <div className="rounded-lg bg-white border border-[#FECDD3] p-3 space-y-1">
                      <p className="text-[10.5px] font-semibold uppercase text-[#57534E]">
                        3. First-Loss Buffer &amp; Residual
                      </p>
                      <p className="text-sm font-bold text-[#18181B]">
                        $3,800 Residual · $0 Zawira Loss
                      </p>
                      <p className="text-[11px] text-[#44403C]">
                        Importer&apos;s 20% ($20k) first-loss equity absorbs the 15% liquidation
                        discount; $3,800 covers port demurrage &amp; residual return.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};