import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from '@/components/layout/BrandLogo';
import { REFERENCE_FX } from '@/config/constants';
import { buildKraEtimsInvoice } from '@/engine/ledger';
import { KraEtimsInvoiceModal } from '@/components/shared/KraEtimsInvoiceModal';
import {
  StatusBadge,
  formatKes,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type TradeOrder } from '@/types/domain';

type ClientLedgerTab = 'statement' | 'etims';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LedgerTaxPage: React.FC = () => {
  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const orders = useZawiraStore((s) => s.orders);
  const walletTopUps = useZawiraStore((s) => s.walletTopUps);
  const setBannerMessage = useZawiraStore((s) => s.setBannerMessage);

  const currentBusiness =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  const [activeTab, setActiveTab] = useState<ClientLedgerTab>('statement');
  const [previewInvoiceOrder, setPreviewInvoiceOrder] = useState<TradeOrder | null>(null);

  const isOutgoingForMe = (o: TradeOrder) => {
    if (!currentBusiness) return false;
    const buyer = o.buyerCompany.toLowerCase();
    const me = currentBusiness.legalName.toLowerCase();
    if (buyer === me) return true;
    if (currentBusiness.id === 'biz-savannah' && buyer.includes('savannah')) return true;
    return false;
  };

  const isIncomingForMe = (o: TradeOrder) => {
    if (!currentBusiness) return false;
    if (o.networkBusinessId && o.networkBusinessId === currentBusiness.zawiraId) return true;
    if (o.supplierCompany.toLowerCase() === currentBusiness.legalName.toLowerCase()) return true;
    return false;
  };

  const myOrders = useMemo(
    () => orders.filter((o) => isOutgoingForMe(o) || isIncomingForMe(o)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, currentBusiness?.id]
  );

  const myTopUps = useMemo(
    () => (currentBusiness ? walletTopUps.filter((t) => t.businessId === currentBusiness.id) : []),
    [walletTopUps, currentBusiness]
  );

  const [selectedOrderId, setSelectedOrderId] = useState<string>(myOrders[0]?.id ?? '');
  const selectedOrder = myOrders.find((o) => o.id === selectedOrderId) ?? myOrders[0] ?? null;

  const etims = useMemo(
    () =>
      selectedOrder && currentBusiness
        ? buildKraEtimsInvoice(selectedOrder, currentBusiness.taxId)
        : null,
    [selectedOrder, currentBusiness]
  );

  if (!currentBusiness) return null;

  const totalDepositedUsd = myTopUps
    .filter((t) => t.status === 'CREDITED')
    .reduce((acc, t) => acc + t.amountUsd, 0);

  const settledVolumeUsd = myOrders
    .filter(
      (o) => o.state === TradeState.SETTLED_RELEASED || o.state === TradeState.SETTLED_SPLIT
    )
    .reduce((acc, o) => acc + o.principalUsd, 0);

  const exportStatementCsv = () => {
    const header =
      'Date,Reference,Type,Counterparty,PrincipalUSD,ZawiraFeeUSD,KraExcise10PctUSD,KraVat16PctUSD,Status';
    const topUpRows = myTopUps.map((t) =>
      [
        t.createdAt,
        t.id,
        'WALLET_DEPOSIT',
        `"${t.bankName} (${t.vibanReference})"`,
        t.amountUsd.toFixed(2),
        '0.00',
        '0.00',
        '0.00',
        t.status,
      ].join(',')
    );
    const orderRows = myOrders.map((o) => {
      const incoming = isIncomingForMe(o) && !isOutgoingForMe(o);
      return [
        new Date(o.createdAtMs).toISOString(),
        o.orderRef,
        incoming ? 'INCOMING_TRANSFER' : o.mode,
        `"${incoming ? o.buyerCompany : o.supplierCompany}"`,
        o.principalUsd.toFixed(2),
        o.blendedFeeUsd.toFixed(2),
        o.kraExciseUsd.toFixed(2),
        o.kraVatUsd.toFixed(2),
        TradeState[o.state],
      ].join(',');
    });
    triggerDownload(
      `Zawira-Statement-${currentBusiness.zawiraId}.csv`,
      [header, ...topUpRows, ...orderRows].join('\n'),
      'text/csv;charset=utf-8'
    );
    setBannerMessage(`Exported corporate statement CSV for ${currentBusiness.zawiraId}.`);
  };

  const exportEtimsJson = () => {
    if (!etims) return;
    triggerDownload(
      `${etims.cuInvoiceNumber}.json`,
      JSON.stringify(etims, null, 2),
      'application/json'
    );
    setBannerMessage(`Downloaded KRA eTIMS / IDF Tax Pack: ${etims.cuInvoiceNumber}.json`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
            Corporate Treasury Reporting &amp; Tax Compliance
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#18181B]">
            Statements &amp; KRA eTIMS / IDF Tax Pack
          </h1>
          <p className="mt-1 text-sm text-[#64615B]">
            {currentBusiness.legalName} · Tax ID / KRA PIN:{' '}
            <span className="font-mono text-[#18181B]">{currentBusiness.taxId}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedOrder && (
            <button
              type="button"
              onClick={() => setPreviewInvoiceOrder(selectedOrder)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E5E1D8] bg-white hover:bg-[#EFECE6] text-[#18181B] text-xs font-semibold transition-colors"
            >
              <Printer className="h-4 w-4" />
              Preview eTIMS Tax Invoice
            </button>
          )}
          <button
            type="button"
            onClick={exportStatementCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold transition-colors"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Statement CSV
          </button>
        </div>
      </div>

      {/* 3 Clean Client-Facing KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="zawira-card p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#64615B]">Available Zawira Wallet</p>
          <p className="font-mono-num text-2xl font-bold text-[#18181B]">
            {formatUsd(currentBusiness.walletBalanceUsd)}
          </p>
          <p className="font-mono-num text-[11px] text-[#64615B]">
            {formatKes(currentBusiness.walletBalanceUsd * REFERENCE_FX.KES_PER_USD)} · 1st-Name
            vIBAN {currentBusiness.viban}
          </p>
        </div>

        <div className="zawira-card p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#64615B]">1st-Name Corporate Deposits</p>
          <p className="font-mono-num text-2xl font-bold text-[#18181B]">
            {formatUsd(totalDepositedUsd)}
          </p>
          <p className="text-[11px] text-[#64615B]">
            {myTopUps.length} wire deposits · 0.00% deposit fee
          </p>
        </div>

        <div className="zawira-card p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#64615B]">Settled Corporate Volume</p>
          <p className="font-mono-num text-2xl font-bold text-[#18181B]">
            {formatUsd(settledVolumeUsd)}
          </p>
          <p className="text-[11px] text-[#64615B]">
            {myOrders.length} total trades · Client Float Yield $0.00
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-[#E5E1D8] bg-[#EFECE6] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('statement')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'statement'
              ? 'bg-white text-[#18181B] shadow-sm'
              : 'text-[#64615B] hover:text-[#18181B]'
          }`}
        >
          Corporate Account Statement
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('etims')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'etims'
              ? 'bg-white text-[#18181B] shadow-sm'
              : 'text-[#64615B] hover:text-[#18181B]'
          }`}
        >
          KRA eTIMS / IDF 2026 Tax Pack
        </button>
      </div>

      {/* TAB 1: Client-Facing Corporate Account Statement */}
      {activeTab === 'statement' && (
        <div className="zawira-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7E5DF] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#18181B]">
                Corporate Deposits &amp; Trade Statement
              </h2>
              <p className="text-xs text-[#64615B] mt-0.5">
                Every 1st-name deposit, closed-loop B2B credit, and cross-border invoice settlement
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0F5132]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Audit Verified
            </span>
          </div>

          {myTopUps.length === 0 && myOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#64615B]">
              No transactions recorded yet.{' '}
              <Link to="/app/fund-wallet" className="font-semibold text-[#18181B] underline">
                Add funds via your 1st-name vIBAN →
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5DF] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                    <th className="py-3 px-6">Reference &amp; Type</th>
                    <th className="py-3 px-4">Counterparty / Bank</th>
                    <th className="py-3 px-4 text-right">Principal (USD)</th>
                    <th className="py-3 px-4 text-right">Service Fee</th>
                    <th className="py-3 px-4 text-right">KRA Tax (10%+16%)</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5DF]">
                  {myTopUps.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F7F5F0]/50">
                      <td className="py-3.5 px-6">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F5132] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5 mr-2">
                          <ArrowDownLeft className="h-3 w-3" /> Deposit
                        </span>
                        <span className="font-mono font-semibold text-[#18181B]">{t.id}</span>
                      </td>
                      <td className="py-3.5 px-4 text-[#18181B]">
                        {t.bankName}{' '}
                        <span className="font-mono text-[11px] text-[#64615B]">
                          ({t.vibanReference})
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#0F5132]">
                        +{formatUsd(t.amountUsd)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-[#64615B]">$0.00</td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-[#64615B]">$0.00</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${
                            t.status === 'CREDITED'
                              ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                              : 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
                          }`}
                        >
                          {t.status === 'CREDITED' ? 'Credited 1:1' : 'TRM Blocked'}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right text-[11px] text-[#64615B]">—</td>
                    </tr>
                  ))}

                  {myOrders.map((o) => {
                    const incoming = isIncomingForMe(o) && !isOutgoingForMe(o);
                    return (
                      <tr key={o.id} className="hover:bg-[#F7F5F0]/50">
                        <td className="py-3.5 px-6">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold rounded-full px-2 py-0.5 mr-2 border ${
                              incoming
                                ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                                : 'bg-[#F7F5F0] text-[#64615B] border-[#E5E1D8]'
                            }`}
                          >
                            {incoming ? (
                              <>
                                <ArrowDownLeft className="h-3 w-3" /> Credit
                              </>
                            ) : (
                              <>
                                <ArrowUpRight className="h-3 w-3" /> Trade
                              </>
                            )}
                          </span>
                          <Link
                            to={`/app/orders/${o.id}`}
                            className="font-mono font-semibold text-[#18181B] hover:underline"
                          >
                            {o.orderRef}
                          </Link>
                        </td>
                        <td className="py-3.5 px-4 text-[#18181B]">
                          {incoming ? o.buyerCompany : o.supplierCompany}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#18181B]">
                          {incoming ? '+' : '−'}
                          {formatUsd(o.principalUsd)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-[#64615B]">
                          {incoming ? '$0.00' : formatUsd(o.blendedFeeUsd)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-[#64615B]">
                          {incoming ? '$0.00' : formatUsd(o.totalTaxUsd)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge state={o.state} />
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => setPreviewInvoiceOrder(o)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#18181B] hover:underline"
                          >
                            <Printer className="h-3 w-3" />
                            eTIMS A4
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: KRA eTIMS / IDF 2026 Statutory Tax Pack */}
      {activeTab === 'etims' && (
        <div className="zawira-card p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFECE6] pb-4">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-[#18181B]" />
              <div>
                <h2 className="text-sm font-bold text-[#18181B]">
                  KRA eTIMS / IDF 2026 Statutory Invoice Generator
                </h2>
                <p className="text-xs text-[#64615B]">
                  Itemizes 10% Excise Duty (eff. Jul 2025) + 16% KRA VAT on (Fee + Excise) (Finance
                  Act 2026).
                </p>
              </div>
            </div>

            {myOrders.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={selectedOrder?.id ?? ''}
                  onChange={(e) => setSelectedOrderId(e.target.value)}
                  className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs font-mono text-[#18181B]"
                >
                  {myOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderRef} — {o.supplierCompany}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => selectedOrder && setPreviewInvoiceOrder(selectedOrder)}
                  disabled={!selectedOrder}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Preview eTIMS Tax Invoice
                </button>
                <button
                  type="button"
                  onClick={exportEtimsJson}
                  disabled={!etims}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E1D8] bg-white hover:bg-[#EFECE6] px-3.5 py-2 text-xs font-semibold text-[#18181B] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download JSON
                </button>
              </div>
            )}
          </div>

          {selectedOrder && etims ? (
            <div className="rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E1D8] pb-4">
                <div>
                  <div className="pb-2.5"><BrandLogo showMark showSubtitle size="sm" /></div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                    Zawira Payments Ltd (Nairobi, Kenya) · Seller KRA PIN: P052398411Z
                  </p>
                  <p className="font-mono text-lg font-bold text-[#18181B] mt-0.5">
                    {etims.cuInvoiceNumber}
                  </p>
                  <p className="text-xs text-[#64615B] mt-0.5">
                    Order Ref:{' '}
                    <strong className="font-mono text-[#18181B]">{selectedOrder.orderRef}</strong>{' '}
                    · Proforma:{' '}
                    <strong className="font-mono text-[#18181B]">
                      {selectedOrder.invoiceNumber}
                    </strong>
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-semibold text-[#18181B]">{currentBusiness.legalName}</p>
                  <p className="font-mono text-[#64615B]">KRA PIN / Tax ID: {etims.buyerKraPin}</p>
                  <p className="text-[11px] text-[#0F5132] font-medium mt-1">
                    Kenya Finance Act 2026 Compliant
                  </p>
                </div>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#64615B]">Trade Principal (Zero-Rated Pass-Through)</dt>
                  <dd className="font-mono-num font-semibold text-[#18181B]">
                    {formatUsd(selectedOrder.principalUsd)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64615B]">FX Spread Share Service Fee</dt>
                  <dd className="font-mono-num text-[#18181B]">
                    {formatUsd(selectedOrder.fxFeeUsd)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64615B]">B2B Escrow &amp; Workflow Service Fee</dt>
                  <dd className="font-mono-num text-[#18181B]">
                    {formatUsd(selectedOrder.escrowFeeUsd)}
                  </dd>
                </div>
                <div className="h-px bg-[#E5E1D8]" />
                <div className="flex justify-between">
                  <dt className="text-[#64615B]">
                    Statutory 10% Kenya Excise Duty (Excise Duty Act, eff. Jul 2025)
                  </dt>
                  <dd className="font-mono-num font-semibold text-[#18181B]">
                    {formatUsd(selectedOrder.kraExciseUsd)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64615B]">
                    Statutory 16% KRA VAT on (Service Fee + Excise) (Finance Act 2026)
                  </dt>
                  <dd className="font-mono-num font-semibold text-[#18181B]">
                    {formatUsd(selectedOrder.kraVatUsd)}
                  </dd>
                </div>
                <div className="h-px bg-[#E5E1D8]" />
                <div className="flex justify-between text-sm font-bold text-[#18181B]">
                  <dt>Total Statutory KRA Tax Payable (USD / KES)</dt>
                  <dd className="font-mono-num">
                    {formatUsd(selectedOrder.totalTaxUsd)} (
                    {formatKes(selectedOrder.totalTaxUsd * REFERENCE_FX.KES_PER_USD)})
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="text-xs text-[#64615B]">
              Create a corporate trade order to generate a KRA eTIMS / IDF 2026 tax pack.
            </p>
          )}
        </div>
      )}

      <KraEtimsInvoiceModal
        order={previewInvoiceOrder}
        buyerLegalName={currentBusiness.legalName}
        buyerKraPin={currentBusiness.taxId}
        onClose={() => setPreviewInvoiceOrder(null)}
      />
    </div>
  );
};