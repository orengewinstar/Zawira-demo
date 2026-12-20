import { COMPLIANCE_LIMITS, DEMO_ACTOR_ADDRESSES, REFERENCE_FX } from '@/config/constants';
import { getExplorerTxUrl } from '@/config/contracts';
import {
  createEscrowFundingJournal,
  createEscrowReleaseJournal,
  createMode1DirectSettlementJournal,
} from '@/engine/ledger';
import { calculateTradePricing } from '@/engine/unitEconomics';
import { generateMultiOtcRfq } from '@/services/mockOffchainService';
import {
  TradeState,
  type AcquisitionChannel,
  type CorporateKybProfile,
  type CorridorCode,
  type Incoterm,
  type NotificationItem,
  type OriginationChannel,
  type TradeMode,
  type TradeOrder,
} from '@/types/domain';
import type { JournalEntry } from '@/types/ledger';

export const DEFAULT_KYB_PROFILE: CorporateKybProfile = {
  companyName: 'Savannah Hardware & Solar Distributors Ltd',
  registrationNumber: 'PVT-2019-048219 (CR12 Verified)',
  kraPin: 'P051842990K',
  uboVerified: true,
  uboNames: ['Wanjiku Mwangi (60% UBO)', 'David Ochieng (40% UBO)'],
  kybTier: 2,
  smileIdReference: 'SMILE-KE-KYB-884129-PASS',
  verifiedAt: '2026-11-18T09:14:00.000Z',
  trustBank: 'NCBA Bank Kenya',
  trustAccountName: 'Savannah Hardware & Solar Distributors Ltd \u2014 Zawira Trust Sub-Account',
  trustAccountNumber: '0100-ZWR-884120',
  rtgsSwiftCode: 'CBAFKENX',
  pesalinkAlias: 'ZWR-SAVANNAH-01',
  walletAddress: DEMO_ACTOR_ADDRESSES.BUYER_DEPLOYER,
};

