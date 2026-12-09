import { FEE_RULES, KRA_TAX_RULES, REFERENCE_FX } from '@/config/constants';
import type { AcquisitionChannel, CorridorCode, PayoutCurrency, TradeMode } from '@/types/domain';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface TaxBreakdown {
  baseFeeUsd: number;
  exciseDutyUsd: number;
  vatBaseUsd: number;
  vatUsd: number;
  totalTaxUsd: number;
  totalFeeInclTaxUsd: number;
}

/**
 * Standard KRA eTIMS tax stacking:
 * 1) 10% Excise Duty on service fee (Excise Duty Act, First Schedule — eff. Jul 1, 2025)
 * 2) 16% VAT on (service fee + excise duty) (Finance Act 2026 — eff. Jul 1, 2026)
 */
export function calculateKraTaxes(baseFeeUsd: number): TaxBreakdown {
  const cleanBase = round2(Math.max(0, baseFeeUsd));
  const exciseDutyUsd = round2(cleanBase * KRA_TAX_RULES.EXCISE_DUTY_RATE);
  const vatBaseUsd = round2(cleanBase + exciseDutyUsd);
  const vatUsd = round2(vatBaseUsd * KRA_TAX_RULES.VAT_RATE);
  const totalTaxUsd = round2(exciseDutyUsd + vatUsd);
  return {
    baseFeeUsd: cleanBase,
    exciseDutyUsd,
    vatBaseUsd,
    vatUsd,
    totalTaxUsd,
    totalFeeInclTaxUsd: round2(cleanBase + totalTaxUsd),
  };
}

export interface TradePricingBreakdown {
  principalUsd: number;
  mode: TradeMode;
  channel: AcquisitionChannel;
  corridor: CorridorCode;
  payoutCurrency: PayoutCurrency;
  fxRateKesPerUsd: number;
  payoutRatePerUsd: number;

  // Revenue fees (excl. statutory KRA taxes)
  fxFeeBps: number;
  escrowFeeBps: number;
  blendedFeeBps: number;
  fxFeeUsd: number;
  escrowFeeUsd: number;
  blendedFeeUsd: number;

  // KRA statutory taxes (pass-through liability)
  kraExciseUsd: number;
  kraVatUsd: number;
  totalTaxUsd: number;

  // Buyer & Supplier totals
  totalBuyerUsdExclTax: number;
  totalBuyerUsdInclTax: number;
  totalBuyerKesExclTax: number;
  totalBuyerKesInclTax: number;
  supplierPayoutFiat: number;

  // Atomic Unit Economics ($0 Client Float Yield)
  keRailCostUsd: number;
  otcPayoutCostUsd: number;
  complianceApiCostUsd: number;
  consolidatorRevShareBps: number;
  consolidatorRevShareUsd: number;
  totalDirectCostsUsd: number;
  netZawiraContributionUsd: number;
  netContributionMarginPct: number;
  clientFloatYieldUsd: 0;

  // Savings vs legacy Kenyan commercial bank SWIFT wire
  legacyBankCostUsd: number;
  savingsVsBankUsd: number;
  savingsVsBankKes: number;
}

export function calculateTradePricing(params: {
  principalUsd: number;
  mode: TradeMode;
  channel: AcquisitionChannel;
  corridor: CorridorCode;
  consolidatorRevShareBps?: number;
  fxRateKesPerUsd?: number;
  payoutRatePerUsd?: number;
}): TradePricingBreakdown {
  const principalUsd = round2(Math.max(0, params.principalUsd));
  const fxRateKesPerUsd = params.fxRateKesPerUsd ?? REFERENCE_FX.KES_PER_USD;
  const payoutCurrency: PayoutCurrency = params.corridor === 'KE_CN' ? 'RMB' : 'AED';
  const payoutRatePerUsd =
    params.payoutRatePerUsd ??
    (params.corridor === 'KE_CN' ? REFERENCE_FX.CNY_PER_USD : REFERENCE_FX.AED_PER_USD);

  const isMode2 = params.mode === 'MODE_2_ESCROW';
  const fxFeeBps = isMode2 ? FEE_RULES.MODE_2_FX_SPREAD_BPS : FEE_RULES.MODE_1_FX_MIDPOINT_BPS;
  const escrowFeeBps = isMode2 ? FEE_RULES.MODE_2_ESCROW_WORKFLOW_BPS : FEE_RULES.MODE_1_ESCROW_BPS;
  const blendedFeeBps = fxFeeBps + escrowFeeBps;

  const fxFeeUsd = round2((principalUsd * fxFeeBps) / 10_000);
  const escrowFeeUsd = round2((principalUsd * escrowFeeBps) / 10_000);
  const blendedFeeUsd = round2(fxFeeUsd + escrowFeeUsd);

  const taxes = calculateKraTaxes(blendedFeeUsd);

  const totalBuyerUsdExclTax = round2(principalUsd + blendedFeeUsd);
  const totalBuyerUsdInclTax = round2(principalUsd + taxes.totalFeeInclTaxUsd);
  const totalBuyerKesExclTax = round2(totalBuyerUsdExclTax * fxRateKesPerUsd);
  const totalBuyerKesInclTax = round2(totalBuyerUsdInclTax * fxRateKesPerUsd);
  const supplierPayoutFiat = round2(principalUsd * payoutRatePerUsd);

  const keRailCostUsd = FEE_RULES.KE_BANK_TRUST_RAIL_USD;
  const otcPayoutCostUsd = FEE_RULES.ASIA_UAE_OTC_PAYOUT_USD;
  const complianceApiCostUsd = FEE_RULES.COMPLIANCE_APIS_USD;

  const consolidatorRevShareBps =
    isMode2 && params.channel === 'EMBEDDED_CONSOLIDATOR'
      ? (params.consolidatorRevShareBps ?? FEE_RULES.CONSOLIDATOR_REV_SHARE_DEFAULT_BPS)
      : 0;
  const consolidatorRevShareUsd = round2((principalUsd * consolidatorRevShareBps) / 10_000);

  const totalDirectCostsUsd = round2(
    keRailCostUsd + otcPayoutCostUsd + complianceApiCostUsd + consolidatorRevShareUsd
  );
  const netZawiraContributionUsd = round2(blendedFeeUsd - totalDirectCostsUsd);
  const netContributionMarginPct =
    blendedFeeUsd > 0 ? round2((netZawiraContributionUsd / blendedFeeUsd) * 100) : 0;

  const legacyBankCostUsd = round2(
    principalUsd * (FEE_RULES.LEGACY_BANK_SPREAD_PCT / 100) + FEE_RULES.LEGACY_SWIFT_WIRE_USD
  );
  const savingsVsBankUsd = round2(Math.max(0, legacyBankCostUsd - blendedFeeUsd));
  const savingsVsBankKes = round2(savingsVsBankUsd * fxRateKesPerUsd);

  return {
    principalUsd,
    mode: params.mode,
    channel: params.channel,
    corridor: params.corridor,
    payoutCurrency,
    fxRateKesPerUsd,
    payoutRatePerUsd,
    fxFeeBps,
    escrowFeeBps,
    blendedFeeBps,
    fxFeeUsd,
    escrowFeeUsd,
    blendedFeeUsd,
    kraExciseUsd: taxes.exciseDutyUsd,
    kraVatUsd: taxes.vatUsd,
    totalTaxUsd: taxes.totalTaxUsd,
    totalBuyerUsdExclTax,
    totalBuyerUsdInclTax,
    totalBuyerKesExclTax,
    totalBuyerKesInclTax,
    supplierPayoutFiat,
    keRailCostUsd,
    otcPayoutCostUsd,
    complianceApiCostUsd,
    consolidatorRevShareBps,
    consolidatorRevShareUsd,
    totalDirectCostsUsd,
    netZawiraContributionUsd,
    netContributionMarginPct,
    clientFloatYieldUsd: FEE_RULES.CLIENT_FLOAT_YIELD_USD,
    legacyBankCostUsd,
    savingsVsBankUsd,
    savingsVsBankKes,
  };
}

