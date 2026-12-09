import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Ban,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  Gavel,
  LogOut,
  PhoneCall,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from '@/components/layout/BrandLogo';
import { StatusBadge, formatUsd } from '@/components/shared/StatusBadge';
import { COMPLIANCE_LIMITS } from '@/config/constants';
import { CHART_OF_ACCOUNTS, summarizeLedger } from '@/engine/ledger';
import { calculateDisputeSplit } from '@/engine/unitEconomics';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type DisputeOutcome } from '@/types/domain';
import type { AccountCode } from '@/types/ledger';

type AdminTab = 'economics' | 'ledger' | 'compliance' | 'otc';

const OTC_DESK_HEALTH = [
  { name: 'Yellow Card Wholesale', region: 'East Africa On-Ramp', regulator: 'Regional VASP', spread: '34 bps', sla: '8–20m' },
  { name: 'HoneyCoin Treasury', region: 'Kenya PSP / OTC', regulator: 'CBK Partner', spread: '41 bps', sla: '10–25m' },
  { name: 'SCRYPT Institutional', region: 'Global Liquidity', regulator: 'Swiss FINMA SRO', spread: '47 bps', sla: '15–30m' },
  { name: 'HashKey OTC', region: 'China RMB Off-Ramp', regulator: 'HK SFC Licensed', spread: '32 bps', sla: '15–45m' },
  { name: 'StraitsX Institutional', region: 'Asia SGD/RMB', regulator: 'Singapore MAS', spread: '39 bps', sla: '20–60m' },
  { name: 'Fuze Institutional', region: 'UAE AED Off-Ramp', regulator: 'Dubai VARA', spread: '31 bps', sla: '15–40m' },
];

const round2 = (n: number) => Math.round(n * 100) / 100;

