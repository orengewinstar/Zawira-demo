import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  ArrowUpRight,
  ArrowDownLeft,
  Globe,
  Scale,
  AlertTriangle,
  Copy,
  Check,
  Wallet,
  Building2,
} from 'lucide-react';
import { REFERENCE_FX } from '@/config/constants';
import {
  StatusBadge,
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type TradeOrder } from '@/types/domain';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const orders = useZawiraStore((s) => s.orders);
  const kybProfile = useZawiraStore((s) => s.kybProfile);
  const setSelectedOrderId = useZawiraStore((s) => s.setSelectedOrderId);

  const currentBusiness =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  if (!currentBusiness) return null;

  const isOutgoingForMe = (o: TradeOrder) => {
    const buyer = o.buyerCompany.toLowerCase();
    const me = currentBusiness.legalName.toLowerCase();
    if (buyer === me) return true;
    // Match seeded Savannah Hardware baseline orders cleanly
    if (currentBusiness.id === 'biz-savannah' && buyer.includes('savannah')) return true;
    return false;
  };

  const isIncomingForMe = (o: TradeOrder) => {
    if (o.networkBusinessId && o.networkBusinessId === currentBusiness.zawiraId) return true;
    if (o.supplierCompany.toLowerCase() === currentBusiness.legalName.toLowerCase()) return true;
    return false;
  };

  const myOrders = orders.filter((o) => isOutgoingForMe(o) || isIncomingForMe(o));

  const activeEscrowOrders = myOrders.filter(
    (o) =>
      o.state === TradeState.FUNDED_IN_TRANSIT ||
      o.state === TradeState.CUSTOMS_HOLD_EXTENDED ||
      o.state === TradeState.INSPECTION_WINDOW ||
      o.state === TradeState.DISPUTED_MULTISIG ||
      o.state === TradeState.QUARANTINED_COMPLIANCE
  );

  const pendingApprovals = myOrders.filter(
    (o) =>
      isOutgoingForMe(o) &&
      o.state === TradeState.CREATED &&
      o.makerChecker.required &&
      (!o.makerChecker.passkeySigned || !o.makerChecker.whatsappConfirmed)
  );

  const lockedPrincipalUsd = activeEscrowOrders.reduce((a, o) => a + o.fundedPrincipalUsd, 0);

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const openOrder = (id: string, route: string) => {
    setSelectedOrderId(id);
    navigate(route);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            {currentBusiness.legalName}
          </h1>
          <p className="text-xs text-[#64615B] mt-1">
            {currentBusiness.bankName} · KYB Tier {currentBusiness.kybTier} Verified Corporate Entity
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/app/fund-wallet"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-[#EFECE6] text-[#18181B] border border-[#E5E1D8] transition-colors"
          >
            <Wallet className="h-3.5 w-3.5" />
            Add Funds
          </Link>
          <Link
            to="/app/orders/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#18181B] hover:bg-[#27272A] text-white transition-colors"
          >
            <PlusCircle className="h-4 w-4" />
            Send / New Order
          </Link>
        </div>
      </div>

      {/* KYB Gate Alert (Shown only if tester drops KYB below Tier 2) */}
      {kybProfile.kybTier < 2 && (
        <div className="rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] px-5 py-3.5 flex items-center justify-between gap-3 text-xs text-[#BE123C]">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            KYB Tier {kybProfile.kybTier} active — order creation and funding deterministically
            revert until Tier 2 passes.
          </span>
          <Link to="/app/onboarding" className="font-semibold underline shrink-0">
            Verify KYB
          </Link>
        </div>
      )}

      {/* Strictly 3 Airy KPI Cards (Deep Warm Charcoal Figures) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* KPI 1: Available Zawira Wallet Balance */}
        <div className="zawira-card p-6 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#64615B]">Available Zawira Wallet Balance</p>
            <span className="text-[10px] font-semibold text-[#0F5132] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">
              1:1 USD
            </span>
          </div>
          <p className="font-mono-num text-3xl font-bold tracking-tight text-[#18181B]">
            {formatUsd(currentBusiness.walletBalanceUsd)}
          </p>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="font-mono-num text-xs text-[#64615B]">
              {formatKes(currentBusiness.walletBalanceUsd * REFERENCE_FX.KES_PER_USD)}
            </span>
            <Link
              to="/app/fund-wallet"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline"
            >
              + Add Funds
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* KPI 2: Active Escrow Principal Locked */}
        <div className="zawira-card p-6 space-y-2">
          <p className="text-xs font-medium text-[#64615B]">Active Escrow Principal Locked</p>
          <p className="font-mono-num text-3xl font-bold tracking-tight text-[#18181B]">
            {formatUsd(lockedPrincipalUsd)}
          </p>
          <p className="font-mono-num text-xs text-[#64615B]">
            {formatKes(lockedPrincipalUsd * REFERENCE_FX.KES_PER_USD)} · {activeEscrowOrders.length}{' '}
            active {activeEscrowOrders.length === 1 ? 'trade' : 'trades'}
          </p>
        </div>

        {/* KPI 3: Pending Maker-Checker Approvals */}
        <div className="zawira-card p-6 space-y-2">
          <p className="text-xs font-medium text-[#64615B]">Pending Maker-Checker Approvals</p>
          <p className="font-mono-num text-3xl font-bold tracking-tight text-[#18181B]">
            {pendingApprovals.length}
          </p>
          <Link
            to="/app/approvals"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] hover:underline"
          >
            Review CFO approval queue
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 1st-Name Corporate vIBAN & Zawira Network ID Copy Strip */}
      <div className="zawira-card px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] flex items-center justify-center text-[#18181B]">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#18181B]">
              1st-Name Corporate vIBAN &amp; Zawira Network Credentials
            </p>
            <p className="text-[11px] text-[#64615B]">
              Share your Zawira ID or handle to receive instant 0.00% closed-loop B2B transfers.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'viban', label: 'vIBAN', value: currentBusiness.viban },
            { key: 'zwr', label: 'Zawira ID', value: currentBusiness.zawiraId },
            { key: 'handle', label: 'Handle', value: currentBusiness.handle },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleCopy(item.key, item.value)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] hover:border-[#18181B] px-3 py-1.5 text-xs transition-colors"
            >
              <span className="text-[10px] font-semibold uppercase text-[#64615B]">
                {item.label}
              </span>
              <span className="font-mono font-semibold text-[#18181B]">{item.value}</span>
              {copiedKey === item.key ? (
                <Check className="h-3.5 w-3.5 text-[#0F5132]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#64615B]" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Unified Incoming & Outgoing Corporate Trade & Transfer Blotter */}
      <div className="zawira-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7E5DF] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#18181B]">
              Corporate Trade &amp; Transfer Blotter
            </h2>
            <p className="text-xs text-[#64615B] mt-0.5">
              {myOrders.length} incoming &amp; outgoing orders for {currentBusiness.legalName}
            </p>
          </div>
          <Link
            to="/app/ledger"
            className="text-xs font-medium text-[#64615B] hover:text-[#18181B] transition-colors"
          >
            Statements &amp; KRA eTIMS →
          </Link>
        </div>

        {myOrders.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-semibold text-[#18181B]">
              No corporate trades or transfers yet
            </p>
            <p className="text-xs text-[#64615B] max-w-md mx-auto">
              Fund your 1st-name corporate vIBAN ({currentBusiness.viban}) at 0.00% deposit fee, or
              share <strong className="font-mono text-[#18181B]">{currentBusiness.zawiraId}</strong>{' '}
              to receive instant closed-loop B2B transfers.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                to="/app/fund-wallet"
                className="px-4 py-2 rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-[#27272A]"
              >
                + Add Funds
              </Link>
              <Link
                to="/app/orders/new"
                className="px-4 py-2 rounded-xl border border-[#E5E1D8] bg-white text-[#18181B] text-xs font-semibold hover:border-[#18181B]"
              >
                Send / New Order
              </Link>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E5DF] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                  <th className="py-3.5 px-6">Direction &amp; Counterparty</th>
                  <th className="py-3.5 px-4">Mode &amp; Rail</th>
                  <th className="py-3.5 px-4 text-right">Principal (USD / KES)</th>
                  <th className="py-3.5 px-4 text-right">Settlement</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5DF]">
                {myOrders.map((o) => {
                  const incoming = isIncomingForMe(o) && !isOutgoingForMe(o);
                  const isClosedLoop = o.counterpartyType === 'ZAWIRA_NETWORK';
                  return (
                    <tr key={o.id} className="hover:bg-[#F7F5F0]/60 transition-colors">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                              incoming
                                ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                                : 'bg-[#F7F5F0] text-[#64615B] border-[#E5E1D8]'
                            }`}
                          >
                            {incoming ? (
                              <>
                                <ArrowDownLeft className="h-3 w-3" /> Incoming
                              </>
                            ) : (
                              <>
                                <ArrowUpRight className="h-3 w-3" /> Outgoing
                              </>
                            )}
                          </span>
                          <span className="font-mono-num font-bold text-[#18181B]">
                            {o.orderRef}
                          </span>
                        </div>
                        <div className="text-[#18181B] font-medium mt-1">
                          {incoming ? o.buyerCompany : o.supplierCompany}
                        </div>
                        <div className="text-[11px] text-[#64615B]">{o.cargoDescription}</div>
                      </td>

                      <td className="py-4 px-4">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F7F5F0] text-[#18181B] border border-[#E5E1D8]">
                          {isClosedLoop
                            ? o.mode === 'MODE_2_ESCROW'
                              ? 'Network Escrow'
                              : 'Network Instant'
                            : o.mode === 'MODE_2_ESCROW'
                              ? 'Mode 2 Escrow'
                              : 'Mode 1 Direct'}
                        </span>
                        <div className="text-[11px] text-[#64615B] mt-1 font-mono-num">
                          {isClosedLoop
                            ? o.networkBusinessId ?? 'Zawira Network'
                            : o.incoterm.replace(/_/g, ' ')}
                        </div>
                      </td>

                      <td className="py-4 px-4 text-right font-mono-num">
                        <div className="font-semibold text-[#18181B]">
                          {incoming ? '+' : ''}
                          {formatUsd(o.principalUsd)}
                        </div>
                        <div className="text-[11px] text-[#64615B]">
                          {formatKes(o.totalBuyerKesExclTax)}
                        </div>
                      </td>

                      <td className="py-4 px-4 text-right font-mono-num">
                        {isClosedLoop ? (
                          <>
                            <div className="font-semibold text-[#0F5132]">
                              {formatUsd(o.principalUsd)} USD
                            </div>
                            <div className="text-[11px] text-[#64615B]">Zawira Wallet Credit</div>
                          </>
                        ) : (
                          <>
                            <div className="font-semibold text-[#18181B]">
                              {formatPayoutFiat(o.supplierPayoutFiat, o.payoutCurrency)}
                            </div>
                            <div className="text-[11px] text-[#64615B]">
                              {o.rfq.winningAsiaUaeDesk}
                            </div>
                          </>
                        )}
                      </td>

                      <td className="py-4 px-4">
                        <StatusBadge state={o.state} showId />
                      </td>

                      <td className="py-4 px-6 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openOrder(o.id, `/app/orders/${o.id}`)}
                            className="px-3 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white font-medium text-xs"
                          >
                            Open
                          </button>
                          {o.state === TradeState.DISPUTED_MULTISIG && (
                            <button
                              type="button"
                              onClick={() => openOrder(o.id, `/app/disputes/${o.id}`)}
                              className="p-1.5 rounded-lg bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]"
                              title="Open 2-of-3 Dispute Room"
                            >
                              <Scale className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openOrder(o.id, `/verify/${o.id}`)}
                            className="p-1.5 rounded-lg bg-white hover:bg-[#EFECE6] text-[#64615B] hover:text-[#18181B] border border-[#E5E1D8]"
                            title="Open Supplier Trust Link"
                          >
                            <Globe className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};