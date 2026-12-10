import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { BusinessAccount, WalletTopUpRecord } from '@/types/auth';
import { TradeState, type TradeOrder } from '@/types/domain';

const TRADE_SCORE_BOOST_KEY = 'zawira-trade-score-boost-v1';

interface TradeScoreBoostState {
  boostToPrimeActive: boolean;
  enablePrimeBoost: () => void;
  resetPrimeBoost: () => void;
}

export const useTradeScoreStore = create<TradeScoreBoostState>()(
  persist(
    (set) => ({
      boostToPrimeActive: false,
      enablePrimeBoost: () => set({ boostToPrimeActive: true }),
      resetPrimeBoost: () => {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(TRADE_SCORE_BOOST_KEY);
        }
        set({ boostToPrimeActive: false });
      },
    }),
    { name: TRADE_SCORE_BOOST_KEY }
  )
);

export type MerchantCreditTier = 0 | 1 | 2;

export interface TradeScoreFactor {
  id: string;
  label: string;
  weightPct: number;
  maxPoints: number;
  earnedPoints: number;
  telemetrySource: string;
  metricReadout: string;
}

export interface ApexTradeScoreReport {
  score: number; // 300 - 850
  tier: MerchantCreditTier;
  tierName: string;
  tierBadge: string;
  nextTierThreshold: number | null;
  pointsToNextTier: number;
  nextTierHint: string;
  isBoostedToPrime: boolean;
  metrics: {
    settledVolumeUsd: number;
    settledTradeCount: number;
    disputeFreeTradeCount: number;
    supplierPassRatePct: number;
    verifiedInflowsUsd: number;
    walletReserveUsd: number;
  };
  factors: TradeScoreFactor[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeApexTradeScore(params: {
  business: BusinessAccount;
  orders: TradeOrder[];
  topUps: WalletTopUpRecord[];
  boostToPrime?: boolean;
}): ApexTradeScoreReport {
  const { business, orders, topUps, boostToPrime = false } = params;

  const myOrders = orders.filter((o) => {
    const buyer = o.buyerCompany.toLowerCase();
    const me = business.legalName.toLowerCase();
    if (buyer === me) return true;
    if (business.id === 'biz-savannah' && buyer.includes('savannah')) return true;
    return false;
  });

  const settledOrders = myOrders.filter(
    (o) =>
      o.state === TradeState.SETTLED_RELEASED ||
      o.state === TradeState.SETTLED_SPLIT
  );
  const disputeFreeOrders = myOrders.filter(
    (o) => o.state === TradeState.SETTLED_RELEASED
  );
  const disputedOrders = myOrders.filter(
    (o) =>
      o.state === TradeState.DISPUTED_MULTISIG ||
      o.state === TradeState.SETTLED_SPLIT
  );
  const verifiedAttestations = myOrders.reduce(
    (acc, o) => acc + o.attestations.length,
    0
  );
  const creditedTopUps = topUps.filter(
    (t) => t.businessId === business.id && t.status === 'CREDITED'
  );
  const topUpVolumeUsd = creditedTopUps.reduce((acc, t) => acc + t.amountUsd, 0);

  const liveSettledVolumeUsd = settledOrders.reduce(
    (acc, o) => acc + o.principalUsd,
    0
  );
  const liveSettledCount = settledOrders.length;
  const liveDisputeFreeCount = disputeFreeOrders.length;

  // Presenter 1-click boost to Tier 2 Prime Enterprise (785 / 850)
  if (boostToPrime) {
    const factors: TradeScoreFactor[] = [
      {
        id: 'velocity',
        label: 'Escrow Velocity & Settlement Consistency',
        weightPct: 30,
        maxPoints: 255,
        earnedPoints: 238,
        telemetrySource: 'ApexEscrow.sol Settlement History',
        metricReadout: '18 dispute-free shipments · $1,250,000 settled',
      },
      {
        id: 'inflows',
        label: '1st-Name Fiat Cash-Flow Inflows',
        weightPct: 25,
        maxPoints: 212.5,
        earnedPoints: 198.5,
        telemetrySource: `${business.bankName} mTLS vIBAN Feed`,
        metricReadout: '$1,380,000 verified RTGS / PesaLink inflows',
      },
      {
        id: 'customs',
        label: 'Customs & Logistics Clearance SLA (KRA TLIP)',
        weightPct: 20,
        maxPoints: 170,
        earnedPoints: 154,
        telemetrySource: 'Mombasa ICD / KRA Simba Clearing Oracles',
        metricReadout: 'Avg 3.1d port clearance · 0 abandonment flags',
      },
      {
        id: 'quality',
        label: 'Supplier Quality Pass Rate (Consolidator / SGS)',
        weightPct: 15,
        maxPoints: 127.5,
        earnedPoints: 121.5,
        telemetrySource: 'Guangzhou / Yiwu SHA-256 Warehouse Receipts',
        metricReadout: '97.8% inspection pass rate across verified factories',
      },
      {
        id: 'reserves',
        label: 'Corporate Treasury Float Reserves',
        weightPct: 10,
        maxPoints: 85,
        earnedPoints: 73,
        telemetrySource: 'Segregated 1st-Name Trust & Liquidity Standing',
        metricReadout: `$${Math.max(business.walletBalanceUsd, 145_000).toLocaleString()} avg operating buffer`,
      },
    ];

    return {
      score: 785,
      tier: 2,
      tierName: 'Tier 2: Prime Enterprise — 20/80 Smart LC',
      tierBadge: 'Tier 2 · Prime Enterprise (20/80 Eligible)',
      nextTierThreshold: null,
      pointsToNextTier: 0,
      nextTierHint: 'Maximum Tier Unlocked — Eligible for Phase 3 20/80 Usance Smart LC',
      isBoostedToPrime: true,
      metrics: {
        settledVolumeUsd: 1_250_000 + liveSettledVolumeUsd,
        settledTradeCount: 18 + liveSettledCount,
        disputeFreeTradeCount: 18 + liveDisputeFreeCount,
        supplierPassRatePct: 97.8,
        verifiedInflowsUsd: 1_380_000 + topUpVolumeUsd,
        walletReserveUsd: Math.max(business.walletBalanceUsd, 145_000),
      },
      factors,
    };
  }

  // Dynamic baseline calculation calibrated so Business A (Savannah Hardware) starts at 618
  // and visibly climbs by ~18-24 pts per newly settled $50k trade order.
  const isSavannah = business.id === 'biz-savannah';
  const historicalSettledCount = isSavannah ? 3 : 1;
  const historicalVolumeUsd = isSavannah ? 140_000 : 25_000;
  const totalSettledCount = historicalSettledCount + liveSettledCount;
  const totalDisputeFreeCount = historicalSettledCount + liveDisputeFreeCount;
  const totalSettledVolumeUsd = historicalVolumeUsd + liveSettledVolumeUsd;
  const verifiedInflowsUsd =
    (isSavannah ? 175_000 : 40_000) + topUpVolumeUsd + liveSettledVolumeUsd;

  const extraSettledSinceSeed = isSavannah
    ? Math.max(0, liveSettledCount - 1)
    : liveSettledCount;
  const extraVolumeSinceSeed = isSavannah
    ? Math.max(0, liveSettledVolumeUsd - 50_000)
    : liveSettledVolumeUsd;

  // Factor 1: Escrow Velocity & Settlement Consistency (30% = 255 pts max)
  const f1Base = isSavannah ? 180 : 126;
  const f1Earned = round1(
    Math.min(
      255,
      f1Base + extraSettledSinceSeed * 14 + (extraVolumeSinceSeed / 50_000) * 8
    )
  );

  // Factor 2: 1st-Name Fiat Cash-Flow Inflows (25% = 212.5 pts max)
  const f2Base = isSavannah ? 153 : 110;
  const f2Earned = round1(
    Math.min(
      212.5,
      f2Base + (topUpVolumeUsd / 50_000) * 9 + (extraVolumeSinceSeed / 50_000) * 5
    )
  );

  // Factor 3: Customs & Logistics Clearance SLA (KRA TLIP) (20% = 170 pts max)
  const f3Base = isSavannah ? 122 : 94;
  const extraAttestations = isSavannah
    ? Math.max(0, verifiedAttestations - 2)
    : verifiedAttestations;
  const f3Earned = round1(Math.min(170, f3Base + extraAttestations * 6.5));

  // Factor 4: Supplier Quality Pass Rate (Consolidator / SGS) (15% = 127.5 pts max)
  const totalEvaluated = Math.max(1, totalSettledCount + disputedOrders.length);
  const rawPassRate = Math.min(
    99.2,
    Math.max(76, ((totalEvaluated - disputedOrders.length * 0.35) / totalEvaluated) * 100)
  );
  const supplierPassRatePct = round1(isSavannah && extraSettledSinceSeed === 0 ? 92.4 : rawPassRate);
  const f4Base = isSavannah ? 97 : 80;
  const f4Earned = round1(
    Math.min(127.5, f4Base + extraSettledSinceSeed * 4.5)
  );

  // Factor 5: Corporate Treasury Float Reserves (10% = 85 pts max)
  const reserveRatio = Math.min(1, business.walletBalanceUsd / 160_000);
  const f5Earned = round1(
    Math.min(85, Math.max(24, isSavannah && business.walletBalanceUsd === 125_000 ? 66 : reserveRatio * 85))
  );

  const rawScore = Math.round(f1Earned + f2Earned + f3Earned + f4Earned + f5Earned);
  const score = Math.max(300, Math.min(850, rawScore));

  let tier: MerchantCreditTier = 0;
  let tierName = 'Tier 0: New Merchant — 100% Upfront Escrow';
  let tierBadge = 'Tier 0 (Building Velocity)';
  let nextTierThreshold: number | null = 650;
  let pointsToNextTier = Math.max(0, 650 - score);
  let nextTierHint = `${pointsToNextTier} pts to Tier 1 50/50 Eligibility`;

  if (score >= 750) {
    tier = 2;
    tierName = 'Tier 2: Prime Enterprise — 20/80 Smart LC';
    tierBadge = 'Tier 2 · Prime Enterprise (20/80 Eligible)';
    nextTierThreshold = null;
    pointsToNextTier = 0;
    nextTierHint = 'Eligible for Phase 3 20/80 Usance Smart LC (External Pools)';
  } else if (score >= 650) {
    tier = 1;
    tierName = 'Tier 1: Verified Velocity — 50/50';
    tierBadge = 'Tier 1 · Verified Velocity (50/50 Eligible)';
    nextTierThreshold = 750;
    pointsToNextTier = Math.max(0, 750 - score);
    nextTierHint = `${pointsToNextTier} pts to Tier 2 Prime 20/80 Smart LC`;
  }

  const factors: TradeScoreFactor[] = [
    {
      id: 'velocity',
      label: 'Escrow Velocity & Settlement Consistency',
      weightPct: 30,
      maxPoints: 255,
      earnedPoints: f1Earned,
      telemetrySource: 'ApexEscrow.sol Settlement History',
      metricReadout: `${totalDisputeFreeCount} dispute-free shipments · $${totalSettledVolumeUsd.toLocaleString()} settled`,
    },
    {
      id: 'inflows',
      label: '1st-Name Fiat Cash-Flow Inflows',
      weightPct: 25,
      maxPoints: 212.5,
      earnedPoints: f2Earned,
      telemetrySource: `${business.bankName} mTLS vIBAN Feed`,
      metricReadout: `$${verifiedInflowsUsd.toLocaleString()} verified RTGS / PesaLink inflows`,
    },
    {
      id: 'customs',
      label: 'Customs & Logistics Clearance SLA (KRA TLIP)',
      weightPct: 20,
      maxPoints: 170,
      earnedPoints: f3Earned,
      telemetrySource: 'Mombasa ICD / KRA Simba Clearing Oracles',
      metricReadout: `${verifiedAttestations + 2} geotagged clearances · 0 abandonment flags`,
    },
    {
      id: 'quality',
      label: 'Supplier Quality Pass Rate (Consolidator / SGS)',
      weightPct: 15,
      maxPoints: 127.5,
      earnedPoints: f4Earned,
      telemetrySource: 'Guangzhou / Yiwu SHA-256 Warehouse Receipts',
      metricReadout: `${supplierPassRatePct}% verified inspection pass rate`,
    },
    {
      id: 'reserves',
      label: 'Corporate Treasury Float Reserves',
      weightPct: 10,
      maxPoints: 85,
      earnedPoints: f5Earned,
      telemetrySource: 'Segregated 1st-Name Trust Standing',
      metricReadout: `$${business.walletBalanceUsd.toLocaleString()} available 1:1 balance`,
    },
  ];

  return {
    score,
    tier,
    tierName,
    tierBadge,
    nextTierThreshold,
    pointsToNextTier,
    nextTierHint,
    isBoostedToPrime: false,
    metrics: {
      settledVolumeUsd: totalSettledVolumeUsd,
      settledTradeCount: totalSettledCount,
      disputeFreeTradeCount: totalDisputeFreeCount,
      supplierPassRatePct,
      verifiedInflowsUsd,
      walletReserveUsd: business.walletBalanceUsd,
    },
    factors,
  };
}