function makeBaseOrder(p: {
  id: string;
  orderRef: string;
  onchainTradeId?: number;
  invoiceNumber: string;
  cargoDescription: string;
  mode: TradeMode;
  incoterm: Incoterm;
  channel: AcquisitionChannel;
  corridor: CorridorCode;
  state: TradeState;
  createdAtMs: number;
  supplierCompany: string;
  supplierCity: string;
  supplierBankRef: string;
  consolidatorName?: string;
  consolidatorHub?: string;
  originationChannel?: OriginationChannel;
  originatingPartnerId?: string;
  originatingPartnerName?: string;
  partnerTagId?: string;
  partnerCommissionBps?: number;
  partnerCommissionUsd?: number;
  hsCode?: string;
  cartonCount?: number;
  idfUcrRef?: string;
}): TradeOrder {
  const pricing = calculateTradePricing({
    principalUsd: 50_000,
    mode: p.mode,
    channel: p.channel,
    corridor: p.corridor,
  });
  const rfq = generateMultiOtcRfq(p.corridor, p.createdAtMs);
  const isFunded = p.state !== TradeState.CREATED && p.state !== TradeState.CANCELLED;
  return {
    id: p.id,
    orderRef: p.orderRef,
    onchainTradeId: p.onchainTradeId,
    invoiceNumber: p.invoiceNumber,
    cargoDescription: p.cargoDescription,
    mode: p.mode,
    incoterm: p.incoterm,
    channel: p.channel,
    originationChannel: p.originationChannel ?? 'DIRECT',
    originatingPartnerId: p.originatingPartnerId,
    originatingPartnerName: p.originatingPartnerName,
    partnerTagId: p.partnerTagId,
    partnerCommissionBps: p.partnerCommissionBps ?? pricing.consolidatorRevShareBps,
    partnerCommissionUsd: p.partnerCommissionUsd ?? pricing.consolidatorRevShareUsd,
    hsCode: p.hsCode,
    cartonCount: p.cartonCount,
    idfUcrRef: p.idfUcrRef,
    buyerKraPin: DEFAULT_KYB_PROFILE.kraPin,
    corridor: p.corridor,
    payoutCurrency: pricing.payoutCurrency,
    state: p.state,
    createdAtMs: p.createdAtMs,
    fundedAtMs: isFunded ? p.createdAtMs + 3_600_000 : undefined,
    inspectionWindowHours: 48,
    customsExtensionsUsed: 0,
    timersFrozen: false,
    buyerCompany: DEFAULT_KYB_PROFILE.companyName,
    buyerAddress: DEMO_ACTOR_ADDRESSES.BUYER_DEPLOYER,
    supplierCompany: p.supplierCompany,
    supplierCity: p.supplierCity,
    supplierBankRef: p.supplierBankRef,
    supplierAddress:
      p.corridor === 'KE_CN'
        ? DEMO_ACTOR_ADDRESSES.SUPPLIER_CHINA
        : DEMO_ACTOR_ADDRESSES.SUPPLIER_UAE,
    consolidatorName:
      p.consolidatorName ??
      (p.mode === 'MODE_2_ESCROW'
        ? 'Baiyun Consolidation Hub Ltd'
        : 'Not Required (Mode 1 Direct)'),
    consolidatorHub:
      p.consolidatorHub ??
      (p.mode === 'MODE_2_ESCROW'
        ? 'Guangzhou Baiyun Cargo Terminal, China'
        : 'Direct Settlement'),
    consolidatorAddress: DEMO_ACTOR_ADDRESSES.CONSOLIDATOR_GZ,
    clearingAgentName: 'Kilindini Maritime Clearing Ltd',
    clearingAgentAddress: DEMO_ACTOR_ADDRESSES.CLEARING_AGENT_MBA,
    arbitratorAddress: DEMO_ACTOR_ADDRESSES.ARBITRATOR_KEY3,
    principalUsd: pricing.principalUsd,
    fundedPrincipalUsd: isFunded ? pricing.principalUsd : 0,
    fxFeeUsd: pricing.fxFeeUsd,
    escrowFeeUsd: pricing.escrowFeeUsd,
    blendedFeeUsd: pricing.blendedFeeUsd,
    kraExciseUsd: pricing.kraExciseUsd,
    kraVatUsd: pricing.kraVatUsd,
    totalTaxUsd: pricing.totalTaxUsd,
    consolidatorRevShareBps: pricing.consolidatorRevShareBps,
    consolidatorRevShareUsd: pricing.consolidatorRevShareUsd,
    fxRateKesPerUsd: REFERENCE_FX.KES_PER_USD,
    payoutRatePerUsd: pricing.payoutRatePerUsd,
    totalBuyerKesExclTax: pricing.totalBuyerKesExclTax,
    totalBuyerKesInclTax: pricing.totalBuyerKesInclTax,
    supplierPayoutFiat: pricing.supplierPayoutFiat,
    rfq,
    makerChecker: {
      required: true,
      makerName: 'Grace Njeri (Senior Accountant)',
      makerSubmittedAt: new Date(p.createdAtMs).toISOString(),
      checkerName: isFunded ? 'Wanjiku Mwangi (CFO)' : undefined,
      passkeySigned: isFunded,
      passkeyAssertionId: isFunded ? `WEBAUTHN-PK-${p.orderRef.slice(-4)}` : undefined,
      whatsappConfirmed: isFunded,
      whatsappHmacRef: isFunded ? `META-HMAC-SHA256-${p.orderRef.slice(-4)}` : undefined,
      approvedAt: isFunded ? new Date(p.createdAtMs + 900_000).toISOString() : undefined,
    },
    fundingRail: 'RTGS',
    bankReference: isFunded ? `NCBA-RTGS-2026-${p.orderRef.slice(-4)}` : undefined,
    compliance: {
      kybTierPassed: true,
      trmFundingStatus: isFunded ? 'CLEAR' : 'PENDING',
      trmFundingRiskScore: isFunded ? 3 : undefined,
      ivms101Required: true,
      ivms101Hash: isFunded
        ? ('0x7c8f11223344556677889900aabbccddeeff0011223344556677889900aabbcc' as `0x${string}`)
        : undefined,
      notabeneTransferId: isFunded ? `NB-IVMS101-${p.orderRef.slice(-4)}` : undefined,
      trmPreReleaseStatus: p.state === TradeState.SETTLED_RELEASED ? 'CLEAR' : 'PENDING',
    },
    attestations: [],
    onchainTxs: [],
    history: [
      {
        id: `h-init-${p.id}`,
        from: null,
        to: TradeState.CREATED,
        actorRole: 'ACCOUNTANT',
        actorName: 'Grace Njeri',
        timestamp: new Date(p.createdAtMs).toISOString(),
        summary: `Created ${p.mode === 'MODE_2_ESCROW' ? 'Mode 2 Escrow' : 'Mode 1 Direct'} order (${p.orderRef}) with 15-min Multi-OTC RFQ lock.`,
      },
    ],
  };
}

