import type {
  ActorRole,
  LogisticsPartnerProfile,
  PartnerCommissionPayout,
  PartnerKybReferral,
  TradeMode,
} from '@/types/domain';

export const TIER_B_PARTNERS: LogisticsPartnerProfile[] = [
  {
    partnerId: 'ZWR-LOG-771204',
    legalName: 'Baiyun Consolidation Hub Ltd',
    shortName: 'Baiyun Consolidation Hub',
    roleType: 'CONSOLIDATOR',
    hubLocation: 'Guangzhou Baiyun Cargo Terminal, China',
    corridorFocus: 'Guangzhou / Yiwu Origin Consolidation \u2192 Kenya',
    mode2RevShareBps: 25,
    mode1TailBps: 5,
    settlementRail: 'T+1 PesaLink / RTGS',
    licenseRef: 'GZ-WH-2026-771204',
    contactDesk: 'ops@baiyunhub.example',
  },
  {
    partnerId: 'ZWR-LOG-882910',
    legalName: 'Kilindini Maritime Clearing Ltd',
    shortName: 'Kilindini Maritime Clearing',
    roleType: 'CLEARING_AGENT',
    hubLocation: 'Port of Mombasa (Kilindini Berth 14), Kenya',
    corridorFocus: 'Mombasa iCMS / KenTrade NESWS \u2192 Nairobi ICD',
    mode2RevShareBps: 25,
    mode1TailBps: 5,
    settlementRail: 'T+1 PesaLink / RTGS',
    licenseRef: 'KRA-CA-2026-882910',
    contactDesk: 'customs@kilindiniclearing.example',
  },
];

export const DEFAULT_PARTNER_ID = 'ZWR-LOG-771204';

const round2 = (n: number) => Math.round(n * 100) / 100;

export function getPartnerById(partnerId?: string | null): LogisticsPartnerProfile | undefined {
  if (!partnerId) return undefined;
  return TIER_B_PARTNERS.find(
    (p) => p.partnerId.toUpperCase() === partnerId.trim().toUpperCase()
  );
}

export function getDefaultPartnerForRole(role: ActorRole): LogisticsPartnerProfile {
  if (role === 'CLEARING_AGENT') {
    return TIER_B_PARTNERS[1];
  }
  return TIER_B_PARTNERS[0];
}

export function computePartnerCommission(params: {
  principalUsd: number;
  mode: TradeMode;
  originatingPartnerId?: string;
}): { bps: number; usd: number } {
  const partner = getPartnerById(params.originatingPartnerId);
  if (!partner) return { bps: 0, usd: 0 };
  const bps =
    params.mode === 'MODE_2_ESCROW'
      ? partner.mode2RevShareBps
      : partner.mode1TailBps;
  const usd = round2((params.principalUsd * bps) / 10_000);
  return { bps, usd };
}

/**
 * Capped Single Gatekeeper Pot Split (Zawira NEVER pays double):
 * - Scenario 1: Mode 2, Same Partner (Originating == Verifying) -> 25 bps (0.25%)
 * - Scenario 2: Mode 1 Direct Repeat -> 5 bps (0.05%) to original originatingPartnerId ONLY
 * - Scenario 3: Mode 2, Cross-Partner (Originating = A, Verifying = B) ->
 *     15 bps (0.15%) Active Verifier (B) + 10 bps (0.10%) Origination Credit (A) = 25 bps total
 * - Scenario 4: Mode 2, Direct Importer verified by Partner A -> 25 bps (0.25%) Active Verifier (A)
 */
