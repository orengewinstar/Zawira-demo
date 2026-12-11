import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  CheckCircle2,
  Coins,
  FastForward,
  Landmark,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { formatUsd } from '@/components/shared/StatusBadge';
import { MAX_DEMO_TX_USD, parseSafeAmount, sanitizeCurrencyInput } from '@/utils/sanitizeAmount';
import { useOperationsStore } from '@/store/useOperationsStore';

interface TreasuryYieldTabProps {
  corporateFeeBalanceUsd: number;
  netContributionUsd: number;
  onFeedback: (msg: string) => void;
}

const MORPHO_APY = 0.0505; // 5.05% APY

function getProtocolLadderStage(tvlUsd: number) {
  if (tvlUsd <= 500_000) {
    return {
      stage: 1,
      range: '$50k–$500k',
      label: 'Stage 1 · Morpho Vaults on Arc (~5.0% APY) + Aave V3',
      allocation: '40% Morpho Arc Vaults & Aave V3 Prime · 60% Liquid USDC',
    };
  }
  if (tvlUsd < 5_000_000) {
    return {
      stage: 2,
      range: '$500k–$5M',
      label: 'Stage 2 · Tokenized T-Bills + Morpho Arc',
      allocation: '50% Circle USYC & Ondo OUSG · 10% Morpho / Aave V3 · 40% Liquid USDC',
    };
  }
  return {
    stage: 3,
    range: '$5M+',
    label: 'Stage 3 · Institutional RWA Scale',
    allocation: '50% BlackRock BUIDL & Circle USYC · 30% Ondo & Morpho/Aave · 20% Liquid USDC',
  };
}