export function createInitialSeedData(nowMs: number): {
  orders: TradeOrder[];
  journals: JournalEntry[];
  notifications: NotificationItem[];
} {
  const day = 86_400_000;
  const hr = 3_600_000;

  // 1. Settled Mode 2 FOB Guangzhou (Partner-Attributed: Baiyun Consolidation Hub Ltd -> 0.25%)
  const o1 = makeBaseOrder({
    id: 'ord-0841',
    orderRef: 'ZWR-2026-0841',
    onchainTradeId: 1,
    invoiceNumber: 'PI-GZ-2026-1190',
    cargoDescription: '40ft Container \u2014 Industrial Hybrid Inverters & Lithium Packs (240 Units)',
    mode: 'MODE_2_ESCROW',
    incoterm: 'FOB_LOADING_PORT',
    channel: 'EMBEDDED_CONSOLIDATOR',
    originationChannel: 'PARTNER_REFERRAL',
    originatingPartnerId: 'ZWR-LOG-771204',
    originatingPartnerName: 'Baiyun Consolidation Hub Ltd',
    partnerTagId: 'TAG-7712-01',
    partnerCommissionBps: 25,
    partnerCommissionUsd: 125,
    hsCode: '8504.40.00 (Hybrid Solar Inverters & Lithium Packs)',
    cartonCount: 240,
    idfUcrRef: 'IDF-KE-2026-0841 / UCR-MBA-0841',
    corridor: 'KE_CN',
    state: TradeState.SETTLED_RELEASED,
    createdAtMs: nowMs - 4 * day,
    supplierCompany: 'Shenzhen SunPeak Power Technology Co., Ltd',
    supplierCity: 'Shenzhen, Guangdong, China',
    supplierBankRef: 'Bank of China Shenzhen \u2022\u2022\u2022\u2022 7741 (Onshore RMB)',
    consolidatorName: 'Baiyun Consolidation Hub Ltd',
    consolidatorHub: 'Guangzhou Baiyun Cargo Terminal, China',
  });
  o1.lockExpirationMs = nowMs + 26 * day;
  o1.supplierPayoutSettledAt = new Date(nowMs - 2 * day).toISOString();
  o1.attestations.push({
    id: 'att-0841-1',
    type: 'ORIGIN_WAREHOUSE_RECEIPT',
    submittedByRole: 'CONSOLIDATOR',
    submittedByName: 'Chen Wei (Baiyun Consolidation Hub Ltd)',
    locationLabel: 'Baiyun Bonded Warehouse Bay 14, Guangzhou',
    geoCoordinates: '23.1579\u00b0 N, 113.2732\u00b0 E',
    fileName: 'WR-GZ-0841-geotagged-inspection.jpg',
    mimeType: 'image/jpeg',
    sha256Hash: '0x9a4b22334455667788990011aabbccddeeff11223344556677889900aabbccdd',
    checklistConfirmed: true,
    notes: '240 serialized cartons inspected, container sealed #GZ-88921.',
    submittedAt: new Date(nowMs - 2 * day).toISOString(),
  });
  const tx1a = '0x05db711356f46115b266405ae014cf3b7133a073e5491832252a329abfbbb21e';
  const tx1b = '0x93419b2da48e7348fcc9a23ee76235949f4a94f5238271ae751988ab8954974f';
  o1.onchainTxs.push(
    {
      id: 'tx-1a',
      action: 'ApexEscrow.fundOrder (#1 \u2014 $50,000 Locked)',
      txHash: tx1a,
      mode: 'LIVE_ARC_TESTNET',
      timestamp: new Date(nowMs - 4 * day + hr).toISOString(),
      explorerUrl: getExplorerTxUrl(tx1a),
      gasToken: 'USDC (Native Arc Gas)',
    },
    {
      id: 'tx-1b',
      action: 'ApexEscrow.submitOriginAttestation -> FOB Release',
      txHash: tx1b,
      mode: 'LIVE_ARC_TESTNET',
      timestamp: new Date(nowMs - 2 * day).toISOString(),
      explorerUrl: getExplorerTxUrl(tx1b),
      gasToken: 'USDC (Native Arc Gas)',
    }
  );
  o1.history.push(
    {
      id: 'h-1b',
      from: TradeState.CREATED,
      to: TradeState.FUNDED_IN_TRANSIT,
      actorRole: 'CFO',
      actorName: 'Wanjiku Mwangi',
      timestamp: new Date(nowMs - 4 * day + hr).toISOString(),
      summary: 'RTGS trust funded; $50,000 locked in Protected Trade Escrow ($0 Client Yield).',
      txHash: tx1a,
    },
    {
      id: 'h-1c',
      from: TradeState.FUNDED_IN_TRANSIT,
      to: TradeState.SETTLED_RELEASED,
      actorRole: 'CONSOLIDATOR',
      actorName: 'Chen Wei',
      timestamp: new Date(nowMs - 2 * day).toISOString(),
      summary: 'SHA-256 Warehouse Receipt attested; \u00a5333,230 RMB settled via HashKey.',
      txHash: tx1b,
    }
  );

  // 2. Settled Mode 1 Direct Repeat UAE (Partner-Attributed Lifetime Tail: 0.05% = $25.00)
  const o2 = makeBaseOrder({
    id: 'ord-0842',
    orderRef: 'ZWR-2026-0842',
    onchainTradeId: 2,
    invoiceNumber: 'INV-DXB-2026-4402',
    cargoDescription: 'Order #4 Repeat Restock \u2014 Commercial Switchgear & Copper Busbars',
    mode: 'MODE_1_DIRECT',
    incoterm: 'FOB_LOADING_PORT',
    channel: 'DIRECT',
    originationChannel: 'PARTNER_REFERRAL',
    originatingPartnerId: 'ZWR-LOG-771204',
    originatingPartnerName: 'Baiyun Consolidation Hub Ltd',
    partnerTagId: 'TAG-7712-01',
    partnerCommissionBps: 5,
    partnerCommissionUsd: 25,
    hsCode: '8537.10.00 (Commercial Switchgear & Copper Busbars)',
    cartonCount: 86,
    idfUcrRef: 'IDF-KE-2026-0842 / UCR-MBA-0842',
    corridor: 'KE_AE',
    state: TradeState.SETTLED_RELEASED,
    createdAtMs: nowMs - 2 * day,
    supplierCompany: 'Al Noor Industrial Trading LLC',
    supplierCity: 'Jebel Ali Free Zone, Dubai, UAE',
    supplierBankRef: 'Emirates NBD \u2022\u2022\u2022\u2022 3902 (Onshore AED)',
  });
  const tx2 = '0xa3c7c3a9d9a1f36026ba479778ffe2d0d15a9fbf3fe5cdb5c1d82689e9a903f1';
  o2.supplierPayoutSettledAt = new Date(nowMs - 2 * day + 22 * 60_000).toISOString();
  o2.onchainTxs.push({
    id: 'tx-2a',
    action: 'ApexEscrow.settleDirect ($50,000 Mode 1 Atomic)',
    txHash: tx2,
    mode: 'LIVE_ARC_TESTNET',
    timestamp: o2.supplierPayoutSettledAt,
    explorerUrl: getExplorerTxUrl(tx2),
    gasToken: 'USDC (Native Arc Gas)',
  });
  o2.history.push({
    id: 'h-2b',
    from: TradeState.CREATED,
    to: TradeState.SETTLED_RELEASED,
    actorRole: 'CFO',
    actorName: 'Wanjiku Mwangi',
    timestamp: o2.supplierPayoutSettledAt,
    summary:
      'Atomic Mode 1 settlement completed; AED 183,625 landed onshore via Fuze in 22 min. Partner 0.05% lifetime tail ($25.00) accrued.',
    txHash: tx2,
  });

  // 3. Active Mode 2 DAP Mombasa in FUNDED_IN_TRANSIT (Partner-Attributed: Baiyun -> 0.25% Locked)
  const o3 = makeBaseOrder({
    id: 'ord-0843',
    orderRef: 'ZWR-2026-0843',
    onchainTradeId: 3,
    invoiceNumber: 'PI-SZ-2026-8820',
    cargoDescription: 'Monocrystalline 580W Solar Panels \u2014 420 Units (DAP Mombasa Port)',
    mode: 'MODE_2_ESCROW',
    incoterm: 'DAP_BUYER_WAREHOUSE',
    channel: 'EMBEDDED_CONSOLIDATOR',
    originationChannel: 'PARTNER_REFERRAL',
    originatingPartnerId: 'ZWR-LOG-771204',
    originatingPartnerName: 'Baiyun Consolidation Hub Ltd',
    partnerTagId: 'TAG-7712-02',
    partnerCommissionBps: 25,
    partnerCommissionUsd: 125,
    hsCode: '8541.43.00 (Monocrystalline 580W Photovoltaic Modules)',
    cartonCount: 420,
    idfUcrRef: 'IDF-KE-2026-0843 / UCR-MBA-0843',
    corridor: 'KE_CN',
    state: TradeState.FUNDED_IN_TRANSIT,
    createdAtMs: nowMs - day,
    supplierCompany: 'Shenzhen Jingke Photovoltaic Co., Ltd',
    supplierCity: 'Shenzhen, China',
    supplierBankRef: 'ICBC Shenzhen \u2022\u2022\u2022\u2022 9912 (Onshore RMB)',
    consolidatorName: 'Baiyun Consolidation Hub Ltd',
    consolidatorHub: 'Guangzhou Baiyun Cargo Terminal, China',
  });
  o3.lockExpirationMs = nowMs + (COMPLIANCE_LIMITS.DEFAULT_ESCROW_LOCK_DAYS - 1) * day;
  const tx3 = '0x06bdf7ea2f15a5e1b3353d5d1cf1a190948101717719aa9fe97e9aae794499ca';
  o3.onchainTxs.push({
    id: 'tx-3a',
    action: 'ApexEscrow.fundOrder (#3 \u2014 $50,000 Locked)',
    txHash: tx3,
    mode: 'LIVE_ARC_TESTNET',
    timestamp: new Date(nowMs - day + hr).toISOString(),
    explorerUrl: getExplorerTxUrl(tx3),
    gasToken: 'USDC (Native Arc Gas)',
  });
  o3.history.push({
    id: 'h-3b',
    from: TradeState.CREATED,
    to: TradeState.FUNDED_IN_TRANSIT,
    actorRole: 'CFO',
    actorName: 'Wanjiku Mwangi',
    timestamp: new Date(nowMs - day + hr).toISOString(),
    summary: 'Funded via NCBA RTGS; $50,000 locked awaiting origin/port verification.',
    txHash: tx3,
  });

  // 4. CREATED awaiting CFO Maker-Checker approval
  const o4 = makeBaseOrder({
    id: 'ord-0844',
    orderRef: 'ZWR-2026-0844',
    invoiceNumber: 'PI-YW-2026-3091',
    cargoDescription: 'Industrial LED Floodlights & Smart Meters (Yiwu Market Batch)',
    mode: 'MODE_2_ESCROW',
    incoterm: 'FOB_LOADING_PORT',
    channel: 'DIRECT',
    corridor: 'KE_CN',
    state: TradeState.CREATED,
    createdAtMs: nowMs - 2 * 60_000,
    supplierCompany: 'Yiwu Shengda Electrical Equipment Co., Ltd',
    supplierCity: 'Yiwu, Zhejiang, China',
    supplierBankRef: 'China Merchants Bank \u2022\u2022\u2022\u2022 6120 (Onshore RMB)',
    consolidatorName: 'Baiyun Consolidation Hub Ltd',
    consolidatorHub: 'Guangzhou Baiyun Cargo Terminal, China',
    hsCode: '9405.42.00 (Commercial LED Industrial Floodlights)',
    cartonCount: 165,
    idfUcrRef: 'IDF-KE-2026-0844 / UCR-MBA-0844',
  });

  // 5. Active DAP Mombasa in 48h INSPECTION_WINDOW (Sub-Case 2B Split: Originated by Baiyun 0.10%, Verified by Kilindini 0.15%)
  const o5 = makeBaseOrder({
    id: 'ord-0845',
    orderRef: 'ZWR-2026-0845',
    onchainTradeId: 5,
    invoiceNumber: 'PI-GZ-2026-7740',
    cargoDescription: 'Commercial Cold-Room Compressors & Copper Coils (DAP Mombasa)',
    mode: 'MODE_2_ESCROW',
    incoterm: 'DAP_BUYER_WAREHOUSE',
    channel: 'EMBEDDED_CONSOLIDATOR',
    originationChannel: 'PARTNER_REFERRAL',
    originatingPartnerId: 'ZWR-LOG-771204',
    originatingPartnerName: 'Baiyun Consolidation Hub Ltd',
    partnerTagId: 'TAG-7712-01',
    partnerCommissionBps: 25,
    partnerCommissionUsd: 125,
    hsCode: '8418.69.00 (Commercial Cold-Room Compressors & Copper Coils)',
    cartonCount: 118,
    idfUcrRef: 'IDF-KE-2026-0845 / UCR-MBA-0845',
    corridor: 'KE_CN',
    state: TradeState.INSPECTION_WINDOW,
    createdAtMs: nowMs - 5 * day,
    supplierCompany: 'Guangzhou Kaili Refrigeration Machinery Ltd',
    supplierCity: 'Guangzhou, China',
    supplierBankRef: 'Bank of Communications \u2022\u2022\u2022\u2022 5019 (Onshore RMB)',
  });
  o5.verifyingPartnerId = 'ZWR-LOG-882910';
  o5.verifyingPartnerName = 'Kilindini Maritime Clearing Ltd';
  o5.partnerCommissionPayouts = [
    {
      partnerId: 'ZWR-LOG-882910',
      partnerName: 'Kilindini Maritime Clearing Ltd',
      role: 'ACTIVE_VERIFIER',
      bps: 15,
      usd: 75,
      label: 'Active Verifier Split \u00b7 0.15%',
    },
    {
      partnerId: 'ZWR-LOG-771204',
      partnerName: 'Baiyun Consolidation Hub Ltd',
      role: 'ORIGINATION_CREDIT',
      bps: 10,
      usd: 50,
      label: 'Origination Credit Split \u00b7 0.10%',
    },
  ];
  o5.commissionSplitNote =
    'Capped 0.25% Gatekeeper Pot Split: 0.15% ($75.00) Active Verifier Kilindini + 0.10% ($50.00) Origination Credit Baiyun.';
  o5.lockExpirationMs = nowMs + 25 * day;
  o5.inspectionDeadlineMs = nowMs + 42 * hr;
  o5.attestations.push({
    id: 'att-0845-1',
    type: 'PORT_ARRIVAL_PROOF',
    submittedByRole: 'CLEARING_AGENT',
    submittedByName: 'Hassan Juma (Kilindini Maritime Clearing Ltd)',
    locationLabel: 'Port of Mombasa \u2014 Berth 19 ICD Gate',
    geoCoordinates: '4.0435\u00b0 S, 39.6682\u00b0 E',
    fileName: 'MBA-Berth19-arrival-container-seal.jpg',
    mimeType: 'image/jpeg',
    sha256Hash: '0x4f7a11223344556677889900aabbccddeeff0011223344556677889900778899',
    checklistConfirmed: true,
    notes: 'Cleared Mombasa customs; delivered to buyer warehouse for 48h inspection.',
    submittedAt: new Date(nowMs - 6 * hr).toISOString(),
  });
  o5.history.push(
    {
      id: 'h-5b',
      from: TradeState.CREATED,
      to: TradeState.FUNDED_IN_TRANSIT,
      actorRole: 'CFO',
      actorName: 'Wanjiku Mwangi',
      timestamp: new Date(nowMs - 5 * day + hr).toISOString(),
      summary: 'Funded via NCBA RTGS; $50,000 locked in Protected Trade Escrow.',
    },
    {
      id: 'h-5c',
      from: TradeState.FUNDED_IN_TRANSIT,
      to: TradeState.INSPECTION_WINDOW,
      actorRole: 'CLEARING_AGENT',
      actorName: 'Hassan Juma',
      timestamp: new Date(nowMs - 6 * hr).toISOString(),
      summary: 'Mombasa arrival attested; 48h Buyer Inspection Window active.',
    }
  );

  const journals: JournalEntry[] = [
    createEscrowFundingJournal(o1, tx1a, new Date(nowMs - 4 * day + hr).toISOString()),
    createEscrowReleaseJournal(o1, tx1b, new Date(nowMs - 2 * day).toISOString()),
    createMode1DirectSettlementJournal(o2, tx2, o2.supplierPayoutSettledAt),
    createEscrowFundingJournal(o3, tx3, new Date(nowMs - day + hr).toISOString()),
    createEscrowFundingJournal(o5, undefined, new Date(nowMs - 5 * day + hr).toISOString()),
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif-1',
      title: 'Maker-Checker Approval Required',
      message: 'ZWR-2026-0844 ($50,000 FOB Yiwu) awaits CFO Passkey + WhatsApp HMAC-SHA256.',
      severity: 'warning',
      timestamp: new Date(nowMs - 2 * 60_000).toISOString(),
      orderRef: 'ZWR-2026-0844',
    },
    {
      id: 'notif-2',
      title: '48h Inspection Window Active',
      message: 'ZWR-2026-0845 arrived at Mombasa ICD. Confirm receipt or raise dispute before expiry.',
      severity: 'info',
      timestamp: new Date(nowMs - 6 * hr).toISOString(),
      orderRef: 'ZWR-2026-0845',
    },
    {
      id: 'notif-3',
      title: 'Mode 1 Direct Repeat Settled',
      message: 'ZWR-2026-0842 settled AED 183,625.00 to Al Noor Industrial LLC in 22 min (0.05% partner tail accrued).',
      severity: 'success',
      timestamp: new Date(nowMs - 2 * day).toISOString(),
      orderRef: 'ZWR-2026-0842',
    },
  ];

  return { orders: [o4, o5, o3, o2, o1], journals, notifications };
}