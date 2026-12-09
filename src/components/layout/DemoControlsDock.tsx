import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sliders,
  ChevronDown,
  ChevronUp,
  Coins,
  Clock,
  Play,
  RotateCcw,
  Wallet,
  ExternalLink,
} from 'lucide-react';
import { CONTRACT_ADDRESSES, getExplorerAddressUrl } from '@/config/contracts';
import { formatUsd } from '@/components/shared/StatusBadge';
import { runDemoScenario, type DemoScenarioId } from '@/store/scenarioRunner';
import { useZawiraStore } from '@/store/useZawiraStore';
import type { ActorRole } from '@/types/domain';

const ROLES: { id: ActorRole; label: string; route?: string }[] = [
  { id: 'ACCOUNTANT', label: 'Accountant (Maker)', route: '/app/orders/new' },
  { id: 'CFO', label: 'CFO (Checker)', route: '/app/dashboard' },
  { id: 'CONSOLIDATOR', label: 'GZ Consolidator', route: '/consolidator' },
  { id: 'CLEARING_AGENT', label: 'MBA Clearing', route: '/consolidator' },
  { id: 'SUPPLIER', label: 'Supplier Link' },
  { id: 'ARBITRATOR', label: 'Arbitrator / Ops', route: '/admin' },
];

const SCENARIOS: { id: DemoScenarioId; label: string; tag: string }[] = [
  { id: 'MODE_2_FOB_HAPPY', label: '1. Mode 2 FOB Escrow', tag: '1.25%' },
  { id: 'MODE_1_DIRECT_HAPPY', label: '2. Mode 1 Direct Repeat', tag: '0.90%' },
  { id: 'DAP_DISPUTE_85_15', label: '3. DAP Dispute 85/15', tag: '1% Arb' },
  { id: 'CUSTOMS_HOLD_TIMEOUT_REFUND', label: '4. Customs Hold + Refund', tag: '+30d' },
  { id: 'TOCTOU_SANCTIONS_QUARANTINE', label: '5. TOCTOU Quarantine', tag: 'TRM #2' },
  { id: 'FAILED_PAYMENT_AND_GUARDS', label: '6. Failed Bank / Guards', tag: '$0 Move' },
];

