import { FEE_RULES, KRA_TAX_RULES } from '@/config/constants';
import {
  calculateDisputeSplit,
  calculateTimeoutRefundOptionB,
  round2,
} from '@/engine/unitEconomics';
import type { TradeOrder } from '@/types/domain';
import type {
  AccountCode,
  AccountDefinition,
  JournalEntry,
  JournalLine,
  KraEtimsInvoice,
  LedgerSummary,
} from '@/types/ledger';

export const CHART_OF_ACCOUNTS: Record<AccountCode, AccountDefinition> = {
  '1010': {
    code: '1010',
    name: '1st-Name KE Bank Trust Sub-Accounts (NCBA/Equity/Family)',
    category: 'ASSET',
    normalBalance: 'DEBIT',
    vaspRingFenced: true,
  },
  '1020': {
    code: '1020',
    name: 'Arc Escrow Contract Principal ($0 Yield Ring-Fenced)',
    category: 'ASSET',
    normalBalance: 'DEBIT',
    vaspRingFenced: true,
  },
  '1030': {
    code: '1030',
    name: 'Zawira Corporate USD Fee Account (Bucket A)',
    category: 'ASSET',
    normalBalance: 'DEBIT',
  },
  '1040': {
    code: '1040',
    name: 'Zawira Arbitration Fee Account',
    category: 'ASSET',
    normalBalance: 'DEBIT',
  },
  '2010': {
    code: '2010',
    name: 'Client Escrow Principal Liability',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
    vaspRingFenced: true,
  },
  '2015': {
    code: '2015',
    name: 'Client Available Wallet Liability (1:1 Ring-Fenced)',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
    vaspRingFenced: true,
  },
  '2020': {
    code: '2020',
    name: 'Deferred FX Spread Holding',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
  },
  '2030': {
    code: '2030',
    name: 'Deferred Escrow Workflow Fee Holding',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
  },
  '2040': {
    code: '2040',
    name: 'KRA Statutory Excise Duty Payable (10%)',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
  },
  '2050': {
    code: '2050',
    name: 'KRA Statutory VAT Payable (16%)',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
  },
  '2060': {
    code: '2060',
    name: 'Partner & Consolidator Rev-Share Payable (T+1 PesaLink/RTGS)',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
  },
  '2070': {
    code: '2070',
    name: 'Rail & Compliance API Vendors Payable',
    category: 'LIABILITY',
    normalBalance: 'CREDIT',
  },
  '4010': {
    code: '4010',
    name: 'FX Spread Share Revenue',
    category: 'REVENUE',
    normalBalance: 'CREDIT',
  },
  '4020': {
    code: '4020',
    name: 'B2B Escrow & Workflow Revenue',
    category: 'REVENUE',
    normalBalance: 'CREDIT',
  },
  '4030': {
    code: '4030',
    name: 'Dispute Arbitration Neutrality Revenue (1.00%)',
    category: 'REVENUE',
    normalBalance: 'CREDIT',
  },
  '4080': {
    code: '4080',
    name: 'Zawira Corporate Treasury Yield Revenue (Bucket A - Retained USD Fees Only)',
    category: 'REVENUE',
    normalBalance: 'CREDIT',
  },
  '4090': {
    code: '4090',
    name: 'Client Escrow Float Yield Revenue (Phase 1 VASP Fence: $0)',
    category: 'REVENUE',
    normalBalance: 'CREDIT',
    vaspRingFenced: true,
  },
  '5010': {
    code: '5010',
    name: 'KE Bank / PSP Trust Collection Rail Cost',
    category: 'COST',
    normalBalance: 'DEBIT',
  },
  '5020': {
    code: '5020',
    name: 'Asia / UAE Licensed OTC Payout Rail Cost',
    category: 'COST',
    normalBalance: 'DEBIT',
  },
  '5030': {
    code: '5030',
    name: 'Compliance APIs Cost (SmileID / TRM / Notabene)',
    category: 'COST',
    normalBalance: 'DEBIT',
  },
  '5040': {
    code: '5040',
    name: 'Partner Attribution Rev-Share Expense (0.25% M2 / 0.05% M1 Tail)',
    category: 'COST',
    normalBalance: 'DEBIT',
  },
};