export function computePartnerCommissionSplit(params: {
  principalUsd: number;
  mode: TradeMode;
  originatingPartnerId?: string;
  verifyingPartnerId?: string;
}): {
  payouts: PartnerCommissionPayout[];
  totalBps: number;
  totalUsd: number;
  splitNote: string;
} {
  const originator = getPartnerById(params.originatingPartnerId);
  const verifier = getPartnerById(params.verifyingPartnerId);

  // Mode 1 Direct Wire: no physical verification -> ONLY original referrer earns 0.05% tail
  if (params.mode === 'MODE_1_DIRECT') {
    if (!originator) {
      return {
        payouts: [],
        totalBps: 0,
        totalUsd: 0,
        splitNote: 'Direct Mode 1 wire \u2014 no originating partner attached.',
      };
    }
    const bps = originator.mode1TailBps; // 5 bps (0.05%)
    const usd = round2((params.principalUsd * bps) / 10_000);
    return {
      payouts: [
        {
          partnerId: originator.partnerId,
          partnerName: originator.legalName,
          role: 'ORIGINATOR_TAIL',
          bps,
          usd,
          label: `Mode 1 Repeat Tail \u00b7 ${(bps / 100).toFixed(2)}%`,
        },
      ],
      totalBps: bps,
      totalUsd: usd,
      splitNote:
        verifier && verifier.partnerId !== originator.partnerId
          ? `Mode 1 repeat wire: 0.05% tail paid solely to original referrer ${originator.shortName} (no physical verification by ${verifier.shortName}).`
          : `Mode 1 repeat wire: 0.05% lifetime originator tail credited to ${originator.shortName}.`,
    };
  }

  // Mode 2 Protected Trade Escrow
  if (originator && verifier && originator.partnerId !== verifier.partnerId) {
    // Sub-Case 2B Cross-Partner: split single 0.25% Gatekeeper Pot (0.15% Verifier + 0.10% Originator)
    const verifierBps = 15;
    const originatorBps = 10;
    const verifierUsd = round2((params.principalUsd * verifierBps) / 10_000);
    const originatorUsd = round2((params.principalUsd * originatorBps) / 10_000);
    return {
      payouts: [
        {
          partnerId: verifier.partnerId,
          partnerName: verifier.legalName,
          role: 'ACTIVE_VERIFIER',
          bps: verifierBps,
          usd: verifierUsd,
          label: 'Active Verifier Split \u00b7 0.15%',
        },
        {
          partnerId: originator.partnerId,
          partnerName: originator.legalName,
          role: 'ORIGINATION_CREDIT',
          bps: originatorBps,
          usd: originatorUsd,
          label: 'Origination Credit Split \u00b7 0.10%',
        },
      ],
      totalBps: 25,
      totalUsd: round2(verifierUsd + originatorUsd),
      splitNote: `Capped 0.25% Gatekeeper Pot Split: 0.15% ($${verifierUsd.toFixed(2)}) to Active Verifier ${verifier.shortName} + 0.10% ($${originatorUsd.toFixed(2)}) to Originating Partner ${originator.shortName}.`,
    };
  }

  const singlePartner = verifier ?? originator;
  if (!singlePartner) {
    return {
      payouts: [],
      totalBps: 0,
      totalUsd: 0,
      splitNote: 'Direct Mode 2 Escrow \u2014 no partner commission.',
    };
  }

  const bps = singlePartner.mode2RevShareBps; // 25 bps (0.25%)
  const usd = round2((params.principalUsd * bps) / 10_000);
  const role =
    !originator && verifier ? 'ACTIVE_VERIFIER' : 'ORIGINATOR_AND_VERIFIER';
  const label =
    role === 'ACTIVE_VERIFIER'
      ? 'Active Verifier \u00b7 0.25%'
      : 'Mode 2 Escrow \u00b7 0.25%';

  return {
    payouts: [
      {
        partnerId: singlePartner.partnerId,
        partnerName: singlePartner.legalName,
        role,
        bps,
        usd,
        label,
      },
    ],
    totalBps: bps,
    totalUsd: usd,
    splitNote:
      role === 'ACTIVE_VERIFIER'
        ? `Direct-signup importer verified by ${singlePartner.shortName}: full 0.25% ($${usd.toFixed(2)}) verification rev-share.`
        : `Full 0.25% ($${usd.toFixed(2)}) Mode 2 Escrow rev-share to ${singlePartner.shortName}.`,
  };
}

export function buildPartnerCheckoutPath(partnerId: string): string {
  return `/checkout/partner/${encodeURIComponent(partnerId)}`;
}

export function buildPartnerCheckoutDisplayUrl(partnerId: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${buildPartnerCheckoutPath(partnerId)}`;
  }
  return `https://app.zawira.com${buildPartnerCheckoutPath(partnerId)}`;
}

export const SEED_PARTNER_KYB_REFERRALS: PartnerKybReferral[] = [
  {
    id: 'kyb-ref-01',
    partnerId: 'ZWR-LOG-771204',
    partnerName: 'Baiyun Consolidation Hub Ltd',
    importerTagId: 'TAG-7712-01',
    companyName: 'Savannah Hardware & Solar Distributors Ltd',
    kraPin: 'P051884120K',
    cr12Ref: 'CR12-PVT-2019-88412',
    directorContact: 'Grace Mwangi \u00b7 +254 722 418 902',
    submittedAtIso: '2026-12-10T06:15:00.000Z',
    elapsedMinutes: 252,
    slaTargetHours: 24,
    stages: {
      cr12Kra: 'CLEARED',
      smileIdUbo: 'CLEARED',
      trmAml: 'CLEARED',
    },
    status: 'KYB_TIER_2_CLEARED',
    clearedAtIso: '2026-12-10T10:27:00.000Z',
    clearedDurationLabel: 'Cleared in 4h 12m',
  },
  {
    id: 'kyb-ref-02',
    partnerId: 'ZWR-LOG-771204',
    partnerName: 'Baiyun Consolidation Hub Ltd',
    importerTagId: 'TAG-7712-02',
    companyName: 'Rift Valley Agro-Machinery Imports Ltd',
    kraPin: 'P052019447M',
    cr12Ref: 'CR12-PVT-2023-44910',
    directorContact: 'David Kiprop \u00b7 +254 714 880 315',
    submittedAtIso: '2026-12-19T05:30:00.000Z',
    elapsedMinutes: 198,
    slaTargetHours: 24,
    stages: {
      cr12Kra: 'CLEARED',
      smileIdUbo: 'IN_PROGRESS',
      trmAml: 'PENDING',
    },
    status: 'PENDING_REVIEW',
  },
  {
    id: 'kyb-ref-03',
    partnerId: 'ZWR-LOG-882910',
    partnerName: 'Kilindini Maritime Clearing Ltd',
    importerTagId: 'TAG-8829-01',
    companyName: 'Mombasa Coastal Building Supplies Ltd',
    kraPin: 'P051977302Q',
    cr12Ref: 'CR12-PVT-2022-71029',
    directorContact: 'Hassan Mwangi \u00b7 +254 733 605 221',
    submittedAtIso: '2026-12-19T03:05:00.000Z',
    elapsedMinutes: 342,
    slaTargetHours: 24,
    stages: {
      cr12Kra: 'CLEARED',
      smileIdUbo: 'IN_PROGRESS',
      trmAml: 'PENDING',
    },
    status: 'PENDING_REVIEW',
  },
];