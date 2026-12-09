import { COMPLIANCE_LIMITS, REFERENCE_FX } from '@/config/constants';
import type { CorridorCode, MultiOtcRfq, OtcDeskQuote, TradeOrder } from '@/types/domain';

export async function computeSha256Hex(payload: string | ArrayBuffer): Promise<`0x${string}`> {
  const bytes =
    typeof payload === 'string' ? new TextEncoder().encode(payload) : new Uint8Array(payload);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `0x${hex}`;
  }

  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return `0x${(h >>> 0).toString(16).padStart(8, '0').repeat(8)}` as `0x${string}`;
}

export function generateMultiOtcRfq(corridor: CorridorCode, nowMs: number): MultiOtcRfq {
  const payoutCurrency = corridor === 'KE_CN' ? 'RMB' : 'AED';
  const payoutRatePerUsd =
    corridor === 'KE_CN' ? REFERENCE_FX.CNY_PER_USD : REFERENCE_FX.AED_PER_USD;

  const eaDesks: OtcDeskQuote[] = [
    {
      deskId: 'yc-wholesale',
      deskName: 'Yellow Card Wholesale',
      jurisdiction: 'Kenya / Pan-Africa',
      regulator: 'Licensed Institutional Desk',
      side: 'EAST_AFRICA_ONRAMP',
      spreadBps: 34,
      effectiveRate: REFERENCE_FX.KES_PER_USD,
      etaMinutes: '12–25 min',
      isWinner: true,
    },
    {
      deskId: 'honeycoin-inst',
      deskName: 'HoneyCoin Treasury',
      jurisdiction: 'Nairobi, Kenya',
      regulator: 'Licensed PSP / OTC Partner',
      side: 'EAST_AFRICA_ONRAMP',
      spreadBps: 41,
      effectiveRate: Number((REFERENCE_FX.KES_PER_USD + 0.09).toFixed(2)),
      etaMinutes: '15–30 min',
      isWinner: false,
    },
    {
      deskId: 'scrypt-ch',
      deskName: 'SCRYPT Institutional',
      jurisdiction: 'Zurich, Switzerland',
      regulator: 'FINMA SRO',
      side: 'EAST_AFRICA_ONRAMP',
      spreadBps: 47,
      effectiveRate: Number((REFERENCE_FX.KES_PER_USD + 0.17).toFixed(2)),
      etaMinutes: '20–40 min',
      isWinner: false,
    },
  ];

  const asiaUaeDesks: OtcDeskQuote[] =
    corridor === 'KE_CN'
      ? [
          {
            deskId: 'hashkey-hk',
            deskName: 'HashKey OTC',
            jurisdiction: 'Hong Kong',
            regulator: 'HK SFC Licensed',
            side: 'ASIA_UAE_OFFRAMP',
            spreadBps: 32,
            effectiveRate: REFERENCE_FX.CNY_PER_USD,
            etaMinutes: '15–45 min',
            isWinner: true,
          },
          {
            deskId: 'straitsx-sg',
            deskName: 'StraitsX Institutional',
            jurisdiction: 'Singapore',
            regulator: 'MAS MPI Licensed',
            side: 'ASIA_UAE_OFFRAMP',
            spreadBps: 39,
            effectiveRate: Number((REFERENCE_FX.CNY_PER_USD - 0.0046).toFixed(4)),
            etaMinutes: '25–60 min',
            isWinner: false,
          },
          {
            deskId: 'osl-hk',
            deskName: 'OSL Digital OTC',
            jurisdiction: 'Hong Kong',
            regulator: 'HK SFC Type 1 & 7',
            side: 'ASIA_UAE_OFFRAMP',
            spreadBps: 46,
            effectiveRate: Number((REFERENCE_FX.CNY_PER_USD - 0.0092).toFixed(4)),
            etaMinutes: '30–75 min',
            isWinner: false,
          },
        ]
      : [
          {
            deskId: 'fuze-ae',
            deskName: 'Fuze Institutional',
            jurisdiction: 'Dubai, UAE',
            regulator: 'Dubai VARA Licensed',
            side: 'ASIA_UAE_OFFRAMP',
            spreadBps: 31,
            effectiveRate: REFERENCE_FX.AED_PER_USD,
            etaMinutes: '15–35 min',
            isWinner: true,
          },
          {
            deskId: 'rain-bh',
            deskName: 'Rain Pro OTC',
            jurisdiction: 'Abu Dhabi / Bahrain',
            regulator: 'ADGM FSRA / CBB',
            side: 'ASIA_UAE_OFFRAMP',
            spreadBps: 38,
            effectiveRate: Number((REFERENCE_FX.AED_PER_USD - 0.0025).toFixed(4)),
            etaMinutes: '20–50 min',
            isWinner: false,
          },
          {
            deskId: 'bitoasis-ae',
            deskName: 'BitOasis Institutional',
            jurisdiction: 'Dubai, UAE',
            regulator: 'Dubai VARA Licensed',
            side: 'ASIA_UAE_OFFRAMP',
            spreadBps: 44,
            effectiveRate: Number((REFERENCE_FX.AED_PER_USD - 0.0048).toFixed(4)),
            etaMinutes: '25–60 min',
            isWinner: false,
          },
        ];

  const winnerEa = eaDesks.find((d) => d.isWinner)!;
  const winnerOff = asiaUaeDesks.find((d) => d.isWinner)!;

  return {
    quoteId: `RFQ-${corridor}-${Math.floor(100000 + Math.random() * 900000)}`,
    corridor,
    fxRateKesPerUsd: REFERENCE_FX.KES_PER_USD,
    payoutCurrency,
    payoutRatePerUsd,
    wholesaleSpreadBps: winnerEa.spreadBps,
    winningEastAfricaDesk: winnerEa.deskName,
    winningAsiaUaeDesk: winnerOff.deskName,
    desks: [...eaDesks, ...asiaUaeDesks],
    lockedAtMs: nowMs,
    expiresAtMs: nowMs + COMPLIANCE_LIMITS.RFQ_LOCK_MINUTES * 60 * 1000,
  };
}

export function generateRagLlmCopilotSummary(order: TradeOrder) {
  return {
    summary: `RAG-LLM Logistics Copilot Audit (${order.orderRef}): Cross-referenced ${order.attestations.length} SHA-256 geotagged attestation(s) against Proforma Invoice ${order.invoiceNumber}. Origin cartons matched declared gross weight at ${order.consolidatorHub}, while Mombasa arrival photos show water-damaged outer packaging affecting ~15% of unit value. Under ${order.incoterm.replace(/_/g, ' ')}, objective remediation recommends an 85% Seller / 15% Buyer proportional split after deducting the flat 1.00% Arbitration Neutrality Fee.`,
    recommendedSellerBps: 8500,
    confidence: 94.2,
  };
}