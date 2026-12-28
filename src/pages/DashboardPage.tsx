import React, { useMemo, useState } from 'react';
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
  Landmark,
  Clock,
  CheckCircle2,
  Award,
  ArrowRight,
} from 'lucide-react';
import { REFERENCE_FX } from '@/config/constants';
import { CashOutDrawer } from '@/components/shared/CashOutDrawer';
import {
  StatusBadge,
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { computeApexTradeScore, useTradeScoreStore } from '@/engine/tradeScore';
import { useOperationsStore } from '@/store/useOperationsStore';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type TradeOrder } from '@/types/domain';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [cashOutOpen, setCashOutOpen] = useState(false);

  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const orders = useZawiraStore((s) => s.orders);
  const walletTopUps = useZawiraStore((s) => s.walletTopUps);
  const kybProfile = useZawiraStore((s) => s.kybProfile);
  const setSelectedOrderId = useZawiraStore((s) => s.setSelectedOrderId);

  const idleTrustDays = useOperationsStore((s) => s.idleTrustDays);
  const executeDay14AutoSweep = useOperationsStore((s) => s.executeDay14AutoSweep);
  const boostToPrimeActive = useTradeScoreStore((s) => s.boostToPrimeActive);

  const currentBusiness =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  const tradeScore = useMemo(() => {
    if (!currentBusiness) return null;
    return computeApexTradeScore({
      business: currentBusiness,
      orders,
      topUps: walletTopUps,
      boostToPrime: boostToPrimeActive,
    });
  }, [currentBusiness, orders, walletTopUps, boostToPrimeActive]);

  if (!currentBusiness) return null;

  const isOutgoingForMe = (o: TradeOrder) => {
    const buyer = o.buyerCompany.toLowerCase();
    const me = currentBusiness.legalName.toLowerCase();
    if (buyer === me) return true;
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
  const hasIdleBalance = currentBusiness.walletBalanceUsd > 0;
  const showDay11Warning = hasIdleBalance && idleTrustDays >= 11 && idleTrustDays < 14;
  const showDay14Done = !hasIdleBalance && idleTrustDays === 14;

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
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#18181B]">
            {currentBusiness.legalName}
          </h1>
          <p className="text-xs text-[#57534E] mt-1">
            {currentBusiness.bankName} · KYB Tier {currentBusiness.kybTier} Verified Corporate
            Entity
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/app/fund-wallet"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#FFFFFF] hover:bg-[#EFECE6] text-[#18181B] border border-[#D8D2C6] transition-colors whitespace-nowrap"
          >
            <Wallet className="h-4 w-4 text-[#52525B]" />
            + Add Funds
          </Link>
          <button
            type="button"
            onClick={() => setCashOutOpen(true)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#FFFFFF] hover:bg-[#EFECE6] text-[#18181B] border border-[#D8D2C6] transition-colors whitespace-nowrap"
          >
            <Landmark className="h-4 w-4 text-[#0F5132]" />
            Withdraw / Cash Out
          </button>
          <Link
            to="/app/orders/new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-[#18181B] hover:bg-[#27272A] text-white transition-colors whitespace-nowrap"
          >
            <PlusCircle className="h-4 w-4" />
            Send / New Order
          </Link>
        </div>
      </div>

      {/* Guardrail 1: Day 11 Amber CFO Warning Banner */}
      {showDay11Warning && (
        <div className="rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#18181B]">
                72 hours remaining before automated T+14 sweep to {currentBusiness.bankName} · Legal
                Notice No. 134 Part XI
              </p>
              <p className="text-[11px] text-[#92400E] mt-0.5">
                Kenya VASP Regulations (Regs 101–107) mandate zero indefinite idle balances in
                Phase 1 segregated trust sub-accounts. Allocate to a trade order or cash out now.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCashOutOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#FDE68A] text-[#18181B] font-medium hover:bg-[#FAF9F6]"
            >
              Withdraw Now
            </button>
            <button
              type="button"
              onClick={() => executeDay14AutoSweep()}
              className="px-3 py-1.5 rounded-lg bg-[#18181B] text-white font-medium hover:bg-[#27272A]"
            >
              Run Day 14 Auto-Sweep
            </button>
          </div>
        </div>
      )}

      {/* Guardrail 1: Day 14 Auto-Sweep Completed Confirmation */}
      {showDay14Done && (
        <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#0F5132]">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            T+14 Automated Idle-Trust Sweep Completed: 100% of idle principal returned to{' '}
            <strong>{currentBusiness.bankName}</strong> (OWN_WHITELISTED_BANK · $0.00 ledger
            variance).
          </span>
          <Link to="/app/fund-wallet" className="font-semibold underline shrink-0">
            + Fund Next Trade
          </Link>
        </div>
      )}

      {/* KYB Gate Alert */}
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

      {/* Strictly 3 Airy KPI Cards (Uncluttered Deep Warm Charcoal Figures) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
        <div className="zawira-card p-6 space-y-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#52525B]">Available Balance</p>
            <span className="text-[11px] font-semibold text-[#0F5132] bg-[#ECFDF5] border border-[#A7F3D0] rounded-md px-2 py-0.5 whitespace-nowrap">
              1:1 USD
            </span>
          </div>
          <p className="font-sans tabular-nums text-2xl xl:text-3xl font-bold tracking-tight text-[#18181B]">
            {formatUsd(currentBusiness.walletBalanceUsd)}
          </p>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="font-sans tabular-nums text-xs text-[#57534E]">
              {formatKes(currentBusiness.walletBalanceUsd * REFERENCE_FX.KES_PER_USD)}
            </span>
            <button
              type="button"
              onClick={() => setCashOutOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline"
            >
              Withdraw
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {hasIdleBalance && (
            <div className="pt-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium font-sans tabular-nums border ${
                  idleTrustDays >= 11
                    ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                    : 'bg-[#F7F5F0] text-[#57534E] border-[#E5E1D8]'
                }`}
              >
                <Clock className="h-3 w-3" />
                Idle Trust Sweep: Day {idleTrustDays} of 14
              </span>
            </div>
          )}
        </div>

        <div className="zawira-card p-6 space-y-2">
          <p className="text-xs font-medium text-[#57534E]">Active Escrow Principal Locked</p>
          <p className="font-sans tabular-nums text-2xl xl:text-3xl font-bold tracking-tight text-[#18181B]">
            {formatUsd(lockedPrincipalUsd)}
          </p>
          <p className="font-sans tabular-nums text-xs text-[#57534E]">
            {formatKes(lockedPrincipalUsd * REFERENCE_FX.KES_PER_USD)} · {activeEscrowOrders.length}{' '}
            active {activeEscrowOrders.length === 1 ? 'trade' : 'trades'}
          </p>
        </div>

        <div className="zawira-card p-6 space-y-2">
          <p className="text-xs font-medium text-[#57534E]">Pending Maker-Checker Approvals</p>
          <p className="font-sans tabular-nums text-2xl xl:text-3xl font-bold tracking-tight text-[#18181B]">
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
            <p className="text-[11px] text-[#57534E]">
              Share your Zawira ID or handle to receive instant 0.00% closed-loop B2B transfers.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'viban', label: 'vIBAN', value: currentBusiness.viban, mono: true },
            { key: 'zwr', label: 'Zawira ID', value: currentBusiness.zawiraId, mono: true },
            { key: 'handle', label: 'Handle', value: currentBusiness.handle, mono: false },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleCopy(item.key, item.value)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] hover:border-[#18181B] px-3 py-1.5 text-xs transition-colors"
            >
              <span className="text-[10px] font-semibold uppercase text-[#57534E]">
                {item.label}
              </span>
              <span
                className={`${item.mono ? 'font-mono' : 'font-sans'} font-semibold text-[#18181B]`}
              >
                {item.value}
              </span>
              {copiedKey === item.key ? (
                <Check className="h-3.5 w-3.5 text-[#0F5132]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#57534E]" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Calm Apex Trade Score Progress Strip (Directly Above Trade Blotter) */}
      {tradeScore && (
        <Link
          to="/app/trade-score"
          className="zawira-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:border-[#18181B] transition-colors group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#0F5132] shrink-0">
              <Award className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-sans tabular-nums text-[#18181B] leading-snug">
                <span className="font-semibold">Apex Trade Score: {tradeScore.score} / 850</span>
                <span className="text-[#57534E] mx-1.5">·</span>
                <span className="font-medium text-[#44403C]">
                  {tradeScore.tier === 0
                    ? `Tier 0 (Building Velocity — ${tradeScore.nextTierHint})`
                    : tradeScore.tier === 1
                      ? `Tier 1 (Verified Velocity 50/50 — ${tradeScore.nextTierHint})`
                      : 'Tier 2 (Prime Enterprise — Eligible for Phase 3 20/80 Smart LC)'}
                </span>
              </p>
              <div className="mt-1.5 h-1.5 w-64 max-w-full rounded-full bg-[#EFECE6] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F5132] transition-all duration-500"
                  style={{ width: `${Math.round(((tradeScore.score - 300) / 550) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] group-hover:translate-x-0.5 transition-transform shrink-0">
            View Breakdown
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      )}

      {/* Unified Incoming & Outgoing Corporate Trade & Transfer Blotter */}
      <div className="zawira-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7E5DF] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#18181B]">
              Corporate Trade &amp; Transfer Blotter
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              {myOrders.length} incoming &amp; outgoing orders for {currentBusiness.legalName}
            </p>
          </div>
          <Link
            to="/app/ledger"
            className="text-xs font-medium text-[#57534E] hover:text-[#18181B] transition-colors"
          >
            Statements &amp; KRA eTIMS →
          </Link>
        </div>

        {myOrders.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-semibold text-[#18181B]">
              No corporate trades or transfers yet
            </p>
            <p className="text-xs text-[#57534E] max-w-md mx-auto">
              Fund your 1st-name corporate vIBAN (
              <span className="font-mono text-[#18181B]">{currentBusiness.viban}</span>) at 0.00%
              deposit fee, or share{' '}
              <strong className="font-mono text-[#18181B]">{currentBusiness.zawiraId}</strong> to
              receive instant closed-loop B2B transfers.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                to="/app/fund-wallet"
                className="px-4 py-2 rounded-full bg-[#18181B] text-white text-xs font-medium hover:bg-[#27272A]"
              >
                + Add Funds
              </Link>
              <Link
                to="/app/orders/new"
                className="px-4 py-2 rounded-full border border-[#D6D3CB] bg-white text-[#18181B] text-xs font-medium hover:border-[#18181B]"
              >
                Send / New Order
              </Link>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E5DF] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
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
                                : 'bg-[#F7F5F0] text-[#57534E] border-[#E5E1D8]'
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
                          <span className="font-sans tabular-nums font-bold text-[#18181B]">
                            {o.orderRef}
                          </span>
                        </div>
                        <div className="text-[#18181B] font-medium mt-1">
                          {incoming ? o.buyerCompany : o.supplierCompany}
                        </div>
                        <div className="text-[11px] text-[#57534E]">{o.cargoDescription}</div>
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
                        <div className="text-[11px] text-[#57534E] mt-1">
                          {isClosedLoop
                            ? o.networkBusinessId ?? 'Zawira Network'
                            : o.incoterm.replace(/_/g, ' ')}
                        </div>
                      </td>

                      <td className="py-4 px-4 text-right font-sans tabular-nums">
                        <div className="font-semibold text-[#18181B]">
                          {incoming ? '+' : ''}
                          {formatUsd(o.principalUsd)}
                        </div>
                        <div className="text-[11px] text-[#57534E]">
                          {formatKes(o.totalBuyerKesExclTax)}
                        </div>
                      </td>

                      <td className="py-4 px-4 text-right font-sans tabular-nums">
                        {isClosedLoop ? (
                          <>
                            <div className="font-semibold text-[#0F5132]">
                              {formatUsd(o.principalUsd)} USD
                            </div>
                            <div className="text-[11px] text-[#57534E]">Zawira Wallet Credit</div>
                          </>
                        ) : (
                          <>
                            <div className="font-semibold text-[#18181B]">
                              {formatPayoutFiat(o.supplierPayoutFiat, o.payoutCurrency)}
                            </div>
                            <div className="text-[11px] text-[#57534E]">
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
                            className="px-3 py-1.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white font-medium text-xs"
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
                            className="p-1.5 rounded-lg bg-white hover:bg-[#EFECE6] text-[#57534E] hover:text-[#18181B] border border-[#E5E1D8]"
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

      <CashOutDrawer open={cashOutOpen} onClose={() => setCashOutOpen(false)} />
    </div>
  );
};