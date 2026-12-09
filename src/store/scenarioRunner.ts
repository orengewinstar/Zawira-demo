import { useZawiraStore, type ActionFeedback } from '@/store/useZawiraStore';

export type DemoScenarioId =
  | 'MODE_2_FOB_HAPPY'
  | 'MODE_1_DIRECT_HAPPY'
  | 'DAP_DISPUTE_85_15'
  | 'CUSTOMS_HOLD_TIMEOUT_REFUND'
  | 'TOCTOU_SANCTIONS_QUARANTINE'
  | 'FAILED_PAYMENT_AND_GUARDS';

export interface ScenarioResult extends ActionFeedback {
  suggestedRoute?: string;
}

export async function runDemoScenario(scenario: DemoScenarioId): Promise<ScenarioResult> {
  const s = useZawiraStore.getState();

  if (scenario === 'MODE_2_FOB_HAPPY') {
    s.setActiveRole('CFO');
    const created = await s.createOrder({
      invoiceNumber: 'PI-GZ-2026-DEMO-FOB',
      cargoDescription: 'Scenario 1 — 40ft Solar Inverters (FOB Guangzhou, Embedded Consolidator)',
      mode: 'MODE_2_ESCROW',
      incoterm: 'FOB_LOADING_PORT',
      channel: 'EMBEDDED_CONSOLIDATOR',
      corridor: 'KE_CN',
      principalUsd: 50_000,
      supplierCompany: 'Shenzhen SunPeak Power Technology Co., Ltd',
      supplierCity: 'Shenzhen, China',
      supplierBankRef: 'Bank of China Shenzhen •••• 7741',
      consolidatorName: 'Guangzhou Apex Cargo Consolidators Ltd',
      consolidatorHub: 'Baiyun Warehouse Hub, Guangzhou',
      inspectionWindowHours: 48,
      fundingRail: 'RTGS',
    });
    if (!created.ok || !created.orderId) return created;
    useZawiraStore.getState().approveMakerChecker(created.orderId);
    await useZawiraStore.getState().fundOrder(created.orderId);
    useZawiraStore.getState().setActiveRole('CONSOLIDATOR');
    return {
      ok: true,
      orderId: created.orderId,
      suggestedRoute: '/consolidator',
      message:
        'Scenario 1 Ready: Mode 2 FOB Guangzhou ($50k) funded & locked! Test Raw PDF Ban & submit SHA-256 Warehouse Receipt to release ¥333,230 RMB.',
    };
  }

  if (scenario === 'MODE_1_DIRECT_HAPPY') {
    s.setActiveRole('CFO');
    const created = await s.createOrder({
      invoiceNumber: 'INV-DXB-2026-REPEAT',
      cargoDescription: 'Scenario 2 — Order #5 Repeat Supplier Switchgear (Mode 1 Direct UAE)',
      mode: 'MODE_1_DIRECT',
      incoterm: 'FOB_LOADING_PORT',
      channel: 'DIRECT',
      corridor: 'KE_AE',
      principalUsd: 50_000,
      supplierCompany: 'Al Noor Industrial Trading LLC',
      supplierCity: 'Dubai, UAE',
      supplierBankRef: 'Emirates NBD •••• 3902',
      consolidatorName: 'Not Required (Mode 1 Direct)',
      consolidatorHub: 'Direct Settlement',
      inspectionWindowHours: 48,
      fundingRail: 'RTGS',
    });
    if (!created.ok || !created.orderId) return created;
    useZawiraStore.getState().approveMakerChecker(created.orderId);
    await useZawiraStore.getState().fundOrder(created.orderId);
    return {
      ok: true,
      orderId: created.orderId,
      suggestedRoute: `/app/orders/${created.orderId}`,
      message:
        'Scenario 2 Executed: Mode 1 Direct settled AED 183,625.00 atomically ($345 net contribution, 76.7% margin, $0.00 variance)!',
    };
  }

  if (scenario === 'DAP_DISPUTE_85_15') {
    s.setActiveRole('CFO');
    const created = await s.createOrder({
      invoiceNumber: 'PI-GZ-2026-DISPUTE',
      cargoDescription: 'Scenario 3 — Commercial Compressors (DAP Mombasa — Damaged Cartons)',
      mode: 'MODE_2_ESCROW',
      incoterm: 'DAP_BUYER_WAREHOUSE',
      channel: 'DIRECT',
      corridor: 'KE_CN',
      principalUsd: 50_000,
      supplierCompany: 'Guangzhou Kaili Refrigeration Machinery Ltd',
      supplierCity: 'Guangzhou, China',
      supplierBankRef: 'Bank of Communications •••• 5019',
      consolidatorName: 'Guangzhou Apex Cargo Consolidators Ltd',
      consolidatorHub: 'Baiyun Warehouse Hub, Guangzhou',
      inspectionWindowHours: 48,
      fundingRail: 'RTGS',
    });
    if (!created.ok || !created.orderId) return created;
    useZawiraStore.getState().approveMakerChecker(created.orderId);
    await useZawiraStore.getState().fundOrder(created.orderId);
    useZawiraStore.getState().setActiveRole('CLEARING_AGENT');
    await useZawiraStore.getState().submitArrivalAttestation(created.orderId, {
      fileName: 'MBA-Berth19-arrival-seal.jpg',
      mimeType: 'image/jpeg',
      locationLabel: 'Port of Mombasa Berth 19 ICD',
      geoCoordinates: '4.0435° S, 39.6682° E',
      notes: 'Moisture damage observed on outer pallet #3 during unstuffing.',
    });
    useZawiraStore.getState().setActiveRole('CFO');
    await useZawiraStore.getState().raiseDispute(
      created.orderId,
      'Water ingress affecting ~15% of inverter cartons upon Mombasa warehouse inspection.',
      'Mombasa-warehouse-damage-photo.jpg',
      'image/jpeg'
    );
    useZawiraStore.getState().setActiveRole('ARBITRATOR');
    return {
      ok: true,
      orderId: created.orderId,
      suggestedRoute: `/app/disputes/${created.orderId}`,
      message:
        'Scenario 3 Ready in Dispute Room: Timers frozen! Co-sign 2-of-3 for 85/15 split ($500 arb fee -> $42,075 Seller / $7,425 Buyer).',
    };
  }

  if (scenario === 'CUSTOMS_HOLD_TIMEOUT_REFUND') {
    s.setActiveRole('CFO');
    const created = await s.createOrder({
      invoiceNumber: 'PI-SZ-2026-CUSTOMS',
      cargoDescription: 'Scenario 4 — Industrial Transformers (DAP Mombasa KPA Customs Hold)',
      mode: 'MODE_2_ESCROW',
      incoterm: 'DAP_BUYER_WAREHOUSE',
      channel: 'DIRECT',
      corridor: 'KE_CN',
      principalUsd: 50_000,
      supplierCompany: 'Shenzhen Jingke Photovoltaic Co., Ltd',
      supplierCity: 'Shenzhen, China',
      supplierBankRef: 'ICBC Shenzhen •••• 9912',
      consolidatorName: 'Guangzhou Apex Cargo Consolidators Ltd',
      consolidatorHub: 'Baiyun Warehouse Hub, Guangzhou',
      inspectionWindowHours: 48,
      fundingRail: 'RTGS',
    });
    if (!created.ok || !created.orderId) return created;
    useZawiraStore.getState().approveMakerChecker(created.orderId);
    await useZawiraStore.getState().fundOrder(created.orderId);
    useZawiraStore.getState().setActiveRole('CLEARING_AGENT');
    await useZawiraStore
      .getState()
      .extendCustomsHold(created.orderId, 'KPA Mombasa Verification Hold #KPA-2026-771');
    return {
      ok: true,
      orderId: created.orderId,
      suggestedRoute: `/app/orders/${created.orderId}`,
      message:
        'Scenario 4 Ready: Mombasa Clearing Agent triggered Customs Hold (+30d, 1/2). Fast-forward +30d twice to execute Option B Timeout Refund!',
    };
  }

  if (scenario === 'TOCTOU_SANCTIONS_QUARANTINE') {
    s.setActiveRole('CFO');
    const created = await s.createOrder({
      invoiceNumber: 'PI-GZ-2026-TOCTOU',
      cargoDescription: 'Scenario 5 — Mid-Transit TOCTOU Sanctions Screening Trigger',
      mode: 'MODE_2_ESCROW',
      incoterm: 'FOB_LOADING_PORT',
      channel: 'DIRECT',
      corridor: 'KE_CN',
      principalUsd: 50_000,
      supplierCompany: 'Guangzhou RedFlag Export Trading Co.',
      supplierCity: 'Guangzhou, China',
      supplierBankRef: 'Offshore Clearing Ref •••• 0099',
      consolidatorName: 'Guangzhou Apex Cargo Consolidators Ltd',
      consolidatorHub: 'Baiyun Warehouse Hub, Guangzhou',
      inspectionWindowHours: 48,
      fundingRail: 'RTGS',
    });
    if (!created.ok || !created.orderId) return created;
    useZawiraStore.getState().approveMakerChecker(created.orderId);
    await useZawiraStore.getState().fundOrder(created.orderId);
    useZawiraStore.getState().toggleOrderSanctionFlag(created.orderId, true);
    useZawiraStore.getState().setActiveRole('CONSOLIDATOR');
    await useZawiraStore.getState().submitOriginAttestation(created.orderId, {
      fileName: 'WR-GZ-TOCTOU-check.jpg',
      mimeType: 'image/jpeg',
      locationLabel: 'Baiyun Bonded Warehouse, Guangzhou',
      geoCoordinates: '23.1579° N, 113.2732° E',
      notes: 'Origin verified; pre-release TOCTOU check triggered.',
      checklistConfirmed: true,
    }, { demoSimulation: true });
    useZawiraStore.getState().setActiveRole('ARBITRATOR');
    return {
      ok: true,
      orderId: created.orderId,
      suggestedRoute: '/admin',
      message:
        'Scenario 5 Triggered: Mid-transit TRM Labs TOCTOU hit froze funds in QUARANTINED_COMPLIANCE!',
    };
  }

  // FAILED_PAYMENT_AND_GUARDS
  s.setActiveRole('CFO');
  const created = await s.createOrder({
    invoiceNumber: 'PI-YW-2026-FAILTEST',
    cargoDescription: 'Scenario 6 — Failed Bank Webhook, Expired RFQ & Daraja Cap Test',
    mode: 'MODE_2_ESCROW',
    incoterm: 'FOB_LOADING_PORT',
    channel: 'DIRECT',
    corridor: 'KE_CN',
    principalUsd: 50_000,
    supplierCompany: 'Yiwu Shengda Electrical Equipment Co., Ltd',
    supplierCity: 'Yiwu, China',
    supplierBankRef: 'China Merchants Bank •••• 6120',
    consolidatorName: 'Yiwu Sino-East Africa Consolidation Hub',
    consolidatorHub: 'Yiwu Bonded Logistics Park',
    inspectionWindowHours: 48,
    fundingRail: 'RTGS',
  });
  if (!created.ok || !created.orderId) return created;
  useZawiraStore.getState().approveMakerChecker(created.orderId);
  await useZawiraStore.getState().fundOrder(created.orderId, { simulateBankFailure: true });
  return {
    ok: true,
    orderId: created.orderId,
    suggestedRoute: `/app/orders/${created.orderId}`,
    message:
      'Scenario 6 Ready: Bank RTGS rejection kept order retryable in CREATED ($0 ledger movement). Try Daraja rail (blocked > KES 250k) or +15m RFQ expiry!',
  };
}