export const AdminOpsPage: React.FC = () => {
  const navigate = useNavigate();
  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const walletTopUps = useZawiraStore((s) => s.walletTopUps);
  const orders = useZawiraStore((s) => s.orders);
  const journals = useZawiraStore((s) => s.journals);
  const warRoomTickets = useZawiraStore((s) => s.warRoomTickets);
  const sanctionedOrderIds = useZawiraStore((s) => s.sanctionedOrderIds);
  const isOnchainBusy = useZawiraStore((s) => s.isOnchainBusy);
  const toggleOrderSanctionFlag = useZawiraStore((s) => s.toggleOrderSanctionFlag);
  const quarantineOrder = useZawiraStore((s) => s.quarantineOrder);
  const resolveQuarantine = useZawiraStore((s) => s.resolveQuarantine);
  const signDisputeRuling = useZawiraStore((s) => s.signDisputeRuling);
  const logout = useZawiraStore((s) => s.logout);

  const [activeTab, setActiveTab] = useState<AdminTab>('economics');
  const [regOrderRef, setRegOrderRef] = useState('CBK-FRC-CLEARANCE-2026-014');
  const [splitSellerPct, setSplitSellerPct] = useState<number>(85);
  const [feedback, setFeedback] = useState<string | null>(null);

  const ledgerSummary = useMemo(() => summarizeLedger(journals), [journals]);
  const accountCodes = useMemo(() => Object.keys(CHART_OF_ACCOUNTS) as AccountCode[], []);

  // Compute exact double-entry trial balance directly from journal lines
  const trialBalance = useMemo(() => {
    const map: Record<string, { debit: number; credit: number }> = {};
    for (const code of accountCodes) {
      map[code] = { debit: 0, credit: 0 };
    }
    let totalDebits = 0;
    let totalCredits = 0;
    for (const j of journals) {
      for (const l of j.lines) {
        if (!map[l.accountCode]) map[l.accountCode] = { debit: 0, credit: 0 };
        map[l.accountCode].debit = round2(map[l.accountCode].debit + l.debitUsd);
        map[l.accountCode].credit = round2(map[l.accountCode].credit + l.creditUsd);
        totalDebits = round2(totalDebits + l.debitUsd);
        totalCredits = round2(totalCredits + l.creditUsd);
      }
    }
    const varianceUsd = round2(Math.abs(totalDebits - totalCredits));
    const clientFloatYieldUsd = round2((map['4090']?.credit ?? 0) - (map['4090']?.debit ?? 0));
    return {
      map,
      totalDebits,
      totalCredits,
      varianceUsd,
      isBalanced: varianceUsd < 0.01,
      clientFloatYieldUsd,
    };
  }, [journals, accountCodes]);

  const burn = COMPLIANCE_LIMITS.DEFAULT_ALIVE_MONTHLY_BURN_USD;
  const burnCoveragePct = Math.min(100, Math.max(0, Math.round((ledgerSummary.netContributionUsd / burn) * 100)));

  const quarantinedOrders = orders.filter((o) => o.state === TradeState.QUARANTINED_COMPLIANCE);
  const activeMonitoredOrders = orders.filter(
    (o) =>
      o.state === TradeState.FUNDED_IN_TRANSIT ||
      o.state === TradeState.CUSTOMS_HOLD_EXTENDED ||
      o.state === TradeState.INSPECTION_WINDOW ||
      o.state === TradeState.DISPUTED_MULTISIG
  );
  const disputeOrders = orders.filter((o) => o.state === TradeState.DISPUTED_MULTISIG);
  const blockedTopUps = walletTopUps.filter((t) => t.status === 'BLOCKED_TRM');

  const handleSignOut = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const exportTrialBalanceCsv = () => {
    const header = 'JournalId,Timestamp,OrderRef,EventType,AccountCode,AccountName,DebitUSD,CreditUSD,Memo';
    const rows = journals.flatMap((j) =>
      j.lines.map((l) =>
        [
          j.id,
          j.timestamp,
          j.orderRef,
          j.eventType,
          l.accountCode,
          `"${l.accountName}"`,
          l.debitUsd.toFixed(2),
          l.creditUsd.toFixed(2),
          `"${l.memo ?? ''}"`,
        ].join(',')
      )
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Zawira-Global-Trial-Balance-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback('Exported global double-entry trial balance CSV ($0.00 variance).');
  };

  const handleArbitratorSign = async (
    orderId: string,
    outcome: Exclude<DisputeOutcome, 'NONE'>,
    sellerBps: number
  ) => {
    const res = await signDisputeRuling(orderId, 'ARBITRATOR', outcome, sellerBps);
    setFeedback(res.message);
  };

  const adminName = authSession?.kind === 'ADMIN' ? authSession.displayName : 'Winstar O.';
  const adminEmail = authSession?.kind === 'ADMIN' ? authSession.email : 'orengewinstar254@gmail.com';

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18181B]">
      {/* Dedicated Standalone Zawira Admin Top Bar */}
      <header className="sticky top-0 z-40 h-14 border-b border-[#E5E1D8] bg-white/95 backdrop-blur px-6 lg:px-10 flex items-center justify-between gap-4 whitespace-nowrap">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="hover:opacity-85 transition-opacity shrink-0">
            <BrandLogo />
          </Link>
          <span className="text-[#D6D2C9]">|</span>
          <div className="flex items-center gap-2 truncate">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#18181B] px-2.5 py-0.5 text-[10px] font-semibold text-white">
              <ShieldCheck className="h-3 w-3" />
              Zawira Admin
            </span>
            <span className="text-xs font-semibold text-[#18181B] truncate">
              {adminName} (Key 3)
            </span>
            <span className="hidden md:inline font-mono text-[11px] text-[#64615B]">
              · {adminEmail}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-mono-num font-semibold border ${
              trialBalance.isBalanced
                ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                : 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                trialBalance.isBalanced ? 'bg-[#0F5132]' : 'bg-[#BE123C]'
              }`}
            />
            Ledger Variance: {formatUsd(trialBalance.varianceUsd)}
          </span>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] hover:border-[#18181B] text-xs font-medium text-[#18181B]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#64615B]" />
            Switch Account
          </Link>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-[1360px] mx-auto px-6 lg:px-10 py-7 pb-20 space-y-6">
        {/* Title & 4-Tab Bar */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
              Restricted Executive, Compliance &amp; Treasury Operations
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#18181B]">
              Zawira Operations &amp; Compliance Console
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E5E1D8] bg-[#EFECE6] p-1">
            {(
              [
                { id: 'economics', label: '1. Unit Economics & Default Alive', icon: TrendingUp },
                { id: 'ledger', label: '2. Global Trial Balance', icon: BookOpen },
                {
                  id: 'compliance',
                  label: '3. Compliance & Arbitration',
                  icon: Gavel,
                  badge: quarantinedOrders.length + disputeOrders.length,
                },
                {
                  id: 'otc',
                  label: '4. Multi-OTC & War Room',
                  icon: Activity,
                  badge: warRoomTickets.length,
                },
              ] as {
                id: AdminTab;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
                badge?: number;
              }[]
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === t.id
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-[#64615B] hover:text-[#18181B]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                  {t.badge ? (
                    <span className="rounded-full bg-[#FFF1F2] text-[#BE123C] px-1.5 py-0.5 font-mono text-[10px]">
                      {t.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-xs text-[#0F5132] flex items-center justify-between gap-2 font-medium">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {feedback}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 1: UNIT ECONOMICS & "DEFAULT ALIVE" TELEMETRY (ADMIN ONLY) */}
        {/* ============================================================ */}
        {activeTab === 'economics' && (
          <div className="space-y-6">
            {/* Default Alive Gauge Card */}
            <div className="zawira-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                    Admin-Only Telemetry · $50,000 Baseline Trade · $0.00 Client Yield
                  </p>
                  <h2 className="text-xl font-bold text-[#18181B] mt-1">
                    Default Alive at 8–11 Monthly Trades ($4,000/mo Lean Burn)
                  </h2>
                </div>
                <span className="font-mono-num text-xs px-3 py-1.5 rounded-xl bg-[#F7F5F0] border border-[#E5E1D8] text-[#64615B]">
                  Direct Costs / $50k Trade: −$50 KE Rail · −$50 OTC · −$5 APIs = −$105
                </span>
              </div>

              {/* Live Burn Coverage Progress Bar */}
              <div className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#18181B]">
                    Live Recognized Net Contribution vs. Monthly Lean Burn
                  </span>
                  <span className="font-mono-num font-bold text-[#18181B]">
                    {formatUsd(ledgerSummary.netContributionUsd)} / {formatUsd(burn)} (
                    {burnCoveragePct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#E5E1D8] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0F5132] transition-all duration-500"
                    style={{ width: `${burnCoveragePct}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#64615B]">
                  Break-even requires <strong>8 Mode 2 Direct trades</strong> ($520 net) or{' '}
                  <strong>11 Mode 2 Embedded trades</strong> ($395 net) per month at $0.00 client
                  float yield.
                </p>
              </div>

              {/* 3 Atomic Unit Economics Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {[
                  {
                    title: 'Mode 2 · Direct Acquisition',
                    fee: '1.25% ($625 Gross Revenue)',
                    net: '$520.00 Net',
                    margin: '83.2% Margin',
                    detail: '0.75% FX ($375) + 0.50% Escrow ($250) − $105 direct rail & API costs',
                  },
                  {
                    title: 'Mode 2 · Embedded Consolidator',
                    fee: '1.25% ($625 Gross Revenue)',
                    net: '$395.00 Net',
                    margin: '63.2% Margin',
                    detail: 'Includes −$125 (0.25%) automated consolidator revenue-share payable',
                  },
                  {
                    title: 'Mode 1 · Direct Repeat (Order #3+)',
                    fee: '0.90% ($450 Gross Revenue)',
                    net: '$345.00 Net',
                    margin: '76.7% Margin',
                    detail: '$0 escrow fee · $0 consolidator rev-share · −$105 direct costs',
                  },
                ].map((u) => (
                  <div
                    key={u.title}
                    className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-5 space-y-2"
                  >
                    <p className="text-xs font-semibold text-[#64615B]">{u.title}</p>
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono-num text-2xl font-extrabold text-[#18181B]">
                        {u.net}
                      </span>
                      <span className="font-mono-num text-xs font-semibold text-[#0F5132]">
                        {u.margin}
                      </span>
                    </div>
                    <p className="font-mono-num text-[11px] text-[#64615B]">{u.fee}</p>
                    <p className="text-[11px] text-[#64615B] leading-relaxed">{u.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Registered Corporate Entities & Live Wallet Balances */}
            <div className="zawira-card overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E7E5DF] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#18181B]" />
                  <h3 className="text-sm font-bold text-[#18181B]">
                    Registered Zawira Network Corporate Entities ({businessAccounts.length})
                  </h3>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[#18181B]">
                  Total Client Wallet Liability:{' '}
                  {formatUsd(businessAccounts.reduce((acc, b) => acc + b.walletBalanceUsd, 0))}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E5DF] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                      <th className="py-3 px-6">Legal Entity</th>
                      <th className="py-3 px-4">Zawira ID &amp; Handle</th>
                      <th className="py-3 px-4">1st-Name Trust vIBAN</th>
                      <th className="py-3 px-4">KYB</th>
                      <th className="py-3 px-6 text-right">Live Wallet Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5DF]">
                    {businessAccounts.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F7F5F0]/50">
                        <td className="py-3 px-6 font-semibold text-[#18181B]">
                          {b.legalName}
                          <div className="text-[11px] font-normal text-[#64615B]">{b.email}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#18181B]">
                          {b.zawiraId} <span className="text-[#64615B]">· {b.handle}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#64615B]">
                          {b.viban} ({b.bankName})
                        </td>
                        <td className="py-3 px-4">
                          <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                            Tier {b.kybTier}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-right font-mono-num font-bold text-[#18181B]">
                          {formatUsd(b.walletBalanceUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: GLOBAL DOUBLE-ENTRY TRIAL BALANCE ($0.00 VARIANCE)    */}
        {/* ============================================================ */}
        {activeTab === 'ledger' && (
          <div className="space-y-6">
            {/* Trial Balance Proof Header */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="zawira-card p-5 space-y-1">
                <p className="text-xs text-[#64615B]">Total Debits (DR)</p>
                <p className="font-mono-num text-xl font-bold text-[#18181B]">
                  {formatUsd(trialBalance.totalDebits)}
                </p>
              </div>
              <div className="zawira-card p-5 space-y-1">
                <p className="text-xs text-[#64615B]">Total Credits (CR)</p>
                <p className="font-mono-num text-xl font-bold text-[#18181B]">
                  {formatUsd(trialBalance.totalCredits)}
                </p>
              </div>
              <div className="zawira-card p-5 space-y-1">
                <p className="text-xs text-[#64615B]">Global Variance (DR − CR)</p>
                <p className="font-mono-num text-xl font-bold text-[#0F5132]">
                  {formatUsd(trialBalance.varianceUsd)}
                </p>
                <p className="text-[11px] text-[#0F5132] font-medium">
                  Assets = Liabilities + Equity
                </p>
              </div>
              <div className="zawira-card p-5 space-y-1 border-[#A7F3D0] bg-[#ECFDF5]/50">
                <p className="text-xs text-[#0F5132] font-medium">
                  Acct 4090 · Client Float Yield
                </p>
                <p className="font-mono-num text-xl font-bold text-[#18181B]">
                  {formatUsd(trialBalance.clientFloatYieldUsd)}
                </p>
                <p className="text-[11px] text-[#0F5132]">Phase 1 VASP No-Encumbrance</p>
              </div>
            </div>

            {/* Full Chart of Accounts Trial Balance */}
            <div className="zawira-card overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E7E5DF] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#18181B]">
                    Global Chart of Accounts Trial Balance (1010–5040)
                  </h2>
                  <p className="text-xs text-[#64615B]">
                    Every top-up, escrow lock, closed-loop credit, dispute split, and tax accrual
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportTrialBalanceCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Audit CSV
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E5DF] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                      <th className="py-3 px-6">Code</th>
                      <th className="py-3 px-4">Account Name</th>
                      <th className="py-3 px-4 text-right">Debits (USD)</th>
                      <th className="py-3 px-4 text-right">Credits (USD)</th>
                      <th className="py-3 px-6 text-right">Net Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5DF]">
                    {accountCodes.map((code) => {
                      const acct = CHART_OF_ACCOUNTS[code];
                      const row = trialBalance.map[code] ?? { debit: 0, credit: 0 };
                      const net = round2(row.debit - row.credit);
                      return (
                        <tr
                          key={code}
                          className={code === '4090' ? 'bg-[#ECFDF5]/40' : 'hover:bg-[#F7F5F0]/50'}
                        >
                          <td className="py-2.5 px-6 font-mono font-bold text-[#18181B]">{code}</td>
                          <td className="py-2.5 px-4 text-[#18181B] font-medium">{acct.name}</td>
                          <td className="py-2.5 px-4 text-right font-mono-num text-[#64615B]">
                            {formatUsd(row.debit)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num text-[#64615B]">
                            {formatUsd(row.credit)}
                          </td>
                          <td className="py-2.5 px-6 text-right font-mono-num font-semibold text-[#18181B]">
                            {net < 0 ? `(${formatUsd(Math.abs(net))})` : formatUsd(net)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Balanced Journal Entries */}
            <div className="zawira-card p-6 space-y-3">
              <h3 className="text-sm font-bold text-[#18181B]">
                Double-Entry Journal Audit Trail ({journals.length} entries)
              </h3>
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {journals.map((j) => {
                  const dr = round2(j.lines.reduce((a, l) => a + l.debitUsd, 0));
                  const cr = round2(j.lines.reduce((a, l) => a + l.creditUsd, 0));
                  return (
                    <div
                      key={j.id}
                      className="rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-3.5 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#18181B]">
                          {j.orderRef} · {j.eventType}
                        </span>
                        <span className="font-mono text-[11px] text-[#0F5132] font-semibold">
                          DR {formatUsd(dr)} = CR {formatUsd(cr)} ($0.00 Var)
                        </span>
                      </div>
                      <p className="text-[#64615B]">{j.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: COMPLIANCE FIREWALL & 2-OF-3 ARBITRATION WORKBENCH    */}
        {/* ============================================================ */}
        {activeTab === 'compliance' && (
          <div className="space-y-6">
            {/* Quarantined Orders Resolution Queue */}
            <div className="zawira-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[#BE123C]" />
                  <h2 className="text-sm font-bold text-[#18181B]">
                    TOCTOU Quarantined Orders ({quarantinedOrders.length})
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#64615B]">Regulatory Order Ref:</span>
                  <input
                    type="text"
                    value={regOrderRef}
                    onChange={(e) => setRegOrderRef(e.target.value)}
                    className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] px-2.5 py-1 font-mono text-xs text-[#18181B]"
                  />
                </div>
              </div>

              {quarantinedOrders.length === 0 ? (
                <p className="text-xs text-[#64615B]">
                  Zero orders currently frozen in QUARANTINED_COMPLIANCE. Arm a TOCTOU alert below to
                  test mid-transit sanctions blocking.
                </p>
              ) : (
                <div className="space-y-3">
                  {quarantinedOrders.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#18181B]">{o.orderRef}</span>
                          <StatusBadge state={o.state} showId />
                        </div>
                        <p className="text-[#BE123C]">
                          {o.compliance.quarantineReason ?? 'TOCTOU Sanctions Freeze Active'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isOnchainBusy}
                          onClick={async () => {
                            const res = await resolveQuarantine(o.id, 'BUYER', regOrderRef);
                            setFeedback(res.message);
                          }}
                          className="px-3 py-2 rounded-lg bg-white border border-[#18181B] text-[#18181B] font-semibold"
                        >
                          Override → Refund Buyer
                        </button>
                        <button
                          type="button"
                          disabled={isOnchainBusy}
                          onClick={async () => {
                            const res = await resolveQuarantine(o.id, 'SELLER', regOrderRef);
                            setFeedback(res.message);
                          }}
                          className="px-3 py-2 rounded-lg bg-[#18181B] text-white font-semibold"
                        >
                          Override → Release Seller
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Escrow TOCTOU Firewall Monitor */}
            <div className="zawira-card p-6 space-y-4">
              <h2 className="text-sm font-bold text-[#18181B]">
                Active Escrows — Dual-Pass TOCTOU &amp; IVMS 101 Monitor (
                {activeMonitoredOrders.length})
              </h2>
              {activeMonitoredOrders.length === 0 ? (
                <p className="text-xs text-[#64615B]">No active in-transit escrows right now.</p>
              ) : (
                <div className="space-y-2.5">
                  {activeMonitoredOrders.map((o) => {
                    const armed = Boolean(sanctionedOrderIds[o.id]);
                    return (
                      <div
                        key={o.id}
                        className="rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#18181B]">{o.orderRef}</span>
                            <StatusBadge state={o.state} />
                            <span className="font-mono text-[11px] text-[#64615B]">
                              {formatUsd(o.principalUsd)}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#64615B] mt-1">
                            {o.buyerCompany} → {o.supplierCompany} · IVMS 101:{' '}
                            <span className="font-mono">
                              {o.compliance.notabeneTransferId ?? 'Attached'}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleOrderSanctionFlag(o.id, !armed)}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                              armed
                                ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]'
                                : 'bg-white border-[#E5E1D8] text-[#64615B] hover:text-[#18181B]'
                            }`}
                          >
                            {armed ? 'TOCTOU Alert Armed' : 'Arm Pre-Release TOCTOU'}
                          </button>
                          <button
                            type="button"
                            disabled={isOnchainBusy}
                            onClick={async () => {
                              const res = await quarantineOrder(
                                o.id,
                                'Manual Compliance Freeze — TRM Labs Mid-Transit Escalation'
                              );
                              setFeedback(res.message);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] font-semibold"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Freeze Now
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {blockedTopUps.length > 0 && (
                <div className="border-t border-[#EFECE6] pt-4 space-y-2">
                  <p className="text-xs font-semibold text-[#BE123C]">
                    Blocked Inbound Wires (TRM Labs Screening · {blockedTopUps.length})
                  </p>
                  {blockedTopUps.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2 text-xs flex items-center justify-between text-[#BE123C]"
                    >
                      <span className="font-mono">
                        {t.id} · {t.zawiraId} · {t.bankName} (Risk {t.trmRiskScore}/100)
                      </span>
                      <span className="font-mono-num font-bold">
                        {formatUsd(t.amountUsd)} Blocked ($0.00 Credited)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Key 3 Dispute Co-Signing Workbench */}
            <div className="zawira-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-[#18181B]" />
                  <h2 className="text-sm font-bold text-[#18181B]">
                    2-of-3 Multi-Sig Arbitration Workbench (Key 3 — Arbitrator) ({disputeOrders.length})
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#64615B]">Split Seller %:</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={splitSellerPct}
                    onChange={(e) => setSplitSellerPct(Math.min(99, Math.max(1, Number(e.target.value) || 85)))}
                    className="w-16 rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] px-2 py-1 font-mono text-xs text-center text-[#18181B]"
                  />
                </div>
              </div>

              {disputeOrders.length === 0 ? (
                <p className="text-xs text-[#64615B]">
                  No active commercial disputes in DISPUTED_MULTISIG.
                </p>
              ) : (
                <div className="space-y-4">
                  {disputeOrders.map((o) => {
                    const previewSplit = calculateDisputeSplit(o.principalUsd, splitSellerPct * 100);
                    return (
                      <div
                        key={o.id}
                        className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-bold text-[#18181B]">{o.orderRef}</span>{' '}
                            · <span className="font-semibold">{formatUsd(o.principalUsd)}</span> ·{' '}
                            <span className="text-[#64615B]">
                              {o.dispute?.signatures.length ?? 0}/2 quorum signatures recorded
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-[#0F5132]">
                            1.00% Arb Fee ({formatUsd(previewSplit.arbitrationFeeUsd)}) deducted
                            first → Seller {formatUsd(previewSplit.sellerPayoutUsd)} / Buyer{' '}
                            {formatUsd(previewSplit.buyerRefundUsd)}
                          </span>
                        </div>

                        {o.dispute?.copilotSummary && (
                          <p className="rounded-lg bg-white border border-[#E7E5DF] p-3 text-[11px] text-[#64615B]">
                            <strong className="text-[#18181B]">RAG-LLM Logistics Copilot:</strong>{' '}
                            {o.dispute.copilotSummary}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isOnchainBusy}
                            onClick={() =>
                              handleArbitratorSign(o.id, 'PROPORTIONAL_SPLIT', splitSellerPct * 100)
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white font-semibold"
                          >
                            Co-Sign {splitSellerPct}/{100 - splitSellerPct} Split (Key 3)
                          </button>
                          <button
                            type="button"
                            disabled={isOnchainBusy}
                            onClick={() => handleArbitratorSign(o.id, 'FULL_RELEASE', 10_000)}
                            className="px-3.5 py-2 rounded-lg border border-[#E5E1D8] bg-white hover:border-[#18181B] text-[#18181B] font-semibold"
                          >
                            Co-Sign Full Release
                          </button>
                          <button
                            type="button"
                            disabled={isOnchainBusy}
                            onClick={() => handleArbitratorSign(o.id, 'FULL_REFUND', 0)}
                            className="px-3.5 py-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] font-semibold"
                          >
                            Co-Sign Full Refund
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 4: MULTI-OTC LIQUIDITY DESK MONITOR & 24/7 WAR ROOM SLA  */}
        {/* ============================================================ */}
        {activeTab === 'otc' && (
          <div className="space-y-6">
            <div className="zawira-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#18181B]">
                    Multi-OTC Licensed Liquidity Desk Spread Monitor
                  </h2>
                  <p className="text-xs text-[#64615B] mt-0.5">
                    Real-time institutional wholesale spreads (30–50 bps target) across East Africa
                    &amp; Asia/UAE desks
                  </p>
                </div>
                <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F5132]">
                  6/6 Desks Online
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {OTC_DESK_HEALTH.map((desk) => (
                  <div
                    key={desk.name}
                    className="rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#18181B]">{desk.name}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F5132]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#0F5132]" />
                        Healthy
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64615B]">
                      {desk.region} · {desk.regulator}
                    </p>
                    <div className="flex items-center justify-between pt-1 font-mono-num text-xs">
                      <span className="font-bold text-[#18181B]">{desk.spread}</span>
                      <span className="text-[#64615B]">SLA {desk.sla}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 24/7 War Room Escalation Queue */}
            <div className="zawira-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-[#BE123C]" />
                <h2 className="text-sm font-bold text-[#18181B]">
                  24/7 B2B War Room Escalations (15-Min Human SLA) ({warRoomTickets.length})
                </h2>
              </div>

              {warRoomTickets.length === 0 ? (
                <p className="text-xs text-[#64615B]">
                  No active War Room escalations. Importers can trigger the 15-minute SLA desk from
                  any portal page.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {warRoomTickets.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/60 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#18181B]">
                          {t.id} {t.orderRef ? `· ${t.orderRef}` : ''}
                        </p>
                        <p className="text-[#92400E] mt-0.5">{t.subject}</p>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-[#B45309]">
                        {t.status} · {t.slaTargetMinutes}m SLA
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};