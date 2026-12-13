import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { createPublicClient, formatEther, http } from 'viem';
import { arcTestnet } from 'viem/chains';
import {
  Award,
  CheckCircle2,
  Circle,
  Clock,
  Coins,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  ExternalLink,
  Fuel,
  Landmark,
  Play,
  Radio,
  RotateCcw,
  Sliders,
  Unlock,
  Wallet,
} from 'lucide-react';
import { CONTRACT_ADDRESSES, getExplorerAddressUrl } from '@/config/contracts';
import { formatUsd } from '@/components/shared/StatusBadge';
import { useTradeScoreStore } from '@/engine/tradeScore';
import { runDemoScenario, type DemoScenarioId } from '@/store/scenarioRunner';
import { useOperationsStore } from '@/store/useOperationsStore';
import { useZawiraStore } from '@/store/useZawiraStore';
import type { ActorRole } from '@/types/domain';

type DockTab = 'tour' | 'controls';

interface VcTourStep {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  route: string;
}

const VC_TOUR_STORAGE_KEY = 'zawira-vc-tour-completed-v1';

const VC_TOUR_STEPS: VcTourStep[] = [
  {
    id: 'step-auth',
    number: 1,
    title: 'Sign up / Login',
    subtitle: 'Tier A Corporate KYB or 1-click quick login',
    route: '/login',
  },
  {
    id: 'step-fund',
    number: 2,
    title: 'Add Funds via 1st-Name vIBAN',
    subtitle: 'Tier-1 RTGS, Daraja cap & TRM screening',
    route: '/app/fund-wallet',
  },
  {
    id: 'step-network',
    number: 3,
    title: 'Send B2B on Zawira Network',
    subtitle: '0.00% instant closed-loop or 0.50% escrow',
    route: '/app/orders/new',
  },
  {
    id: 'step-escrow-cn',
    number: 4,
    title: 'Send Mode 2 Escrow to China',
    subtitle: '1.25% protected escrow, Multi-OTC RFQ & KRA eTIMS',
    route: '/app/orders/new',
  },
  {
    id: 'step-consolidator',
    number: 5,
    title: 'Consolidator SHA-256 Proof',
    subtitle: 'Guangzhou gatekeeper geotagged proof & raw PDF ban',
    route: '/consolidator',
  },
  {
    id: 'step-admin',
    number: 6,
    title: 'Admin Default Alive & $0.00 Ledger Audit',
    subtitle: 'Unit economics, Trial Balance, WORM & Yield Engine',
    route: '/admin',
  },
];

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