function makeLine(
  accountCode: AccountCode,
  debitUsd: number,
  creditUsd: number,
  memo?: string
): JournalLine {
  const acct = CHART_OF_ACCOUNTS[accountCode];
  return {
    accountCode,
    accountName: acct.name,
    category: acct.category,
    debitUsd: round2(debitUsd),
    creditUsd: round2(creditUsd),
    memo,
  };
}

function buildJournalEntry(params: {
  orderId: string;
  orderRef: string;
  eventType: JournalEntry['eventType'];
  description: string;
  lines: JournalLine[];
  timestamp?: string;
  txHash?: string;
}): JournalEntry {
  const nonZeroLines = params.lines.filter((l) => l.debitUsd > 0 || l.creditUsd > 0);
  const totalDebitsUsd = round2(nonZeroLines.reduce((acc, l) => acc + l.debitUsd, 0));
  const totalCreditsUsd = round2(nonZeroLines.reduce((acc, l) => acc + l.creditUsd, 0));
  const varianceUsd = round2(Math.abs(totalDebitsUsd - totalCreditsUsd));

  if (varianceUsd > 0.005) {
    throw new Error(
      `DOUBLE-ENTRY INVARIANT VIOLATED (${params.eventType}): debits=${totalDebitsUsd} vs credits=${totalCreditsUsd}`
    );
  }

  return {
    id: `JRN-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    timestamp: params.timestamp ?? new Date().toISOString(),
    orderId: params.orderId,
    orderRef: params.orderRef,
    eventType: params.eventType,
    description: params.description,
    lines: nonZeroLines,
    totalDebitsUsd,
    totalCreditsUsd,
    varianceUsd: 0,
    txHash: params.txHash,
  };
}

/**
 * 0. Wallet Top-Up (1st-Name KE Bank Trust -> 1:1 Client Available Wallet Liability)
 */
export function createWalletTopUpJournal(params: {
  topUpId: string;
  bankName: string;
  vibanRef: string;
  amountUsd: number;
  txHash?: string;
  timestamp?: string;
}): JournalEntry {
  const lines: JournalLine[] = [
    makeLine('1010', params.amountUsd, 0, `${params.bankName} 1st-name vIBAN ${params.vibanRef}`),
    makeLine(
      '2015',
      0,
      params.amountUsd,
      '1:1 Regulated USD Settlement credit (0.00% deposit fee)'
    ),
  ];
  return buildJournalEntry({
    orderId: params.topUpId,
    orderRef: params.topUpId,
    eventType: 'WALLET_TOPUP',
    description: `1st-name corporate wire top-up via ${params.bankName} ($${params.amountUsd.toLocaleString()} credited 1:1)`,
    lines,
    txHash: params.txHash,
    timestamp: params.timestamp,
  });
}

export function createEscrowFundingJournal(
  order: TradeOrder,
  txHash?: string,
  timestamp?: string
): JournalEntry {
  const feeTotal = round2(
    order.fxFeeUsd + order.escrowFeeUsd + order.kraExciseUsd + order.kraVatUsd
  );
  const lines: JournalLine[] = [
    makeLine('1020', order.principalUsd, 0, 'Protected Trade Escrow principal lock ($0 client yield)'),
    makeLine('2010', 0, order.principalUsd, '100% ring-fenced buyer principal liability'),
    makeLine('1030', feeTotal, 0, 'Fee & statutory KRA tax collection'),
    makeLine('2020', 0, order.fxFeeUsd, 'Deferred FX spread share'),
    makeLine('2030', 0, order.escrowFeeUsd, 'Deferred B2B escrow workflow fee'),
    makeLine('2040', 0, order.kraExciseUsd, 'KRA 10% Excise Duty liability (eff. Jul 2025)'),
    makeLine('2050', 0, order.kraVatUsd, 'KRA 16% VAT liability on fee+excise (eff. Jul 2026)'),
  ];

  return buildJournalEntry({
    orderId: order.id,
    orderRef: order.orderRef,
    eventType: 'ESCROW_FUNDING',
    description: `Mode 2 funding & escrow lock for ${order.orderRef} ($${order.principalUsd.toLocaleString()} principal + $${order.blendedFeeUsd.toFixed(2)} fee)`,
    lines,
    txHash,
    timestamp,
  });
}

export function createMode1DirectSettlementJournal(
  order: TradeOrder,
  txHash?: string,
  timestamp?: string
): JournalEntry {
  const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';
  const otcCost = isClosedLoop ? 0 : FEE_RULES.ASIA_UAE_OTC_PAYOUT_USD;
  const directCosts = round2(
    FEE_RULES.KE_BANK_TRUST_RAIL_USD + otcCost + FEE_RULES.COMPLIANCE_APIS_USD
  );

  const lines: JournalLine[] = isClosedLoop
    ? [
        makeLine('1010', order.principalUsd, 0, 'Sender 1st-name trust balance debit'),
        makeLine(
          '2015',
          0,
          order.principalUsd,
          `Closed-loop Zawira Network ledger credit to ${order.supplierCompany} (${order.networkBusinessId})`
        ),
      ]
    : [
        makeLine('1010', order.principalUsd, 0, '1st-name RTGS principal collection'),
        makeLine('1010', 0, order.principalUsd, `Atomic Mode 1 payout to ${order.supplierCompany}`),
      ];

  lines.push(
    makeLine(
      '1030',
      round2(order.fxFeeUsd + order.kraExciseUsd + order.kraVatUsd),
      0,
      'Mode 1 FX fee + KRA statutory tax collection'
    ),
    makeLine('4010', 0, order.fxFeeUsd, 'Recognized Mode 1 Direct FX revenue'),
    makeLine('2040', 0, order.kraExciseUsd, 'KRA 10% Excise Duty payable'),
    makeLine('2050', 0, order.kraVatUsd, 'KRA 16% VAT payable'),
    makeLine('5010', FEE_RULES.KE_BANK_TRUST_RAIL_USD, 0, 'KE bank/PSP trust collection rail'),
    makeLine('5020', otcCost, 0, 'Asia/UAE licensed OTC payout rail'),
    makeLine('5030', FEE_RULES.COMPLIANCE_APIS_USD, 0, 'SmileID / TRM Labs / Notabene APIs'),
    makeLine('2070', 0, directCosts, 'Accrued rail & compliance payables')
  );

  if (order.partnerCommissionPayouts && order.partnerCommissionPayouts.length > 0) {
    for (const p of order.partnerCommissionPayouts) {
      if (p.usd > 0) {
        lines.push(
          makeLine('5040', p.usd, 0, `${p.label} (${p.partnerId})`),
          makeLine('2060', 0, p.usd, `Payable T+1 PesaLink/RTGS to ${p.partnerName}`)
        );
      }
    }
  } else {
    const partnerTailUsd =
      order.partnerCommissionUsd && order.partnerCommissionUsd > 0
        ? round2(order.partnerCommissionUsd)
        : 0;
    if (partnerTailUsd > 0) {
      const tailBps = order.partnerCommissionBps ?? 5;
      const partnerPayee =
        order.originatingPartnerName ?? order.originatingPartnerId ?? order.consolidatorName;
      lines.push(
        makeLine(
          '5040',
          partnerTailUsd,
          0,
          `Partner Mode 1 repeat lifetime tail (${(tailBps / 100).toFixed(2)}%)`
        ),
        makeLine('2060', 0, partnerTailUsd, `Payable T+1 PesaLink/RTGS to ${partnerPayee}`)
      );
    }
  }

  return buildJournalEntry({
    orderId: order.id,
    orderRef: order.orderRef,
    eventType: 'MODE_1_DIRECT_SETTLEMENT',
    description: isClosedLoop
      ? `Closed-Loop Zawira Network Mode 1 credit for ${order.orderRef} -> ${order.supplierCompany} (${order.networkBusinessId})`
      : `Mode 1 Direct B2B atomic settlement for ${order.orderRef} ($${order.principalUsd.toLocaleString()} -> ${order.supplierPayoutFiat.toLocaleString()} ${order.payoutCurrency})`,
    lines,
    txHash,
    timestamp,
  });
}

export function createEscrowReleaseJournal(
  order: TradeOrder,
  txHash?: string,
  timestamp?: string
): JournalEntry {
  const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';
  const otcCost = isClosedLoop ? 0 : FEE_RULES.ASIA_UAE_OTC_PAYOUT_USD;
  const vendorCosts = round2(
    FEE_RULES.KE_BANK_TRUST_RAIL_USD + otcCost + FEE_RULES.COMPLIANCE_APIS_USD
  );

  const lines: JournalLine[] = [
    makeLine('2010', order.principalUsd, 0, 'Extinguish client escrow principal liability'),
    ...(isClosedLoop
      ? [
          makeLine('1010', order.principalUsd, 0, 'Ring-fenced custody backing recipient network ledger'),
          makeLine('1020', 0, order.principalUsd, 'Release from Protected Trade Escrow'),
          makeLine(
            '2015',
            0,
            order.principalUsd,
            `Direct closed-loop credit to ${order.supplierCompany} (${order.networkBusinessId})`
          ),
        ]
      : [
          makeLine(
            '1020',
            0,
            order.principalUsd,
            `Release $${order.principalUsd.toLocaleString()} to ${order.rfq.winningAsiaUaeDesk} for ${order.supplierCompany}`
          ),
        ]),
    makeLine('2020', order.fxFeeUsd, 0, 'Recognize deferred FX spread share'),
    makeLine('4010', 0, order.fxFeeUsd, 'Earned FX spread share revenue'),
    makeLine('2030', order.escrowFeeUsd, 0, 'Recognize deferred escrow workflow fee'),
    makeLine('4020', 0, order.escrowFeeUsd, 'Earned B2B escrow workflow revenue'),
    makeLine('5010', FEE_RULES.KE_BANK_TRUST_RAIL_USD, 0, 'KE bank trust collection rail'),
    makeLine('5020', otcCost, 0, 'Asia/UAE licensed OTC payout rail'),
    makeLine('5030', FEE_RULES.COMPLIANCE_APIS_USD, 0, 'SmileID / TRM Labs / Notabene APIs'),
    makeLine('2070', 0, vendorCosts, 'Accrued rail & compliance vendor payables'),
  ];

  const partnerCommissionUsd =
    order.partnerCommissionUsd && order.partnerCommissionUsd > 0
      ? round2(order.partnerCommissionUsd)
      : round2(order.consolidatorRevShareUsd);
  const partnerCommissionBps =
    order.partnerCommissionBps && order.partnerCommissionBps > 0
      ? order.partnerCommissionBps
      : order.consolidatorRevShareBps;
  const partnerPayee = order.originatingPartnerName ?? order.consolidatorName;

  if (order.partnerCommissionPayouts && order.partnerCommissionPayouts.length > 0) {
    for (const p of order.partnerCommissionPayouts) {
      if (p.usd > 0) {
        lines.push(
          makeLine('5040', p.usd, 0, `${p.label} (${p.partnerId})`),
          makeLine('2060', 0, p.usd, `Payable T+1 PesaLink/RTGS to ${p.partnerName}`)
        );
      }
    }
  } else if (partnerCommissionUsd > 0) {
    lines.push(
      makeLine(
        '5040',
        partnerCommissionUsd,
        0,
        `Partner Mode 2 escrow rev-share (${(partnerCommissionBps / 100).toFixed(2)}%)`
      ),
      makeLine('2060', 0, partnerCommissionUsd, `Payable T+1 PesaLink/RTGS to ${partnerPayee}`)
    );
  }

  return buildJournalEntry({
    orderId: order.id,
    orderRef: order.orderRef,
    eventType: 'ESCROW_RELEASE_SETTLEMENT',
    description: isClosedLoop
      ? `Closed-Loop Mode 2 Escrow release for ${order.orderRef} -> credited ${order.supplierCompany} (${order.networkBusinessId})`
      : `Mode 2 Escrow release & revenue recognition for ${order.orderRef} (${order.originationChannel === 'PARTNER_REFERRAL' || order.channel === 'EMBEDDED_CONSOLIDATOR' ? 'Partner-Attributed' : 'Direct Acquisition'})`,
    lines,
    txHash,
    timestamp,
  });
}

export function createTimeoutRefundJournal(
  order: TradeOrder,
  txHash?: string,
  timestamp?: string
): JournalEntry {
  const refund = calculateTimeoutRefundOptionB({
    principalUsd: order.principalUsd,
    fxFeeUsd: order.fxFeeUsd,
    escrowFeeUsd: order.escrowFeeUsd,
  });

  const fxExciseCredit = round2(order.kraExciseUsd - refund.zawiraRetainedExciseUsd);
  const fxVatCredit = round2(order.kraVatUsd - refund.zawiraRetainedVatUsd);
  const totalFeeAndTaxRefund = round2(order.fxFeeUsd + fxExciseCredit + fxVatCredit);

  const lines: JournalLine[] = [
    makeLine('2010', order.principalUsd, 0, 'Extinguish client escrow principal liability'),
    makeLine('1020', 0, order.principalUsd, `100% principal timeout refund to ${order.buyerCompany}`),
    makeLine('2020', order.fxFeeUsd, 0, 'Reverse unexecuted FX spread share'),
    makeLine('2040', fxExciseCredit, 0, 'Reverse 10% KRA Excise on refunded FX spread'),
    makeLine('2050', fxVatCredit, 0, 'Reverse 16% KRA VAT on refunded FX spread'),
    makeLine('1030', 0, totalFeeAndTaxRefund, 'Cash refund of unexecuted FX fee + tax credit'),
    makeLine('2030', order.escrowFeeUsd, 0, 'Recognize retained escrow workflow fee (Option B)'),
    makeLine('4020', 0, order.escrowFeeUsd, 'Earned escrow workflow retention'),
    makeLine('5010', FEE_RULES.KE_BANK_TRUST_RAIL_USD, 0, 'Incurred KE bank trust rail cost'),
    makeLine('5030', FEE_RULES.COMPLIANCE_APIS_USD, 0, 'Incurred SmileID / TRM / Notabene APIs'),
    makeLine(
      '2070',
      0,
      round2(FEE_RULES.KE_BANK_TRUST_RAIL_USD + FEE_RULES.COMPLIANCE_APIS_USD),
      'Accrued KE rail & compliance payables'
    ),
  ];

  return buildJournalEntry({
    orderId: order.id,
    orderRef: order.orderRef,
    eventType: 'TIMEOUT_REFUND_OPTION_B',
    description: `Option B Timeout Refund for ${order.orderRef}: $${order.principalUsd.toLocaleString()} principal + $${order.fxFeeUsd.toFixed(2)} FX spread returned; $${order.escrowFeeUsd.toFixed(2)} workflow fee retained`,
    lines,
    txHash,
    timestamp,
  });
}

export function createDisputeSettlementJournal(
  order: TradeOrder,
  outcome: 'FULL_RELEASE' | 'FULL_REFUND' | 'PROPORTIONAL_SPLIT',
  sellerBps: number,
  txHash?: string,
  timestamp?: string
): JournalEntry {
  const effectiveSellerBps =
    outcome === 'FULL_RELEASE' ? 10_000 : outcome === 'FULL_REFUND' ? 0 : sellerBps;
  const split = calculateDisputeSplit(order.principalUsd, effectiveSellerBps);

  const lines: JournalLine[] = [
    makeLine('2010', order.principalUsd, 0, 'Extinguish disputed client escrow principal liability'),
    makeLine('1020', 0, order.principalUsd, 'Disburse principal per 2-of-3 multi-sig ruling'),
    makeLine(
      '1040',
      split.arbitrationFeeUsd,
      0,
      '1.00% Arbitration Neutrality Fee deducted first from gross principal'
    ),
    makeLine('4030', 0, split.arbitrationFeeUsd, 'Recognized Dispute Arbitration Neutrality Revenue'),
  ];

  if (outcome === 'FULL_REFUND') {
    const refund = calculateTimeoutRefundOptionB({
      principalUsd: split.buyerRefundUsd,
      fxFeeUsd: order.fxFeeUsd,
      escrowFeeUsd: order.escrowFeeUsd,
    });
    const fxExciseCredit = round2(order.kraExciseUsd - refund.zawiraRetainedExciseUsd);
    const fxVatCredit = round2(order.kraVatUsd - refund.zawiraRetainedVatUsd);

    lines.push(
      makeLine('2020', order.fxFeeUsd, 0, 'Reverse FX spread on full dispute refund'),
      makeLine('2040', fxExciseCredit, 0, 'Reverse KRA 10% Excise on refunded FX spread'),
      makeLine('2050', fxVatCredit, 0, 'Reverse KRA 16% VAT on refunded FX spread'),
      makeLine(
        '1030',
        0,
        round2(order.fxFeeUsd + fxExciseCredit + fxVatCredit),
        'Refund FX fee + tax credit to Buyer'
      ),
      makeLine('2030', order.escrowFeeUsd, 0, 'Recognize escrow workflow fee'),
      makeLine('4020', 0, order.escrowFeeUsd, 'Earned escrow workflow fee'),
      makeLine('5010', FEE_RULES.KE_BANK_TRUST_RAIL_USD, 0, 'KE bank rail cost'),
      makeLine('5030', FEE_RULES.COMPLIANCE_APIS_USD, 0, 'Compliance APIs cost'),
      makeLine(
        '2070',
        0,
        round2(FEE_RULES.KE_BANK_TRUST_RAIL_USD + FEE_RULES.COMPLIANCE_APIS_USD),
        'Accrued vendor payables'
      )
    );
  } else {
    const vendorCosts = round2(
      FEE_RULES.KE_BANK_TRUST_RAIL_USD +
        FEE_RULES.ASIA_UAE_OTC_PAYOUT_USD +
        FEE_RULES.COMPLIANCE_APIS_USD
    );
    lines.push(
      makeLine('2020', order.fxFeeUsd, 0, 'Recognize FX spread share on settled dispute'),
      makeLine('4010', 0, order.fxFeeUsd, 'Earned FX spread share revenue'),
      makeLine('2030', order.escrowFeeUsd, 0, 'Recognize escrow workflow fee'),
      makeLine('4020', 0, order.escrowFeeUsd, 'Earned B2B escrow workflow revenue'),
      makeLine('5010', FEE_RULES.KE_BANK_TRUST_RAIL_USD, 0, 'KE bank trust rail cost'),
      makeLine('5020', FEE_RULES.ASIA_UAE_OTC_PAYOUT_USD, 0, 'Asia/UAE OTC payout rail cost'),
      makeLine('5030', FEE_RULES.COMPLIANCE_APIS_USD, 0, 'Compliance APIs cost'),
      makeLine('2070', 0, vendorCosts, 'Accrued rail & compliance payables')
    );
  }

  return buildJournalEntry({
    orderId: order.id,
    orderRef: order.orderRef,
    eventType: 'DISPUTE_RULING_SETTLEMENT',
    description: `2-of-3 Multi-Sig Dispute Ruling (${outcome} ${split.sellerBps / 100}/${split.buyerBps / 100}) for ${order.orderRef}: $${split.arbitrationFeeUsd.toFixed(2)} Arb Fee -> $${split.sellerPayoutUsd.toLocaleString()} Seller / $${split.buyerRefundUsd.toLocaleString()} Buyer`,
    lines,
    txHash,
    timestamp,
  });
}

export function summarizeLedger(entries: JournalEntry[]): LedgerSummary {
  const accountCodes = Object.keys(CHART_OF_ACCOUNTS) as AccountCode[];
  const balancesByAccount = {} as Record<AccountCode, number>;
  for (const code of accountCodes) balancesByAccount[code] = 0;

  let totalDebitsUsd = 0;
  let totalCreditsUsd = 0;

  for (const entry of entries) {
    for (const line of entry.lines) {
      totalDebitsUsd = round2(totalDebitsUsd + line.debitUsd);
      totalCreditsUsd = round2(totalCreditsUsd + line.creditUsd);
      const acct = CHART_OF_ACCOUNTS[line.accountCode];
      if (acct.normalBalance === 'DEBIT') {
        balancesByAccount[line.accountCode] = round2(
          balancesByAccount[line.accountCode] + line.debitUsd - line.creditUsd
        );
      } else {
        balancesByAccount[line.accountCode] = round2(
          balancesByAccount[line.accountCode] + line.creditUsd - line.debitUsd
        );
      }
    }
  }

  let totalAssetsUsd = 0;
  let totalLiabilitiesUsd = 0;
  let totalRevenueUsd = 0;
  let totalDirectCostsUsd = 0;

  for (const code of accountCodes) {
    const acct = CHART_OF_ACCOUNTS[code];
    const bal = balancesByAccount[code];
    if (acct.category === 'ASSET') totalAssetsUsd = round2(totalAssetsUsd + bal);
    if (acct.category === 'LIABILITY') totalLiabilitiesUsd = round2(totalLiabilitiesUsd + bal);
    if (acct.category === 'REVENUE') totalRevenueUsd = round2(totalRevenueUsd + bal);
    if (acct.category === 'COST') totalDirectCostsUsd = round2(totalDirectCostsUsd + bal);
  }

  const varianceUsd = round2(Math.abs(totalDebitsUsd - totalCreditsUsd));
  const netContributionUsd = round2(totalRevenueUsd - totalDirectCostsUsd);

  return {
    totalDebitsUsd,
    totalCreditsUsd,
    varianceUsd,
    isBalanced: varianceUsd < 0.005,
    totalAssetsUsd,
    totalLiabilitiesUsd,
    totalRevenueUsd,
    totalDirectCostsUsd,
    netContributionUsd,
    clientFloatYieldUsd: 0,
    balancesByAccount,
  };
}

export function buildKraEtimsInvoice(order: TradeOrder, buyerKraPin: string): KraEtimsInvoice {
  const arbFee = order.dispute?.arbitrationFeeUsd ?? 0;
  const taxableFeeBaseUsd = round2(order.blendedFeeUsd + arbFee);
  const exciseDutyUsd = round2(taxableFeeBaseUsd * KRA_TAX_RULES.EXCISE_DUTY_RATE);
  const vatBaseUsd = round2(taxableFeeBaseUsd + exciseDutyUsd);
  const vatUsd = round2(vatBaseUsd * KRA_TAX_RULES.VAT_RATE);
  const totalTaxUsd = round2(exciseDutyUsd + vatUsd);
  const totalFeeInclTaxUsd = round2(taxableFeeBaseUsd + totalTaxUsd);
  const totalFeeInclTaxKes = round2(totalFeeInclTaxUsd * order.fxRateKesPerUsd);

  return {
    cuInvoiceNumber: `KRA-ETIMS-2026-${order.orderRef.replace(/[^A-Z0-9]/g, '')}`,
    idfReference: `IDF-KE-${order.orderRef.slice(-4)}-${order.corridor}`,
    issuedAt: new Date().toISOString(),
    orderRef: order.orderRef,
    supplierEntity: KRA_TAX_RULES.ZAWIRA_KENYA_ENTITY,
    supplierPin: KRA_TAX_RULES.ZAWIRA_KRA_PIN,
    buyerEntity: order.buyerCompany,
    buyerKraPin,
    corridor:
      order.counterpartyType === 'ZAWIRA_NETWORK'
        ? `Zawira Closed-Loop (${order.networkBusinessId})`
        : order.corridor === 'KE_CN'
          ? 'Kenya (KES) -> China (RMB)'
          : 'Kenya (KES) -> UAE (AED)',
    tradeModeLabel:
      order.mode === 'MODE_2_ESCROW'
        ? 'Mode 2 \u2014 Protected B2B Trade Escrow'
        : 'Mode 1 \u2014 Direct B2B Repeat Settlement',
    principalUsd: order.principalUsd,
    fxRateKesPerUsd: order.fxRateKesPerUsd,
    fxFeeUsd: order.fxFeeUsd,
    escrowFeeUsd: order.escrowFeeUsd,
    arbitrationFeeUsd: arbFee,
    taxableFeeBaseUsd,
    exciseDutyRatePct: 10,
    exciseDutyUsd,
    vatBaseUsd,
    vatRatePct: 16,
    vatUsd,
    totalTaxUsd,
    totalFeeInclTaxUsd,
    totalFeeInclTaxKes,
    qrVerificationHash: `ETIMS-SHA256-${order.orderRef}-${Math.round(totalFeeInclTaxKes)}`,
  };
}