export const TreasuryYieldTab: React.FC<TreasuryYieldTabProps> = ({
  corporateFeeBalanceUsd,
  netContributionUsd,
  onFeedback,
}) => {
  const treasuryYield = useOperationsStore((s) => s.treasuryYield);
  const allocateCorporateCapital = useOperationsStore((s) => s.allocateCorporateCapital);
  const mintCircleUsyc = useOperationsStore((s) => s.mintCircleUsyc);
  const accrueUsycYieldDays = useOperationsStore((s) => s.accrueUsycYieldDays);
  const redeemUsycToUsdc = useOperationsStore((s) => s.redeemUsycToUsdc);

  const setBucketBSimulatorEnabled = useOperationsStore((s) => s.setBucketBSimulatorEnabled);
  const setBucketBGovernanceCap = useOperationsStore((s) => s.setBucketBGovernanceCap);
  const setBucketBTvlUsd = useOperationsStore((s) => s.setBucketBTvlUsd);
  const deployFloatToMorphoVault = useOperationsStore((s) => s.deployFloatToMorphoVault);
  const accrueMorphoInterest30d = useOperationsStore((s) => s.accrueMorphoInterest30d);
  const triggerBucketBAtomicRecall = useOperationsStore((s) => s.triggerBucketBAtomicRecall);
  const triggerBucketBDepegBreaker = useOperationsStore((s) => s.triggerBucketBDepegBreaker);
  const resetBucketBBreaker = useOperationsStore((s) => s.resetBucketBBreaker);

  const [allocRawUsd, setAllocRawUsd] = useState<string>('100,000');
  const [mintRawUsd, setMintRawUsd] = useState<string>('100,000');
  const [recalling, setRecalling] = useState(false);

  // Safe numeric projections (Bucket A)
  const liquidCorpUsdc = treasuryYield.corporateLiquidUsdcUsd ?? 0;
  const usycSharesHeld = treasuryYield.usycSharesHeld ?? 0;
  const usycNav = treasuryYield.usycNavPriceUsd ?? 1.042;
  const usycBasis = treasuryYield.usycPrincipalBasisUsd ?? 0;
  const usycMarkValueUsd = Math.round(usycSharesHeld * usycNav * 100) / 100;
  const usycUnrealizedYieldUsd = Math.max(
    0,
    Math.round((usycMarkValueUsd - usycBasis) * 100) / 100
  );
  const usycRealizedTotalUsd = treasuryYield.usycTotalRealizedYieldUsd ?? 0;
  const usycTxLog = treasuryYield.usycTxLog ?? [];

  const retainedFeesSweepable = Math.max(
    Math.round(Math.max(corporateFeeBalanceUsd, netContributionUsd) * 100) / 100,
    12_500
  );

  // Safe numeric projections (Bucket B / Morpho Vault)
  const capPct = treasuryYield.bucketBGovernanceCap === 'PHASE_2_40_60' ? 40 : 80;
  const bufferPct = 100 - capPct;
  const capRatio = capPct / 100;
  const ladder = getProtocolLadderStage(treasuryYield.bucketBTvlUsd);

  const morphoDeposited = treasuryYield.morphoDepositedUsd ?? 0;
  const morphoShares = treasuryYield.morphoSharesHeld ?? 0;
  const morphoSharePrice = treasuryYield.morphoSharePriceUsd ?? 1.0;
  const morphoCurrentValue = Math.round(morphoShares * morphoSharePrice * 100) / 100;
  const morphoAccruedYield = Math.max(
    0,
    Math.round((morphoCurrentValue - morphoDeposited) * 100) / 100
  );
  const morphoLiquidBufferUsd = Math.max(0, treasuryYield.bucketBTvlUsd - morphoDeposited);
  const morphoTxLog = treasuryYield.morphoTxLog ?? [];

  const projected30dMorphoYield =
    Math.round(
      (morphoDeposited > 0 ? morphoDeposited : treasuryYield.bucketBTvlUsd * capRatio) *
        MORPHO_APY *
        (30 / 365) *
        100
    ) / 100;

  const parseNumeric = (raw: string) => parseSafeAmount(raw, MAX_DEMO_TX_USD);
  const formatInput = (raw: string) => sanitizeCurrencyInput(raw, MAX_DEMO_TX_USD);

  // Bucket A Handlers
  const handleCustomAllocate = () => {
    const amt = parseNumeric(allocRawUsd);
    const res = allocateCorporateCapital(amt, 'Delaware C-Corp Reserve / Retained Fees');
    if (res.ok) setMintRawUsd(Math.round(liquidCorpUsdc + amt).toLocaleString('en-US'));
    onFeedback(res.message);
  };

  const handleSweepRetainedFees = () => {
    const res = allocateCorporateCapital(
      retainedFeesSweepable,
      'Retained Corporate Fees (Acct 1030)'
    );
    if (res.ok) {
      setMintRawUsd(Math.round(liquidCorpUsdc + retainedFeesSweepable).toLocaleString('en-US'));
    }
    onFeedback(res.message);
  };

  const handleSeedDelaware100k = () => {
    const res = allocateCorporateCapital(100_000, 'Zawira Inc. Delaware Master Reserve');
    if (res.ok) {
      setMintRawUsd(Math.round(liquidCorpUsdc + 100_000).toLocaleString('en-US'));
    }
    onFeedback(res.message);
  };

  const handleMintUsyc = () => {
    const amt = parseNumeric(mintRawUsd);
    const res = mintCircleUsyc(amt);
    onFeedback(res.message);
  };

  const handleAccrueUsyc = (days: 30 | 90) => {
    const res = accrueUsycYieldDays(days);
    onFeedback(res.message);
  };

  const handleRedeemUsyc = () => {
    const res = redeemUsycToUsdc();
    onFeedback(res.message);
  };

  // Bucket B Morpho Handlers
  const handleDeployMorpho = () => {
    const res = deployFloatToMorphoVault();
    onFeedback(res.message);
  };

  const handleAccrueMorpho = () => {
    const res = accrueMorphoInterest30d();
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
    <div className="space-y-7">
      {/* =================================================================== */}
      {/* BUCKET A: COMPLETE CIRCLE USYC 24/7 ATM TREASURY DESK (PHASE 1)     */}
      {/* =================================================================== */}
      <section className="zawira-card p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFECE6] pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F5132]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Bucket A · Active Phase 1 · Own Corporate Funds Only
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F5F0] border border-[#E5E1D8] px-2.5 py-0.5 text-[11px] font-medium text-[#57534E]">
                Zero Client Funds Touched · Acct 4090 = $0.00
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold text-[#18181B]">
              Circle USYC 24/7 ATM Corporate Treasury Desk (4.65% APY)
            </h2>
            <p className="text-xs text-[#44403C] max-w-3xl">
              Strictly invests Zawira&apos;s retained fee capital (Acct 1030) and Delaware C-Corp
              reserves into tokenized U.S. Treasury Bills (Circle USYC) via 24/7 smart-contract
              mint &amp; redemption. Realized yield posts to{' '}
              <strong className="text-[#18181B]">Acct 4080 (Corporate Treasury Yield)</strong>.
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] px-4 py-2.5 text-right text-xs">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
              3-Tier Corporate Waterfall
            </p>
            <p className="text-[11px] text-[#18181B] font-medium mt-0.5">
              Tier 1 OpEx ($8k) → Tier 2 Buffer → Tier 3 USYC
            </p>
          </div>
        </div>

        {/* Live Corporate Holdings Table / Readout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-sans tabular-nums">
          <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1">
            <p className="text-[11px] font-medium text-[#57534E]">Liquid Corporate USDC</p>
            <p className="text-2xl font-bold text-[#18181B]">{formatUsd(liquidCorpUsdc)}</p>
            <p className="text-[11px] text-[#57534E]">Ready for USYC ATM minting</p>
          </div>

          <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1">
            <p className="text-[11px] font-medium text-[#57534E]">Held Circle USYC Shares</p>
            <p className="text-2xl font-bold text-[#18181B]">
              {usycSharesHeld.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
            <p className="text-[11px] text-[#0F5132] font-semibold">
              Mark Value: {formatUsd(usycMarkValueUsd)}
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1">
            <p className="text-[11px] font-medium text-[#57534E]">Current USYC NAV Price</p>
            <p className="text-2xl font-bold text-[#18181B]">${usycNav.toFixed(4)}</p>
            <p className="text-[11px] text-[#57534E]">
              4.65% APY · +{treasuryYield.usycAccruedDays ?? 0}d accrued
            </p>
          </div>

          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-4 space-y-1">
            <p className="text-[11px] font-semibold text-[#0F5132]">
              Corporate Yield (Acct 4080)
            </p>
            <p className="text-2xl font-bold text-[#18181B]">
              {formatUsd(usycUnrealizedYieldUsd)}
            </p>
            <p className="text-[11px] text-[#0F5132]">
              Realized to Ledger: <strong>{formatUsd(usycRealizedTotalUsd)}</strong>
            </p>
          </div>
        </div>

        {/* 4-Step Interactive Execution Pipeline */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* STEP 1: Allocate Corporate Capital */}
          <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0]/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#18181B]">
                Step 1 · Allocate Corporate Capital (Own Funds)
              </span>
              <span className="text-[10.5px] font-semibold text-[#57534E]">Acct 1030 / Delaware</span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSweepRetainedFees}
                className="px-3 py-1.5 rounded-full bg-white hover:bg-[#EFECE6] border border-[#D6D3CB] text-[11px] font-semibold text-[#18181B] font-sans tabular-nums"
              >
                Sweep Retained Fees ({formatUsd(retainedFeesSweepable)})
              </button>
              <button
                type="button"
                onClick={handleSeedDelaware100k}
                className="px-3 py-1.5 rounded-full bg-white hover:bg-[#EFECE6] border border-[#D6D3CB] text-[11px] font-semibold text-[#0F5132]"
              >
                Seed $100,000 Delaware Reserve
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={allocRawUsd}
                onChange={(e) => setAllocRawUsd(formatInput(e.target.value))}
                placeholder="100,000"
                className="flex-1 rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs font-sans tabular-nums font-semibold text-[#18181B]"
              />
              <button
                type="button"
                onClick={handleCustomAllocate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium shrink-0"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                Allocate USDC
              </button>
            </div>
          </div>

          {/* STEP 2: Mint USYC via 24/7 ATM Smart Contract */}
          <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0]/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#18181B]">
                Step 2 · Mint Circle USYC via 24/7 ATM Contract
              </span>
              <span className="font-mono text-[10px] text-[#57534E]">
                ApexUSYCTeller.depositToUSYC
              </span>
            </div>

            <p className="text-[11px] text-[#44403C]">
              Converts Liquid Corporate USDC into interest-bearing Circle USYC shares at current
              NAV (${usycNav.toFixed(4)}).
            </p>

            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={mintRawUsd}
                onChange={(e) => setMintRawUsd(formatInput(e.target.value))}
                className="w-36 rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs font-sans tabular-nums font-semibold text-[#18181B]"
              />
              <button
                type="button"
                disabled={liquidCorpUsdc <= 0}
                onClick={handleMintUsyc}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-40 text-white text-xs font-medium transition-colors"
              >
                <Coins className="h-3.5 w-3.5" />
                Invest USDC → Mint Circle USYC (4.65% APY)
              </button>
            </div>
          </div>

          {/* STEP 3: Fast-Forward Yield Accrual */}
          <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0]/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#18181B]">
                Step 3 · Fast-Forward U.S. T-Bill Yield Accrual
              </span>
              <span className="font-sans tabular-nums text-[11px] font-semibold text-[#0F5132]">
                Yield = {formatUsd(usycUnrealizedYieldUsd)}
              </span>
            </div>
            <p className="text-[11px] text-[#44403C]">
              Simulates Circle USYC daily NAV appreciation at 4.65% APY (Yield = Redeemed −
              Principal Basis {formatUsd(usycBasis)}).
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={usycSharesHeld <= 0}
                onClick={() => handleAccrueUsyc(30)}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-white hover:bg-[#EFECE6] disabled:opacity-40 border border-[#D6D3CB] text-xs font-semibold text-[#18181B]"
              >
                <FastForward className="h-3.5 w-3.5 text-[#0F5132]" />
                +30 Days T-Bill Accrual
              </button>
              <button
                type="button"
                disabled={usycSharesHeld <= 0}
                onClick={() => handleAccrueUsyc(90)}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-white hover:bg-[#EFECE6] disabled:opacity-40 border border-[#D6D3CB] text-xs font-semibold text-[#18181B]"
              >
                <FastForward className="h-3.5 w-3.5 text-[#0F5132]" />
                +90 Days T-Bill Accrual
              </button>
            </div>
          </div>

          {/* STEP 4: Instant 24/7 Redemption to USDC */}
          <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#18181B]">
                Step 4 · Instant 24/7 ATM Redemption to USDC
              </span>
              <span className="font-mono text-[10px] text-[#0F5132]">
                DR 1030 / CR 4080 ($0.00 Var)
              </span>
            </div>
            <p className="text-[11px] text-[#44403C]">
              Burns {usycSharesHeld.toFixed(2)} USYC shares → returns{' '}
              <strong className="font-sans tabular-nums text-[#18181B]">
                {formatUsd(usycMarkValueUsd)}
              </strong>{' '}
              liquid USDC and posts realized yield ({formatUsd(usycUnrealizedYieldUsd)}) to Acct
              4080.
            </p>
            <button
              type="button"
              disabled={usycSharesHeld <= 0}
              onClick={handleRedeemUsyc}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-40 text-white text-xs font-medium transition-colors"
            >
              <ArrowUpFromLine className="h-3.5 w-3.5" />
              Redeem USYC → Liquid USDC (24/7 ATM)
            </button>
          </div>
        </div>

        {/* Recent USYC ATM Execution Log */}
        {usycTxLog.length > 0 && (
          <div className="rounded-xl border border-[#E7E5DF] bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-[#FAF9F6] border-b border-[#E7E5DF] flex items-center justify-between text-[11px] font-semibold text-[#57534E]">
              <span>USYC 24/7 ATM Execution Log ({usycTxLog.length})</span>
              <span>Synced to Trial Balance (Acct 4080) &amp; Reg 22 WORM</span>
            </div>
            <div className="divide-y divide-[#EFECE6] max-h-44 overflow-y-auto">
              {usycTxLog.slice(0, 6).map((tx) => (
                <div
                  key={tx.id}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-mono text-[11px] font-semibold text-[#18181B]">
                      {tx.contractMethod}
                    </p>
                    <p className="text-[11px] text-[#44403C]">{tx.note}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-sans tabular-nums font-bold text-[#18181B]">
                      {formatUsd(tx.amountUsd)}
                    </p>
                    <p className="font-mono text-[10px] text-[#57534E]">
                      {tx.txHash.slice(0, 12)}...{tx.txHash.slice(-6)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* BUCKET B: MORPHO LENDING VAULT TEST ON ARC (PHASE 2/3 PREVIEW ONLY) */}
      {/* =================================================================== */}
      <section className="zawira-card p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFECE6] pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 text-[10.5px] font-bold text-[#B45309]">
                PHASE 2/3 SIMULATION · ARC NATIVE MORPHO VAULT
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0F5132]">
                <Lock className="h-3 w-3" />
                Live Phase 1 Acct 4090 Locked at $0.00
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold text-[#18181B]">
              Bucket B · Client Escrow Float Yield &amp; Morpho Lending Vault Workbench
            </h2>
            <p className="text-xs text-[#44403C] max-w-2xl">
              <strong>Phase 2/3 Pro-Forma Preview — Excluded from Phase 1 Default Alive.</strong>{' '}
              Tests ERC-4626 Morpho Vault lending (~5.05% APY), &lt;60s atomic milestone recall,
              and Chainlink DON USDC de-peg emergency evacuation.
            </p>
          </div>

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
                  LOCKED IN PHASE 1 — Kenya VASP Regulations 2026 (Legal Notice No. 134)
                  No-Encumbrance &amp; CMA Perimeter Enforced.
                </p>
                <p className="text-xs text-[#44403C] max-w-2xl">
                  Toggle ON strictly for Phase 2/3 Opt-In Technical Preview. All client escrow
                  principal in <code>ApexEscrow.sol</code> remains 100% unencumbered during Phase 1.
                </p>
              </div>
            </div>
            <span className="font-sans tabular-nums text-lg font-bold text-[#0F5132]">
              Acct 4090: $0.00
            </span>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Chainlink DON De-Peg Circuit Breaker Tripped Banner */}
            {treasuryYield.bucketBCircuitBreakerTripped && (
              <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#BE123C]">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-sm">
                      CHAINLINK DON CIRCUIT BREAKER TRIPPED — USDC = $
                      {treasuryYield.bucketBDepegPriceUsd.toFixed(3)} (&gt;0.5% Deviation)
                    </p>
                    <p className="text-[#9F1239]">
                      New Morpho / USYC deployments halted immediately. Timelock-Exempt Emergency
                      Guardian executed one-way evacuation back to 100% liquid reserves (
                      {formatUsd(treasuryYield.bucketBTvlUsd)}).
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

            {/* Governance Cap + TVL Stage Ladder (Morpho Vaults leading Stage 1!) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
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
                      Maximum instant settlement liquidity for fast FOB payouts.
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
                      48-hour Multi-Sig Timelock + &lt;60s atomic Morpho recall.
                    </p>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#18181B]">
                      Opt-In Escrow Float TVL &amp; Phased Protocol Ladder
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

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  {[
                    {
                      stage: 1,
                      title: 'Stage 1 ($50k–$500k)',
                      mix: 'Morpho Vaults on Arc (~5.0% APY) + Aave V3 (40%) · 60% Liquid USDC',
                    },
                    {
                      stage: 2,
                      title: 'Stage 2 ($500k–$5M)',
                      mix: '50% Circle USYC & Ondo OUSG · 10% Morpho / Aave · 40% Liquid USDC',
                    },
                    {
                      stage: 3,
                      title: 'Stage 3 ($5M+)',
                      mix: '50% BlackRock BUIDL & USYC · 30% Ondo & Morpho · 20% Liquid USDC',
                    },
                  ].map((s) => (
                    <div
                      key={s.stage}
                      className={`rounded-lg border p-2.5 ${
                        ladder.stage === s.stage
                          ? 'bg-[#ECFDF5] border-[#0F5132] text-[#18181B]'
                          : 'bg-white border-[#E7E5DF] text-[#57534E] opacity-75'
                      }`}
                    >
                      <p className="font-semibold">{s.title}</p>
                      <p className="text-[10px] mt-0.5 leading-snug">{s.mix}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* LIVE MORPHO VAULT LENDING & ATOMIC RECALL WORKBENCH */}
            <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#0F5132]">
                    Arc Native ERC-4626 Lending Workbench
                  </p>
                  <h3 className="font-display text-base font-semibold text-[#18181B]">
                    Morpho Vault Lending &amp; Atomic Recall Workbench (5.05% APY)
                  </h3>
                </div>
                <span className="rounded-full bg-white border border-[#E5E1D8] px-3 py-1 text-[11px] font-sans tabular-nums font-semibold text-[#18181B]">
                  Borrower Utilization: {morphoDeposited > 0 ? `${treasuryYield.morphoUtilizationPct ?? 82}%` : '0% (Idle)'}
                </span>
              </div>

              {/* Live Morpho Vault Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-sans tabular-nums">
                <div className="rounded-xl bg-white border border-[#E7E5DF] p-3.5 space-y-1">
                  <p className="text-[10.5px] text-[#57534E]">Lent in Morpho Vault ({capPct}% Cap)</p>
                  <p className="text-lg font-bold text-[#18181B]">{formatUsd(morphoDeposited)}</p>
                  <p className="text-[10.5px] text-[#57534E]">
                    {morphoShares.toLocaleString('en-US', { maximumFractionDigits: 2 })} ERC-4626
                    shares
                  </p>
                </div>

                <div className="rounded-xl bg-white border border-[#E7E5DF] p-3.5 space-y-1">
                  <p className="text-[10.5px] text-[#57534E]">
                    Liquid Settlement Buffer ({bufferPct}% Floor)
                  </p>
                  <p className="text-lg font-bold text-[#18181B]">
                    {formatUsd(morphoLiquidBufferUsd)}
                  </p>
                  <p className="text-[10.5px] text-[#0F5132] font-medium">
                    100% instant FOB release headroom
                  </p>
                </div>

                <div className="rounded-xl bg-white border border-[#E7E5DF] p-3.5 space-y-1">
                  <p className="text-[10.5px] text-[#57534E]">Vault Share Price (5.05% APY)</p>
                  <p className="text-lg font-bold text-[#18181B]">
                    ${morphoSharePrice.toFixed(4)}
                  </p>
                  <p className="text-[10.5px] text-[#57534E]">
                    +{treasuryYield.morphoAccruedDays ?? 0}d simulated lending
                  </p>
                </div>

                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-1">
                  <p className="text-[10.5px] font-semibold text-[#0F5132]">
                    Segregated Yield (Redeemed − Principal)
                  </p>
                  <p className="text-lg font-bold text-[#18181B]">
                    {formatUsd(morphoAccruedYield)}
                  </p>
                  <p className="text-[10.5px] text-[#0F5132]">
                    30d Est: {formatUsd(projected30dMorphoYield)} · Acct 4090 = $0.00
                  </p>
                </div>
              </div>

              {/* Morpho Deposit + Lending Interest Controls */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={treasuryYield.bucketBCircuitBreakerTripped}
                  onClick={handleDeployMorpho}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-40 text-white text-xs font-medium transition-colors"
                >
                  <Landmark className="h-3.5 w-3.5" />
                  Deploy Eligible Float to Morpho Vault ({capPct}% Cap)
                </button>

                <button
                  type="button"
                  disabled={morphoDeposited <= 0 || treasuryYield.bucketBCircuitBreakerTripped}
                  onClick={handleAccrueMorpho}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white hover:bg-[#EFECE6] disabled:opacity-40 border border-[#D6D3CB] text-[#18181B] text-xs font-semibold transition-colors"
                >
                  <TrendingUp className="h-3.5 w-3.5 text-[#0F5132]" />
                  Simulate Lending Interest (+30d @ 5.05% APY)
                </button>
              </div>

              {/* Pipeline Visual */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-[11px]">
                {[
                  {
                    step: '1. Escrow Vault',
                    text: `ApexEscrow.sol (${formatUsd(treasuryYield.bucketBTvlUsd)})`,
                  },
                  {
                    step: '2. Treasury Router',
                    text: `ApexTreasury.sol (${capPct}% Cap / ${bufferPct}% Buffer)`,
                  },
                  {
                    step: '3. Morpho ERC-4626',
                    text: `Lent: ${formatUsd(morphoDeposited)} · Util: ${morphoDeposited > 0 ? '82%' : '0%'}`,
                  },
                  {
                    step: '4. Yield Accounting',
                    text: `Yield = max(0, ${formatUsd(morphoCurrentValue)} − ${formatUsd(morphoDeposited)})`,
                  },
                ].map((n, idx) => (
                  <div
                    key={n.step}
                    className="rounded-xl bg-white border border-[#E7E5DF] px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-[#0F5132]">{n.step}</p>
                      <p className="font-sans tabular-nums font-medium text-[#18181B] mt-0.5">
                        {n.text}
                      </p>
                    </div>
                    {idx < 3 && <ArrowRight className="h-3 w-3 text-[#57534E] hidden md:inline shrink-0" />}
                  </div>
                ))}
              </div>

              {/* Two Interactive Recall & Safety Stress Tests */}
              <div className="rounded-xl bg-white border border-[#E7E5DF] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[#0F5132]" />
                    Interactive Morpho Recall &amp; Circuit Breaker Stress Tests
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
                      ? 'Redeeming 100% from Morpho → ApexEscrow.sol...'
                      : 'Trigger Milestone Settlement (<60s Atomic Morpho Recall)'}
                  </button>

                  <button
                    type="button"
                    onClick={handleDepegBreaker}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3] text-xs font-semibold transition-colors"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Simulate Chainlink USDC De-Peg ($0.994 &gt; 0.5% Deviation)
                  </button>
                </div>
              </div>

              {/* Morpho Vault Execution Log */}
              {morphoTxLog.length > 0 && (
                <div className="rounded-xl border border-[#E7E5DF] bg-white overflow-hidden">
                  <div className="px-4 py-2 bg-[#FAF9F6] border-b border-[#E7E5DF] text-[11px] font-semibold text-[#57534E]">
                    Morpho ERC-4626 Simulation Log ({morphoTxLog.length})
                  </div>
                  <div className="divide-y divide-[#EFECE6] max-h-40 overflow-y-auto">
                    {morphoTxLog.slice(0, 6).map((tx) => (
                      <div
                        key={tx.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-mono text-[11px] font-semibold text-[#18181B]">
                            {tx.vaultMethod}
                          </p>
                          <p className="text-[11px] text-[#44403C]">{tx.note}</p>
                        </div>
                        <span className="font-mono text-[10px] text-[#57534E] shrink-0">
                          {tx.txHash.slice(0, 12)}...{tx.txHash.slice(-6)}
                        </span>
                      </div>
                    ))}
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