import type {
  ActorRole,
  LogisticsPartnerProfile,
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
    corridorFocus: 'Guangzhou / Yiwu Origin Consolidation → Kenya',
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
    corridorFocus: 'Mombasa iCMS / KenTrade NESWS → Nairobi ICD',
    mode2RevShareBps: 25,
    mode1TailBps: 5,
    settlementRail: 'T+1 PesaLink / RTGS',
    licenseRef: 'KRA-CA-2026-882910',
    contactDesk: 'customs@kilindiniclearing.example',
  },
];

export const DEFAULT_PARTNER_ID = 'ZWR-LOG-771204';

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
  const usd = Math.round(((params.principalUsd * bps) / 10_000) * 100) / 100;
  return { bps, usd };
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
    companyName: 'Savannah Solar & Hardware Ltd',
    kraPin: 'P051842910K',
    cr12Ref: 'CR12-PVT-2021-88412',
    directorContact: 'Wanjiku Kamau · +254 722 418 902',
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
    directorContact: 'David Kiprop · +254 714 880 315',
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
    directorContact: 'Hassan Mwangi · +254 733 605 221',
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