function loadCompletedSteps(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(VC_TOUR_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveCompletedSteps(map: Record<string, boolean>) {
  try {
    window.localStorage.setItem(VC_TOUR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export const DemoControlsDock: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('tour');
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>(() =>
    loadCompletedSteps()
  );
  const [nativeGasLabel, setNativeGasLabel] = useState<string>('12.40 USDC (Sim)');
  const [rpcLive, setRpcLive] = useState<boolean>(false);

  const authSession = useZawiraStore((s) => s.authSession);
  const logisticsAccounts = useZawiraStore((s) => s.logisticsAccounts);
  const quickLoginBusiness = useZawiraStore((s) => s.quickLoginBusiness);
  const quickLoginLogistics = useZawiraStore((s) => s.quickLoginLogistics);
  const quickLoginAdmin = useZawiraStore((s) => s.quickLoginAdmin);
  const activeRole = useZawiraStore((s) => s.activeRole);
  const setActiveRole = useZawiraStore((s) => s.setActiveRole);
  const setQuoteDraft = useZawiraStore((s) => s.setQuoteDraft);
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
  const showArchitectureLabels = useZawiraStore((s) => s.showArchitectureLabels);
  const setShowArchitectureLabels = useZawiraStore((s) => s.setShowArchitectureLabels);

  const idleTrustDays = useOperationsStore((s) => s.idleTrustDays);
  const kepssAfterHoursSim = useOperationsStore((s) => s.kepssAfterHoursSim);
  const setIdleTrustDays = useOperationsStore((s) => s.setIdleTrustDays);
  const executeDay14AutoSweep = useOperationsStore((s) => s.executeDay14AutoSweep);
  const clearAllCoolingOffLocks = useOperationsStore((s) => s.clearAllCoolingOffLocks);
  const toggleKepssAfterHours = useOperationsStore((s) => s.toggleKepssAfterHours);
  const resetOperationsState = useOperationsStore((s) => s.resetOperationsState);

  const boostToPrimeActive = useTradeScoreStore((s) => s.boostToPrimeActive);
  const enablePrimeBoost = useTradeScoreStore((s) => s.enablePrimeBoost);
  const resetPrimeBoost = useTradeScoreStore((s) => s.resetPrimeBoost);

  const activeOrder = orders.find((o) => o.id === selectedOrderId) ?? orders[0];
  const offsetHours = Math.round(virtualTimeOffsetMs / 3_600_000);
  const completedCount = VC_TOUR_STEPS.filter((s) => Boolean(completedSteps[s.id])).length;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const isHexAddress = /^0x[a-fA-F0-9]{40}$/.test(walletAddress);
    if (!isHexAddress) {
      setNativeGasLabel('12.40 USDC (Sim)');
      setRpcLive(false);
      return;
    }

    const fetchGas = async () => {
      try {
        const client = createPublicClient({
          chain: arcTestnet,
          transport: http(),
        });
        const balWei = await client.getBalance({
          address: walletAddress as `0x${string}`,
        });
        if (cancelled) return;
        const formatted = Number(formatEther(balWei));
        setNativeGasLabel(`${formatted.toFixed(4)} USDC`);
        setRpcLive(true);
      } catch {
        if (cancelled) return;
        setNativeGasLabel('12.40 USDC (Fallback)');
        setRpcLive(false);
      }
    };

    void fetchGas();
    return () => {
      cancelled = true;
    };
  }, [open, walletAddress, signerMode]);

  const ensureBusinessSession = () => {
    if (authSession?.kind !== 'BUSINESS') {
      quickLoginBusiness('biz-savannah');
    }
  };

  const toggleStepComplete = (stepId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCompletedSteps((prev) => {
      const next = { ...prev, [stepId]: !prev[stepId] };
      saveCompletedSteps(next);
      return next;
    });
  };

  const handleTourStepClick = (step: VcTourStep) => {
    setCompletedSteps((prev) => {
      const next = { ...prev, [step.id]: true };
      saveCompletedSteps(next);
      return next;
    });

    if (step.id === 'step-fund' || step.id === 'step-network') {
      ensureBusinessSession();
      setActiveRole('CFO');
    } else if (step.id === 'step-escrow-cn') {
      ensureBusinessSession();
      setActiveRole('CFO');
      setQuoteDraft({
        principalUsd: 50_000,
        corridor: 'KE_CN',
        mode: 'MODE_2_ESCROW',
        channel: 'DIRECT',
      });
    } else if (step.id === 'step-consolidator') {
      if (authSession?.kind !== 'LOGISTICS' && logisticsAccounts[0]) {
        quickLoginLogistics(logisticsAccounts[0].id);
      }
      setActiveRole('CONSOLIDATOR');
    } else if (step.id === 'step-admin') {
      if (authSession?.kind !== 'ADMIN') {
        quickLoginAdmin();
      }
      setActiveRole('ARBITRATOR');
    }

    setOpen(false);
    navigate(step.route);
  };

  const handleRoleSwitch = (role: ActorRole, route?: string) => {
    if (role === 'ACCOUNTANT' || role === 'CFO') {
      ensureBusinessSession();
    } else if (role === 'CONSOLIDATOR' && logisticsAccounts[0]) {
      quickLoginLogistics(logisticsAccounts[0].id);
    } else if (role === 'CLEARING_AGENT' && logisticsAccounts[1]) {
      quickLoginLogistics(logisticsAccounts[1].id);
    } else if (role === 'ARBITRATOR') {
      quickLoginAdmin();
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

  const handleJumpDay11 = () => {
    ensureBusinessSession();
    setIdleTrustDays(11);
    setOpen(false);
    navigate('/app/dashboard');
  };

  const handleRunDay14Sweep = () => {
    ensureBusinessSession();
    const res = executeDay14AutoSweep();
    setBannerMessage(res.message);
    setOpen(false);
    navigate('/app/dashboard');
  };

  const handleBoostTradeScorePrime = () => {
    ensureBusinessSession();
    enablePrimeBoost();
    setBannerMessage(
      'Apex Trade Score boosted to 785 / 850 (Tier 2 Prime Enterprise — 20/80 eBL Smart LC Preview unlocked).'
    );
    setOpen(false);
    navigate('/app/trade-score');
  };

  const handleResetDemoState = () => {
    resetDemo();
    resetOperationsState();
    resetPrimeBoost();
    setCompletedSteps({});
    saveCompletedSteps({});
    try {
      window.localStorage.removeItem('zawira-supplier-waybills-v1');
    } catch {
      // Ignore storage errors
    }
    setBannerMessage(
      'Demo state reset — fresh pre-seeded accounts, FR-11 guardrails, Trade Score (618), and $0.00 ledger variance restored.'
    );
    setOpen(false);
    navigate('/login');
  };

  const shortSigner =
    walletAddress.length > 16
      ? `${walletAddress.slice(0, 8)}...${walletAddress.slice(-6)}`
      : walletAddress;

  return (
    <div className="fixed bottom-3 left-3 z-50">
      {open && (
        <div className="mb-2 w-[364px] max-w-[calc(100vw-1.5rem)] bg-white border border-[#E7E5DF] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
          {/* Top Warning Banner */}
          <div className="bg-[#FEF3C7] border-b border-[#FDE68A] px-3.5 py-2 flex items-center justify-between text-[11px] font-medium text-[#B45309]">
            <span>Arc Testnet Demo — Not Production Mainnet</span>
            <span className="font-sans tabular-nums text-[10.5px] font-bold text-[#18181B]">
              ID: 5042002
            </span>
          </div>

          {/* Drawer Sub-Tabs */}
          <div className="px-3.5 pt-3 pb-1 bg-white">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EFECE6] p-1 border border-[#E5E1D8]">
              <button
                type="button"
                onClick={() => setActiveTab('tour')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-semibold font-sans tabular-nums transition-all ${
                  activeTab === 'tour'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#57534E] hover:text-[#18181B]'
                }`}
              >
                <Compass className="h-3.5 w-3.5 text-[#0F5132]" />
                VC Tour &amp; Arc ({completedCount}/6)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('controls')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                  activeTab === 'controls'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#57534E] hover:text-[#18181B]'
                }`}
              >
                <Sliders className="h-3.5 w-3.5 text-[#18181B]" />
                FR-11, Roles &amp; Sim
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="p-3.5 space-y-3.5 max-h-[65vh] overflow-y-auto text-xs">
            {activeTab === 'tour' ? (
              <>
                {/* Live Arc Testnet Telemetry Panel */}
                <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#18181B]">
                      <Radio className="h-3.5 w-3.5 text-[#0F5132]" />
                      Arc Testnet Telemetry
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 font-sans tabular-nums text-[10px] font-semibold text-[#0F5132]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0F5132]" />
                      Chain 5042002 {rpcLive ? '· Live RPC' : '· Sim'}
                    </span>
                  </div>

                  <dl className="space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#57534E]">Active Signer</dt>
                      <dd className="font-mono text-[#18181B] font-medium" title={walletAddress}>
                        {shortSigner}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#57534E] inline-flex items-center gap-1">
                        <Fuel className="h-3 w-3 text-[#57534E]" />
                        Native USDC Gas
                      </dt>
                      <dd className="font-sans tabular-nums text-[#0F5132] font-semibold">
                        {nativeGasLabel}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#57534E] inline-flex items-center gap-1">
                        <Wallet className="h-3 w-3 text-[#57534E]" />
                        MockSettlementUSDC
                      </dt>
                      <dd className="font-sans tabular-nums text-[#18181B] font-bold">
                        {formatUsd(demoUsdcBalanceUsd)}
                      </dd>
                    </div>
                  </dl>

                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      disabled={isOnchainBusy}
                      onClick={() => mintDemoUsdc(100_000)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white font-medium text-[11px]"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      Mint $100k zUSDC
                    </button>
                    {signerMode === 'SIMULATED_FALLBACK' ? (
                      <button
                        type="button"
                        disabled={isOnchainBusy}
                        onClick={() => connectWallet()}
                        className="px-2.5 py-1.5 rounded-full bg-white hover:bg-[#EFECE6] text-[#18181B] border border-[#D6D3CB] font-medium text-[11px]"
                      >
                        Connect Wallet
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => switchToSimulatedMode()}
                        className="px-2.5 py-1.5 rounded-full bg-white hover:bg-[#EFECE6] text-[#18181B] border border-[#D6D3CB] font-medium text-[11px]"
                      >
                        Use Sim Mode
                      </button>
                    )}
                  </div>

                  {/* External Arc Ecosystem Links */}
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E5E1D8] text-[10.5px]">
                    <a
                      href="https://faucet.circle.com"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#0F5132] hover:underline"
                    >
                      Circle Faucet
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href="https://testnet.arcscan.app"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#18181B] hover:underline"
                    >
                      ArcScan Explorer
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={getExplorerAddressUrl(CONTRACT_ADDRESSES.APEX_ESCROW)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#18181B] hover:underline"
                    >
                      ApexEscrow
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {/* Investor / Architecture Labels Pitch Toggle (default OFF) */}
                <button
                  type="button"
                  onClick={() => setShowArchitectureLabels(!showArchitectureLabels)}
                  className={`w-full rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                    showArchitectureLabels
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F5132]'
                      : 'bg-[#FAF9F6] border-[#E7E5DF] text-[#18181B] hover:bg-[#F7F5F0]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      <span className="block text-[11px] font-semibold">
                        Investor / Architecture Labels
                      </span>
                      <span className="block text-[10px] text-[#57534E] truncate">
                        {showArchitectureLabels
                          ? 'Illustrative rails shown on /app/orders/new'
                          : 'Off · Clean institutional rail copy'}
                      </span>
                    </span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 border ${
                      showArchitectureLabels
                        ? 'bg-[#0F5132] text-white border-[#0F5132]'
                        : 'bg-white text-[#57534E] border-[#D6D3CB]'
                    }`}
                  >
                    {showArchitectureLabels ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* 6-Step Guided VC Walkthrough Checklist */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
                      6-Step Guided VC Walkthrough
                    </p>
                    <span className="font-sans tabular-nums text-[10px] font-semibold text-[#0F5132]">
                      {completedCount}/6 Complete
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {VC_TOUR_STEPS.map((step) => {
                      const done = Boolean(completedSteps[step.id]);
                      const isCurrent = location.pathname === step.route;
                      return (
                        <div
                          key={step.id}
                          onClick={() => handleTourStepClick(step)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleTourStepClick(step);
                            }
                          }}
                          className={`w-full rounded-xl border px-2.5 py-2 flex items-start gap-2.5 cursor-pointer transition-all ${
                            isCurrent
                              ? 'bg-[#FAF9F6] border-[#18181B]'
                              : done
                                ? 'bg-[#ECFDF5]/50 border-[#A7F3D0] hover:bg-[#ECFDF5]'
                                : 'bg-white border-[#E7E5DF] hover:bg-[#F7F5F0]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => toggleStepComplete(step.id, e)}
                            aria-label={`Toggle step ${step.number}`}
                            className="mt-0.5 shrink-0"
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4 text-[#0F5132]" />
                            ) : (
                              <Circle className="h-4 w-4 text-[#57534E]" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[11px] font-semibold truncate ${
                                  done ? 'text-[#0F5132]' : 'text-[#18181B]'
                                }`}
                              >
                                {step.number}. {step.title}
                              </span>
                              <span className="text-[9.5px] text-[#57534E] shrink-0">
                                {step.route}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#57534E] truncate mt-0.5">
                              {step.subtitle}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* FR-11 Cash-Out & Apex Trade Score Presenter Triggers */}
                <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#18181B] flex items-center gap-1">
                      <Landmark className="h-3 w-3 text-[#0F5132]" />
                      FR-11 &amp; Trade Score Triggers
                    </p>
                    <span className="font-sans tabular-nums text-[10px] font-semibold text-[#57534E]">
                      Idle Day {idleTrustDays}/14
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={handleBoostTradeScorePrime}
                      className={`w-full px-2.5 py-1.5 rounded-lg border font-semibold text-[11px] text-left flex items-center justify-between transition-colors ${
                        boostToPrimeActive
                          ? 'bg-[#ECFDF5] border-[#0F5132] text-[#0F5132]'
                          : 'bg-[#ECFDF5]/80 hover:bg-[#ECFDF5] border-[#A7F3D0] text-[#0F5132]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5 shrink-0" />
                        Boost Trade Score → Tier 2 Prime (785)
                      </span>
                      <span className="text-[10px]">
                        {boostToPrimeActive ? 'Active' : '20/80 LC'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleJumpDay11}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A]/70 border border-[#FDE68A] text-[#92400E] font-semibold text-[11px] text-left flex items-center justify-between"
                    >
                      <span>Fast-Forward Idle Balance to Day 11</span>
                      <span className="text-[10px]">CFO Alert</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRunDay14Sweep}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#EFECE6] border border-[#E5E1D8] text-[#18181B] font-semibold text-[11px] text-left flex items-center justify-between"
                    >
                      <span>Fast-Forward to Day 14 (Auto-Sweep)</span>
                      <span className="text-[10px] text-[#0F5132]">$0.00 Var</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => clearAllCoolingOffLocks()}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#EFECE6] border border-[#E5E1D8] text-[#18181B] font-medium text-[11px] text-left flex items-center justify-between"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Unlock className="h-3 w-3 text-[#0F5132]" />
                        +24h Clear Cooling-Off Lock
                      </span>
                      <span className="text-[10px] text-[#57534E]">Whitelist</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleKepssAfterHours()}
                      className={`w-full px-2.5 py-1.5 rounded-lg border font-medium text-[11px] text-left flex items-center justify-between ${
                        kepssAfterHoursSim
                          ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309] font-semibold'
                          : 'bg-white hover:bg-[#EFECE6] border-[#E5E1D8] text-[#18181B]'
                      }`}
                    >
                      <span>Toggle KEPSS After-Hours Queue</span>
                      <span className="text-[10px] font-sans tabular-nums">
                        {kepssAfterHoursSim ? 'Queued (ON)' : '7AM–7PM'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Instant 6-Role Switcher */}
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E] mb-1.5">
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
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E] flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Time Fast-Forward
                    </p>
                    <span className="font-sans tabular-nums text-[10px] text-[#B45309] font-semibold">
                      Offset: +{offsetHours}h
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => fastForwardTime(16 * 60_000, '+16m RFQ Expiry')}
                      className="px-2 py-1.5 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E7E5DF] text-[#18181B] font-sans tabular-nums text-[11px]"
                    >
                      +16m RFQ
                    </button>
                    <button
                      type="button"
                      onClick={() => fastForwardTime(49 * 3_600_000, '+49h Inspection')}
                      className="px-2 py-1.5 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E7E5DF] text-[#18181B] font-sans tabular-nums text-[11px]"
                    >
                      +49h Insp
                    </button>
                    <button
                      type="button"
                      onClick={() => fastForwardTime(31 * 86_400_000, '+31d Timeout')}
                      className="px-2 py-1.5 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E7E5DF] text-[#18181B] font-sans tabular-nums text-[11px]"
                    >
                      +31d Lock
                    </button>
                  </div>
                </div>

                {/* 6 One-Click Scenario Triggers */}
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E] mb-1.5 flex items-center gap-1">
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
                        <span className="font-sans tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-white text-[#57534E] border border-[#E5E1D8]">
                          {sc.tag}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Pinned Prominent Reset Demo State Footer */}
          <div className="px-3.5 py-2.5 bg-[#F7F5F0] border-t border-[#E7E5DF]">
            <button
              type="button"
              onClick={handleResetDemoState}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-[11px] font-semibold text-[#18181B] bg-white hover:bg-[#EFECE6] border border-[#D6D3CB] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#BE123C]" />
              Reset Demo State (Restore Fresh $0.00 Variance)
            </button>
          </div>
        </div>
      )}

      {/* Compact Single-Row Bottom-Left Pill */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-[244px] h-10 px-3.5 rounded-full bg-white/95 backdrop-blur-sm hover:bg-[#F7F5F0] border border-[#D6D3CB] shadow-[0_2px_10px_rgba(24,24,27,0.08)] flex items-center justify-between text-xs transition-colors"
      >
        <span className="inline-flex items-center gap-2 font-semibold text-[#18181B] truncate">
          <Sliders className="h-3.5 w-3.5 text-[#0F5132] shrink-0" />
          <span>Demo Controls</span>
          <span className="text-[#57534E] font-normal">·</span>
          <span className="font-sans tabular-nums text-[11px] font-medium text-[#57534E]">
            {signerMode === 'SIMULATED_FALLBACK' ? 'Sim Mode' : 'Live Arc'}
          </span>
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-[#57534E] shrink-0" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 text-[#57534E] shrink-0" />
        )}
      </button>
    </div>
  );
};