export const DemoControlsDock: React.FC = () => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const authSession = useZawiraStore((s) => s.authSession);
  const quickLoginBusiness = useZawiraStore((s) => s.quickLoginBusiness);
  const activeRole = useZawiraStore((s) => s.activeRole);
  const setActiveRole = useZawiraStore((s) => s.setActiveRole);
  const selectedOrderId = useZawiraStore((s) => s.selectedOrderId);
  const orders = useZawiraStore((s) => s.orders);
  const signerMode = useZawiraStore((s) => s.signerMode);
  const walletAddress = useZawiraStore((s) => s.walletAddress);
  const demoUsdcBalanceUsd = useZawiraStore((s) => s.demoUsdcBalanceUsd);
  const isOnchainBusy = useZawiraStore((s) => s.isOnchainBusy);
  const virtualTimeOffsetMs = useZawiraStore((s) => s.virtualTimeOffsetMs);
  const connectWallet = useZawiraStore((s) => s.connectWallet);
  const switchToSimulatedMode = useZawiraStore((s) => s.switchToSimulatedMode);
  const mintDemoUsdc = useZawiraStore((s) => s.mintDemoUsdc);
  const fastForwardTime = useZawiraStore((s) => s.fastForwardTime);
  const resetDemo = useZawiraStore((s) => s.resetDemo);
  const setBannerMessage = useZawiraStore((s) => s.setBannerMessage);

  const activeOrder = orders.find((o) => o.id === selectedOrderId) ?? orders[0];
  const offsetHours = Math.round(virtualTimeOffsetMs / 3_600_000);

  const ensureBusinessSession = () => {
    if (authSession?.kind !== 'BUSINESS') {
      quickLoginBusiness('biz-savannah');
    }
  };

  const handleRoleSwitch = (role: ActorRole, route?: string) => {
    if (role === 'ACCOUNTANT' || role === 'CFO') {
      ensureBusinessSession();
    }
    setActiveRole(role);
    setOpen(false);
    if (role === 'SUPPLIER') {
      navigate(`/verify/${activeOrder?.id ?? 'ord-0843'}`);
    } else if (route) {
      navigate(route);
    }
  };

  const handleScenario = async (id: DemoScenarioId) => {
    if (id !== 'TOCTOU_SANCTIONS_QUARANTINE') {
      ensureBusinessSession();
    }
    const res = await runDemoScenario(id);
    setBannerMessage(res.message);
    setOpen(false);
    if (res.suggestedRoute) navigate(res.suggestedRoute);
  };

  return (
    <div className="fixed bottom-3 left-3 z-50">
      {open && (
        <div className="mb-2 w-[340px] max-w-[calc(100vw-1.5rem)] bg-white border border-[#E7E5DF] rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-[#FEF3C7] border-b border-[#FDE68A] px-3.5 py-2 flex items-center justify-between text-[11px] font-medium text-[#B45309]">
            <span>Arc Testnet Demo — Not Production Mainnet</span>
            <a
              href={getExplorerAddressUrl(CONTRACT_ADDRESSES.APEX_ESCROW)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-[#18181B] hover:underline font-mono-num"
            >
              ArcScan
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="p-3.5 space-y-3.5 max-h-[72vh] overflow-y-auto text-xs">
            {/* Wallet & Mint $100k Demo USDC */}
            <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#64615B] flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-[#18181B]" />
                  Demo zUSDC Balance
                </span>
                <span className="font-mono-num font-bold text-[#18181B]">
                  {formatUsd(demoUsdcBalanceUsd)}
                </span>
              </div>
              <div className="text-[10px] font-mono-num text-[#64615B] truncate">
                Signer: {walletAddress}
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={isOnchainBusy}
                  onClick={() => mintDemoUsdc(100_000)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white font-semibold text-[11px]"
                >
                  <Coins className="h-3.5 w-3.5" />
                  Mint $100k zUSDC
                </button>
                {signerMode === 'SIMULATED_FALLBACK' ? (
                  <button
                    type="button"
                    disabled={isOnchainBusy}
                    onClick={() => connectWallet()}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#EFECE6] text-[#18181B] border border-[#E5E1D8] font-medium text-[11px]"
                  >
                    Connect Wallet
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchToSimulatedMode()}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#EFECE6] text-[#18181B] border border-[#E5E1D8] font-medium text-[11px]"
                  >
                    Use Sim Mode
                  </button>
                )}
              </div>
            </div>

            {/* Instant 6-Role Switcher */}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64615B] mb-1.5">
                Actor Role Switcher
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleRoleSwitch(r.id, r.route)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border text-left transition-colors ${
                      activeRole === r.id
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-[#F7F5F0] text-[#18181B] border-[#E7E5DF] hover:bg-[#EFECE6]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Time Fast-Forward */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64615B] flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Time Fast-Forward
                </p>
                <span className="font-mono-num text-[10px] text-[#B45309] font-semibold">
                  Offset: +{offsetHours}h
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => fastForwardTime(16 * 60_000, '+16m RFQ Expiry')}
                  className="px-2 py-1.5 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E7E5DF] text-[#18181B] font-mono-num text-[11px]"
                >
                  +16m RFQ
                </button>
                <button
                  type="button"
                  onClick={() => fastForwardTime(49 * 3_600_000, '+49h Inspection')}
                  className="px-2 py-1.5 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E7E5DF] text-[#18181B] font-mono-num text-[11px]"
                >
                  +49h Insp
                </button>
                <button
                  type="button"
                  onClick={() => fastForwardTime(31 * 86_400_000, '+31d Timeout')}
                  className="px-2 py-1.5 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E7E5DF] text-[#18181B] font-mono-num text-[11px]"
                >
                  +31d Lock
                </button>
              </div>
            </div>

            {/* 6 One-Click Scenario Triggers */}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64615B] mb-1.5 flex items-center gap-1">
                <Play className="h-3 w-3 text-[#0F5132]" />
                1-Click Demo Scenarios
              </p>
              <div className="space-y-1">
                {SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    disabled={isOnchainBusy}
                    onClick={() => handleScenario(sc.id)}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E7E5DF] text-left transition-colors"
                  >
                    <span className="text-[11px] font-medium text-[#18181B]">{sc.label}</span>
                    <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-white text-[#64615B] border border-[#E5E1D8]">
                      {sc.tag}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => resetDemo()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-medium text-[#64615B] hover:text-[#18181B] bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E7E5DF]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Seed Data ($0.00 Variance)
            </button>
          </div>
        </div>
      )}

      {/* Compact Single-Row Bottom-Left Pill */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-[232px] h-10 px-3 rounded-xl bg-white hover:bg-[#F7F5F0] border border-[#E5E1D8] shadow-[0_2px_8px_rgba(24,24,27,0.06)] flex items-center justify-between text-xs transition-colors"
      >
        <span className="inline-flex items-center gap-2 font-semibold text-[#18181B] truncate">
          <Sliders className="h-3.5 w-3.5 text-[#0F5132] shrink-0" />
          <span>Demo Controls</span>
          <span className="text-[#64615B] font-normal">·</span>
          <span className="font-mono-num text-[11px] text-[#64615B]">
            {signerMode === 'SIMULATED_FALLBACK' ? 'Sim Mode' : 'Live Arc'}
          </span>
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-[#64615B] shrink-0" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 text-[#64615B] shrink-0" />
        )}
      </button>
    </div>
  );
};