/**
 * Locked Decision #1:
 * Deduct flat 1.00% Arbitration Neutrality Fee from gross principal FIRST,
 * then apply proportional split (e.g. 85/15 on $49,500 -> $42,075 Seller / $7,425 Buyer / $500 Zawira).
 */
export function calculateDisputeSplit(grossPrincipalUsd: number, sellerBps: number) {
  const clampedBps = Math.max(0, Math.min(10_000, Math.round(sellerBps)));
  const arbitrationFeeUsd = round2(
    (grossPrincipalUsd * FEE_RULES.ARBITRATION_NEUTRALITY_BPS) / 10_000
  );
  const netDistributableUsd = round2(grossPrincipalUsd - arbitrationFeeUsd);
  const sellerPayoutUsd = round2((netDistributableUsd * clampedBps) / 10_000);
  const buyerRefundUsd = round2(netDistributableUsd - sellerPayoutUsd);
  const arbTaxes = calculateKraTaxes(arbitrationFeeUsd);
  return {
    grossPrincipalUsd: round2(grossPrincipalUsd),
    arbitrationFeeUsd,
    netDistributableUsd,
    sellerBps: clampedBps,
    buyerBps: 10_000 - clampedBps,
    sellerPayoutUsd,
    buyerRefundUsd,
    arbExciseUsd: arbTaxes.exciseDutyUsd,
    arbVatUsd: arbTaxes.vatUsd,
  };
}

/**
 * Locked Decision #2 (Option B Timeout Refund):
 * 100% Principal + unexecuted 0.75% FX Spread Share return to Importer;
 * 0.50% Escrow Workflow Fee retained by Zawira (covers KE rail + compliance + escrow admin).
 */
export function calculateTimeoutRefundOptionB(params: {
  principalUsd: number;
  fxFeeUsd: number;
  escrowFeeUsd: number;
}) {
  const fxTaxRefund = calculateKraTaxes(params.fxFeeUsd);
  const escrowTaxRetained = calculateKraTaxes(params.escrowFeeUsd);
  return {
    buyerPrincipalRefundUsd: round2(params.principalUsd),
    buyerFxFeeRefundUsd: round2(params.fxFeeUsd),
    buyerTaxCreditUsd: fxTaxRefund.totalTaxUsd,
    buyerTotalRefundExclTaxUsd: round2(params.principalUsd + params.fxFeeUsd),
    buyerTotalRefundInclTaxUsd: round2(
      params.principalUsd + params.fxFeeUsd + fxTaxRefund.totalTaxUsd
    ),
    zawiraRetainedEscrowFeeUsd: round2(params.escrowFeeUsd),
    zawiraRetainedExciseUsd: escrowTaxRetained.exciseDutyUsd,
    zawiraRetainedVatUsd: escrowTaxRetained.vatUsd,
    retainedDirectCostsUsd: round2(
      FEE_RULES.KE_BANK_TRUST_RAIL_USD + FEE_RULES.COMPLIANCE_APIS_USD
    ),
    zawiraNetRetentionUsd: round2(
      params.escrowFeeUsd - (FEE_RULES.KE_BANK_TRUST_RAIL_USD + FEE_RULES.COMPLIANCE_APIS_USD)
    ),
  };
}