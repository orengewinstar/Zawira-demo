import React, { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  Container,
  Download,
  ExternalLink,
  FastForward,
  FileCheck2,
  Globe,
  Landmark,
  Loader2,
  Lock,
  Play,
  Scale,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { buildKraEtimsInvoice } from '@/engine/ledger';
import { validateFundingRail } from '@/engine/stateMachine';
import {
  StatusBadge,
  formatCountdown,
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type FundingRail, type TradeOrder } from '@/types/domain';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function computePipelineStage(order: TradeOrder): number {
  if (order.state === TradeState.SETTLED_RELEASED || order.state === TradeState.SETTLED_SPLIT) {
    return 5;
  }
  if (order.state === TradeState.SETTLED_REFUNDED) return 5;
  if (order.state === TradeState.INSPECTION_WINDOW) return 3;
  if (
    order.state === TradeState.FUNDED_IN_TRANSIT ||
    order.state === TradeState.CUSTOMS_HOLD_EXTENDED ||
    order.state === TradeState.DISPUTED_MULTISIG ||
    order.state === TradeState.QUARANTINED_COMPLIANCE
  ) {
    return order.attestations.length > 0 ? 3 : 2;
  }
  return 1;
}

export const OrderTrackerPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const orders = useZawiraStore((s) => s.orders);
  const selectedOrderId = useZawiraStore((s) => s.selectedOrderId);
  const kybProfile = useZawiraStore((s) => s.kybProfile);
  const activeRole = useZawiraStore((s) => s.activeRole);
  const setActiveRole = useZawiraStore((s) => s.setActiveRole);
  const isOnchainBusy = useZawiraStore((s) => s.isOnchainBusy);
  const getNowMs = useZawiraStore((s) => s.getNowMs);
  const approveMakerChecker = useZawiraStore((s) => s.approveMakerChecker);
  const setOrderFundingRail = useZawiraStore((s) => s.setOrderFundingRail);
  const fundOrder = useZawiraStore((s) => s.fundOrder);
  const cancelOrder = useZawiraStore((s) => s.cancelOrder);
  const submitOriginAttestation = useZawiraStore((s) => s.submitOriginAttestation);
  const submitArrivalAttestation = useZawiraStore((s) => s.submitArrivalAttestation);
  const confirmDeliveryAndRelease = useZawiraStore((s) => s.confirmDeliveryAndRelease);
  const claimTimeoutRefund = useZawiraStore((s) => s.claimTimeoutRefund);
  const raiseDispute = useZawiraStore((s) => s.raiseDispute);
  const extendCustomsHold = useZawiraStore((s) => s.extendCustomsHold);

  const order =
    orders.find((o) => o.id === id) ??
    orders.find((o) => o.id === selectedOrderId) ??
    orders[0];

  const [actionError, setActionError] = useState<string | null>(null);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [autoPlayLabel, setAutoPlayLabel] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState(
    'Outer carton water ingress observed on 15% of goods upon Mombasa warehouse unstuffing.'
  );
  const cancelAutoPlayRef = useRef(false);

  if (!order) {
    return (
      <div className="p-10 text-center text-sm text-[#64615B]">
        No trade orders found.{' '}
        <Link to="/app/orders/new" className="font-semibold text-[#18181B] underline">
          Create your first order →
        </Link>
      </div>
    );
  }

  const nowMs = getNowMs();
  const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';
  const rfqExpired = order.state === TradeState.CREATED && nowMs > order.rfq.expiresAtMs;
  const railCheck = validateFundingRail(order.fundingRail, order.totalBuyerKesInclTax);
  const makerCheckerDone =
    !order.makerChecker.required ||
    (order.makerChecker.passkeySigned && order.makerChecker.whatsappConfirmed);

  const isTerminal =
    order.state === TradeState.SETTLED_RELEASED ||
    order.state === TradeState.SETTLED_REFUNDED ||
    order.state === TradeState.SETTLED_SPLIT ||
    order.state === TradeState.CANCELLED ||
    order.state === TradeState.DEFAULT_LIQUIDATED;

  const isQuarantined = order.state === TradeState.QUARANTINED_COMPLIANCE;
  const currentStage = computePipelineStage(order);
  const latestTx = order.onchainTxs[order.onchainTxs.length - 1];

  const runAction = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setActionError(null);
    const res = await fn();
    if (!res.ok) setActionError(res.message);
    return res.ok;
  };

  // Advances the order one real deterministic step along the 5-stage finality pipeline
  const simulateNextStep = async (orderId: string): Promise<boolean> => {
    setActionError(null);
    const live = useZawiraStore.getState().orders.find((o) => o.id === orderId);
    if (!live) return false;

    if (live.state === TradeState.CREATED) {
      const mcDone =
        !live.makerChecker.required ||
        (live.makerChecker.passkeySigned && live.makerChecker.whatsappConfirmed);
      if (!mcDone) {
        if (useZawiraStore.getState().activeRole !== 'CFO') {
          setActiveRole('CFO');
        }
        const ap = approveMakerChecker(live.id);
        if (!ap.ok) {
          setActionError(ap.message);
          return false;
        }
        return true;
      }
      return runAction(() => fundOrder(live.id));
    }

    if (
      live.state === TradeState.FUNDED_IN_TRANSIT ||
      live.state === TradeState.CUSTOMS_HOLD_EXTENDED
    ) {
      if (live.incoterm === 'FOB_LOADING_PORT') {
        return runAction(() =>
          submitOriginAttestation(live.id, {
            fileName: `GZ-Warehouse-Receipt-${live.orderRef}.jpg`,
            mimeType: 'image/jpeg',
            locationLabel: live.consolidatorHub,
            geoCoordinates: '23.1291° N, 113.2644° E',
            notes: 'Geotagged packing-list inspection & container seal verified (SHA-256).',
            checklistConfirmed: true,
          }, { demoSimulation: true })
        );
      }
      return runAction(() =>
        submitArrivalAttestation(live.id, {
          fileName: `Mombasa-ICD-Arrival-${live.orderRef}.jpg`,
          mimeType: 'image/jpeg',
          locationLabel: 'Mombasa Port / Kilindini ICD',
          geoCoordinates: '4.0435° S, 39.6682° E',
          notes: 'Cargo cleared Kilindini ICD; buyer inspection window opened.',
        }, { demoSimulation: true })
      );
    }

    if (live.state === TradeState.INSPECTION_WINDOW) {
      if (useZawiraStore.getState().activeRole !== 'CFO') {
        setActiveRole('CFO');
      }
      return runAction(() => confirmDeliveryAndRelease(live.id));
    }

    return false;
  };

  // ~8-10s pitch walkthrough from current state to Terminal Fiat Finality Certificate
  const handleAutoPlay = async () => {
    if (autoPlaying || isTerminal || isQuarantined || order.state === TradeState.DISPUTED_MULTISIG) {
      return;
    }
    cancelAutoPlayRef.current = false;
    setAutoPlaying(true);
    setActionError(null);

    const stageLabels = [
      'Authorizing CFO Maker-Checker & Locking Principal...',
      'Verifying TOCTOU Compliance & Geotagged Cargo Proof...',
      'Finalizing on Arc Network (<0.5s) & Routing Settlement...',
      'Issuing Terminal Fiat Finality Certificate ($0.00 Variance)...',
    ];

    for (let i = 0; i < 4; i++) {
      if (cancelAutoPlayRef.current) break;
      const live = useZawiraStore.getState().orders.find((o) => o.id === order.id);
      if (
        !live ||
        live.state === TradeState.SETTLED_RELEASED ||
        live.state === TradeState.SETTLED_REFUNDED ||
        live.state === TradeState.SETTLED_SPLIT ||
        live.state === TradeState.QUARANTINED_COMPLIANCE
      ) {
        break;
      }
      setAutoPlayLabel(stageLabels[Math.min(i, stageLabels.length - 1)]);
      const ok = await simulateNextStep(order.id);
      if (!ok) break;
      await sleep(1650);
    }

    setAutoPlaying(false);
    setAutoPlayLabel(null);
  };

  const handleDownloadFinalityReceipt = () => {
    const etims = buildKraEtimsInvoice(order, kybProfile.kraPin);
    const lines = [
      '====================================================================',
      'ZAWIRA PAYMENTS LTD — TERMINAL FIAT FINALITY & KRA eTIMS RECEIPT',
      '====================================================================',
      `Order Reference:          ${order.orderRef}`,
      `Proforma Invoice:         ${order.invoiceNumber}`,
      `Final Status:             ${TradeState[order.state]}`,
      `Settlement Timestamp:     ${order.supplierPayoutSettledAt ?? new Date(nowMs).toISOString()}`,
      `Buyer Entity:             ${order.buyerCompany} (KRA PIN: ${etims.buyerKraPin})`,
      `Beneficiary / Counterparty: ${order.supplierCompany}`,
      `Settlement Channel:       ${isClosedLoop ? `Zawira Network Closed-Loop (${order.networkBusinessId})` : `${order.rfq.winningAsiaUaeDesk} (${order.payoutCurrency})`}`,
      '--------------------------------------------------------------------',
      'FINANCIAL & STATUTORY KRA eTIMS 2026 BREAKDOWN',
      '--------------------------------------------------------------------',
      `KRA eTIMS CU Invoice No:  ${etims.cuInvoiceNumber}`,
      `Principal Amount:         $${order.principalUsd.toFixed(2)} USD`,
      `Zawira Service Fee:       $${order.blendedFeeUsd.toFixed(2)} USD (FX: $${order.fxFeeUsd.toFixed(2)} + Escrow: $${order.escrowFeeUsd.toFixed(2)})`,
      `KRA 10% Excise Duty:      $${order.kraExciseUsd.toFixed(2)} USD (Kenya Excise Duty Act, eff. Jul 2025)`,
      `KRA 16% VAT (Fee+Excise): $${order.kraVatUsd.toFixed(2)} USD (Kenya Finance Act 2026, eff. Jul 2026)`,
      `Beneficiary Payout:       ${isClosedLoop ? `$${order.principalUsd.toFixed(2)} USD (Zawira Wallet Credit)` : `${order.supplierPayoutFiat.toLocaleString()} ${order.payoutCurrency} Onshore`}`,
      '--------------------------------------------------------------------',
      'COMPLIANCE, FINALITY & LEDGER AUDIT PROOF',
      '--------------------------------------------------------------------',
      `TRM Labs Screening:       Funding=${order.compliance.trmFundingStatus} | Pre-Release=${order.compliance.trmPreReleaseStatus}`,
      `FATF Travel Rule IVMS101: ${order.compliance.notabeneTransferId ?? 'Attached'}`,
      `Arc Network Finality Tx:  ${latestTx?.txHash ?? 'N/A'}`,
      `ArcScan Explorer:         ${latestTx?.explorerUrl ?? 'https://testnet.arcscan.app'}`,
      `Client Float Yield:       $0.00 (Phase 1 Kenya VASP Act 2025 Ring-Fenced)`,
      `Double-Entry Variance:    $0.00 (Balanced Assets = Liabilities + Equity)`,
      '====================================================================',
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Zawira-Finality-eTIMS-${order.orderRef}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const finalityStages = [
    {
      num: 1,
      title: 'Wallet Debit / Trust Lock',
      timing: 'T+0s',
      detail:
        order.fundingRail === 'ZAWIRA_BALANCE'
          ? '1:1 Zawira Wallet Debit'
          : `1st-Name ${order.fundingRail} Wire`,
    },
    {
      num: 2,
      title: 'Milestone & TOCTOU / IVMS',
      timing: 'Compliance',
      detail: `TRM Dual-Pass · ${order.attestations.length > 0 ? 'SHA-256 Verified' : isClosedLoop && order.mode === 'MODE_1_DIRECT' ? 'KYB Verified' : 'Awaiting Proof'}`,
    },
    {
      num: 3,
      title: 'Arc Network Finality',
      timing: '<0.5s · ~$0.004',
      detail: latestTx ? `${latestTx.txHash.slice(0, 10)}...` : 'Native USDC Gas',
    },
    {
      num: 4,
      title: isClosedLoop ? 'Closed-Loop Credit' : 'Multi-OTC Liquidity',
      timing: isClosedLoop ? 'Instant' : '15–60m',
      detail: isClosedLoop ? `${order.networkBusinessId ?? 'Zawira Wallet'}` : order.rfq.winningAsiaUaeDesk,
    },
    {
      num: 5,
      title: 'Terminal Fiat Finality',
      timing: '$0.00 Var',
      detail: isClosedLoop
        ? `${formatUsd(order.principalUsd)} Credited`
        : formatPayoutFiat(order.supplierPayoutFiat, order.payoutCurrency),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/app/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64615B] hover:text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Command Center
          </Link>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <h1 className="font-mono-num text-2xl font-bold tracking-tight text-[#18181B]">
              {order.orderRef}
            </h1>
            <StatusBadge state={order.state} showId />
            <span className="rounded-full border border-[#E5E1D8] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#64615B]">
              {isClosedLoop
                ? order.mode === 'MODE_2_ESCROW'
                  ? 'Zawira Network Escrow (0.50%)'
                  : 'Zawira Network Instant (0.00%)'
                : order.mode === 'MODE_2_ESCROW'
                  ? 'Mode 2 Protected Escrow (1.25%)'
                  : 'Mode 1 Direct Repeat (0.90%)'}
            </span>
          </div>
          <p className="text-xs text-[#64615B]">
            {order.buyerCompany} → <strong className="text-[#18181B]">{order.supplierCompany}</strong>{' '}
            · {order.cargoDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/verify/${order.id}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#EFECE6] border border-[#E5E1D8] text-xs font-semibold text-[#18181B]"
          >
            <Globe className="h-3.5 w-3.5 text-[#0F5132]" />
            Supplier Trust Link
          </Link>
          <button
            type="button"
            onClick={handleDownloadFinalityReceipt}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#EFECE6] border border-[#E5E1D8] text-xs font-semibold text-[#18181B]"
          >
            <Download className="h-3.5 w-3.5" />
            KRA eTIMS Receipt
          </button>
        </div>
      </div>

      {/* 5-Stage Horizontal "Mockup to Finality" Settlement Pipeline */}
      <section className="zawira-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
              End-to-End Settlement to Finality Pipeline
            </p>
            <h2 className="text-sm font-bold text-[#18181B] mt-0.5">
              {autoPlayLabel ??
                (order.state === TradeState.SETTLED_RELEASED
                  ? 'Terminal Fiat Finality Confirmed · $0.00 Double-Entry Variance'
                  : 'Track & execute every compliance, onchain finality, and settlement stage')}
            </h2>
          </div>

          {!isTerminal && !isQuarantined && order.state !== TradeState.DISPUTED_MULTISIG && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isOnchainBusy || autoPlaying}
                onClick={() => simulateNextStep(order.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#18181B] bg-white hover:bg-[#F7F5F0] disabled:opacity-45 text-xs font-semibold text-[#18181B] transition-colors"
              >
                <FastForward className="h-3.5 w-3.5" />
                Simulate Next Finality Step
              </button>
              <button
                type="button"
                disabled={isOnchainBusy || autoPlaying}
                onClick={handleAutoPlay}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-xs font-semibold text-white transition-colors"
              >
                {autoPlaying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Auto-Playing to Finality...
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Auto-Play to Finality
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* 5 Horizontal Stage Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {finalityStages.map((stage) => {
            const done =
              order.state === TradeState.SETTLED_RELEASED ||
              order.state === TradeState.SETTLED_SPLIT ||
              currentStage > stage.num;
            const active = !done && currentStage === stage.num && !isTerminal;
            return (
              <div
                key={stage.num}
                className={`rounded-xl border p-3.5 space-y-1.5 transition-all ${
                  done
                    ? 'border-[#A7F3D0] bg-[#ECFDF5]/60'
                    : active
                      ? 'border-[#18181B] bg-white shadow-sm'
                      : 'border-[#E7E5DF] bg-[#FAF9F6] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#18181B]">
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#0F5132]" />
                    ) : (
                      <span className="h-4 w-4 rounded-full border border-[#18181B] inline-flex items-center justify-center text-[10px]">
                        {stage.num}
                      </span>
                    )}
                    {stage.timing}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#18181B] leading-snug">{stage.title}</p>
                <p className="font-mono text-[10px] text-[#64615B] truncate">{stage.detail}</p>
              </div>
            );
          })}
        </div>

        {/* Arc Network Finality Bar */}
        {latestTx && (
          <div className="rounded-xl border border-[#E7E5DF] bg-[#F7F5F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-2 text-[#64615B]">
              <Sparkles className="h-3.5 w-3.5 text-[#0F5132]" />
              <span>
                Latest Onchain Finality: <strong className="text-[#18181B]">{latestTx.action}</strong>{' '}
                · <span className="font-mono-num">&lt;0.5s</span> ·{' '}
                <span className="font-mono-num">~$0.004 USDC Gas</span>
              </span>
            </span>
            <a
              href={latestTx.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#18181B] hover:underline"
            >
              ArcScan: {latestTx.txHash.slice(0, 10)}...{latestTx.txHash.slice(-6)}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </section>

      {/* Terminal Fiat Finality Certificate (when Settled) */}
      {(order.state === TradeState.SETTLED_RELEASED ||
        order.state === TradeState.SETTLED_SPLIT ||
        order.state === TradeState.SETTLED_REFUNDED) && (
        <section className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-center text-[#0F5132] shrink-0">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5132]">
                  Terminal Fiat Finality Certificate · Irreversible Settlement
                </p>
                <h3 className="text-lg font-bold text-[#18181B] mt-0.5">
                  {order.state === TradeState.SETTLED_REFUNDED
                    ? `Option B Refund Completed — ${formatUsd(order.principalUsd + order.fxFeeUsd)} Returned`
                    : isClosedLoop
                      ? `${formatUsd(order.principalUsd)} Credited to ${order.supplierCompany} Zawira Wallet`
                      : `${formatPayoutFiat(order.supplierPayoutFiat, order.payoutCurrency)} Settled Onshore to ${order.supplierCompany}`}
                </h3>
                <p className="text-xs text-[#0F5132] mt-1">
                  Double-entry ledger verified at <strong>$0.00 variance</strong> · Client Float
                  Yield: <strong>$0.00</strong> · KRA 2026 Excise (10%) &amp; VAT (16%) itemized.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadFinalityReceipt}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold transition-colors shrink-0"
            >
              <Download className="h-4 w-4" />
              Download KRA eTIMS &amp; Finality Receipt
            </button>
          </div>
        </section>
      )}

      {/* Quarantine Alert */}
      {isQuarantined && (
        <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-5 flex items-start gap-3 text-xs text-[#BE123C]">
          <Ban className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">
              QUARANTINED_COMPLIANCE — Mid-Transit TOCTOU Sanctions Block
            </p>
            <p className="mt-1 leading-relaxed">
              {order.compliance.quarantineReason ??
                'TRM Labs pre-release screening flagged a counterparty risk. All standard release and refund mutations deterministically revert pending regulatory clearance.'}
            </p>
          </div>
        </div>
      )}

      {actionError && (
        <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Main 2-Column Operations + Audit Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Contextual State Actions & Timeline */}
        <div className="lg:col-span-7 space-y-5">
          {/* STATE 0: CREATED — Approval & Funding Panel */}
          {order.state === TradeState.CREATED && (
            <div className="zawira-card p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#18181B]">
                  Step 1: Approval &amp; Segregated Funding
                </h3>
                <span className="font-mono text-xs text-[#64615B]">
                  {rfqExpired ? (
                    <span className="text-[#BE123C] font-semibold">RFQ Quote Expired</span>
                  ) : (
                    `RFQ Lock: ${formatCountdown(order.rfq.expiresAtMs, nowMs)}`
                  )}
                </span>
              </div>

              {/* Maker-Checker Status */}
              {!makerCheckerDone ? (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#92400E]">
                    <p className="font-semibold">
                      Maker-Checker RBAC Approval Required (&gt; $5,000)
                    </p>
                    <p className="mt-0.5">
                      Needs CFO WebAuthn Passkey + Meta WhatsApp HMAC-SHA256 confirmation.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeRole !== 'CFO') setActiveRole('CFO');
                        const res = approveMakerChecker(order.id);
                        if (!res.ok) setActionError(res.message);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-[#27272A]"
                    >
                      Approve as CFO (Passkey + WhatsApp)
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs text-[#0F5132] flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>
                    Maker-Checker 2-of-3 Approved{' '}
                    {order.makerChecker.passkeyAssertionId
                      ? `(${order.makerChecker.passkeyAssertionId})`
                      : ''}
                  </span>
                </div>
              )}

              {/* Funding Rail Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#64615B]">Funding Rail</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'ZAWIRA_BALANCE', label: 'Zawira Wallet' },
                      { id: 'RTGS', label: 'Corporate RTGS' },
                      { id: 'PESALINK', label: 'PesaLink Corp' },
                      { id: 'MPESA_DARAJA', label: 'M-Pesa Daraja' },
                    ] as { id: FundingRail; label: string }[]
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setOrderFundingRail(order.id, r.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        order.fundingRail === r.id
                          ? 'bg-[#18181B] border-[#18181B] text-white'
                          : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#18181B] hover:border-[#18181B]'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                {!railCheck.ok && (
                  <p className="text-xs font-medium text-[#BE123C]">{railCheck.message}</p>
                )}
              </div>

              {order.lastPaymentError && (
                <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs text-[#BE123C]">
                  {order.lastPaymentError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isOnchainBusy || !makerCheckerDone || rfqExpired || !railCheck.ok}
                  onClick={() => runAction(() => fundOrder(order.id))}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 text-white text-xs font-semibold"
                >
                  <Landmark className="h-4 w-4" />
                  {order.mode === 'MODE_1_DIRECT'
                    ? 'Fund & Execute Atomic Settlement'
                    : 'Fund & Lock Escrow on Arc'}
                </button>
                <button
                  type="button"
                  disabled={isOnchainBusy || !makerCheckerDone}
                  onClick={() => runAction(() => fundOrder(order.id, { simulateBankFailure: true }))}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-white hover:border-[#BE123C] text-xs font-medium text-[#64615B] hover:text-[#BE123C]"
                >
                  Simulate Failed Bank Wire (RTGS-402)
                </button>
                <button
                  type="button"
                  disabled={isOnchainBusy}
                  onClick={() => runAction(() => cancelOrder(order.id))}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-white hover:border-[#18181B] text-xs font-medium text-[#64615B]"
                >
                  Cancel ($0 Ledger)
                </button>
              </div>
            </div>
          )}

          {/* STATE 2/3: FUNDED_IN_TRANSIT or CUSTOMS_HOLD_EXTENDED */}
          {(order.state === TradeState.FUNDED_IN_TRANSIT ||
            order.state === TradeState.CUSTOMS_HOLD_EXTENDED) && (
            <div className="zawira-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#18181B]">
                  In-Transit Escrow Protection &amp; Physical Milestones
                </h3>
                {order.lockExpirationMs && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-[#64615B]">
                    <Clock className="h-3.5 w-3.5" />
                    Lock Expiry: {formatCountdown(order.lockExpirationMs, nowMs)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  to="/consolidator"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold"
                >
                  <Container className="h-4 w-4" />
                  Open Consolidator Verification Portal
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>

                <button
                  type="button"
                  disabled={isOnchainBusy}
                  onClick={() => {
                    if (activeRole !== 'CLEARING_AGENT') setActiveRole('CLEARING_AGENT');
                    runAction(() =>
                      extendCustomsHold(order.id, `KRA-SIMBA-HOLD-${order.customsExtensionsUsed + 1}`)
                    );
                  }}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-white hover:border-[#18181B] text-xs font-semibold text-[#18181B]"
                >
                  Extend Customs Hold +30d ({order.customsExtensionsUsed}/2)
                </button>

                <button
                  type="button"
                  disabled={isOnchainBusy}
                  onClick={() => runAction(() => claimTimeoutRefund(order.id))}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-white hover:border-[#B45309] text-xs font-semibold text-[#B45309]"
                >
                  Claim Option B Timeout Refund
                </button>
              </div>
            </div>
          )}

          {/* STATE 4: INSPECTION_WINDOW */}
          {order.state === TradeState.INSPECTION_WINDOW && (
            <div className="zawira-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#18181B]">
                  Buyer Inspection Window ({order.inspectionWindowHours}h)
                </h3>
                {order.inspectionDeadlineMs && (
                  <span className="font-mono text-xs font-semibold text-[#B45309]">
                    Auto-Release In: {formatCountdown(order.inspectionDeadlineMs, nowMs)}
                  </span>
                )}
              </div>

              <p className="text-xs text-[#64615B]">
                Confirm satisfactory delivery to release funds immediately, or raise a 2-of-3
                multi-sig dispute (which immediately freezes all auto-release timers).
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isOnchainBusy}
                  onClick={() => {
                    if (activeRole !== 'CFO') setActiveRole('CFO');
                    runAction(() => confirmDeliveryAndRelease(order.id));
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm Delivery &amp; Release Funds
                </button>
              </div>

              <div className="border-t border-[#EFECE6] pt-4 space-y-2.5">
                <label className="text-xs font-semibold text-[#BE123C]">
                  Commercial Issue? Open 2-of-3 Multi-Sig Dispute (Freezes Timers)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    className="flex-1 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B]"
                  />
                  <button
                    type="button"
                    disabled={isOnchainBusy}
                    onClick={async () => {
                      const ok = await runAction(() =>
                        raiseDispute(
                          order.id,
                          disputeReason,
                          `Mombasa-Unstuffing-Damage-${order.orderRef}.jpg`,
                          'image/jpeg'
                        )
                      );
                      if (ok) navigate(`/app/disputes/${order.id}`);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-xs font-semibold hover:bg-[#FFE4E6] shrink-0"
                  >
                    <Scale className="h-3.5 w-3.5" />
                    Raise Dispute
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STATE 5: DISPUTED_MULTISIG */}
          {order.state === TradeState.DISPUTED_MULTISIG && (
            <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-[#BE123C]">
                <p className="font-bold text-sm">
                  DISPUTED_MULTISIG — Timers Strictly Frozen
                </p>
                <p className="mt-1">
                  7-day SHA-256 evidence window active. Requires 2-of-3 multi-sig ruling (1.00%
                  Arbitration Neutrality Fee).
                </p>
              </div>
              <Link
                to={`/app/disputes/${order.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#18181B] text-white text-xs font-semibold"
              >
                <Scale className="h-4 w-4" />
                Open 2-of-3 Arbitration Room →
              </Link>
            </div>
          )}

          {/* Chronological State Transition Timeline */}
          <div className="zawira-card p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#18181B]">
              Deterministic State Audit Timeline ({order.history.length} events)
            </h3>
            <ol className="space-y-3">
              {order.history.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-xl border border-[#EFECE6] bg-[#FAF9F6] px-4 py-3 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#18181B]">{ev.actorName}</span>
                    <span className="font-mono text-[10px] text-[#64615B]">
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[#64615B] leading-relaxed">{ev.summary}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Financial Summary & Compliance Proofs */}
        <aside className="lg:col-span-5 space-y-5">
          {/* Financial Breakdown */}
          <div className="zawira-card p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#18181B]">Order Financial Summary</h3>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#64615B]">Principal</dt>
                <dd className="font-mono-num font-bold text-[#18181B]">
                  {formatUsd(order.principalUsd)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64615B]">Zawira Fee (FX + Escrow)</dt>
                <dd className="font-mono-num font-semibold text-[#18181B]">
                  {formatUsd(order.blendedFeeUsd)}
                </dd>
              </div>
              <div className="flex justify-between text-[#64615B]">
                <dt>KRA 10% Excise + 16% VAT</dt>
                <dd className="font-mono-num">{formatUsd(order.totalTaxUsd)}</dd>
              </div>
              <div className="h-px bg-[#EFECE6]" />
              <div className="flex justify-between font-bold text-[#18181B]">
                <dt>Beneficiary Settlement</dt>
                <dd className="font-mono-num">
                  {isClosedLoop
                    ? `${formatUsd(order.principalUsd)} USD`
                    : formatPayoutFiat(order.supplierPayoutFiat, order.payoutCurrency)}
                </dd>
              </div>
              <div className="flex justify-between text-[11px] text-[#64615B]">
                <dt>Client Escrow Float Yield</dt>
                <dd className="font-mono-num font-semibold text-[#0F5132]">
                  $0.00 (VASP Ring-Fenced)
                </dd>
              </div>
            </dl>
          </div>

          {/* Compliance & Onchain Verification Drawer */}
          <div className="zawira-card p-6 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#18181B]">
              <Lock className="h-4 w-4 text-[#0F5132]" />
              Compliance &amp; Travel Rule Proofs
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#64615B]">TRM Labs #1 (Funding)</dt>
                <dd className="font-mono font-semibold text-[#18181B]">
                  {order.compliance.trmFundingStatus}
                  {order.compliance.trmFundingRiskScore !== undefined
                    ? ` (${order.compliance.trmFundingRiskScore}/100)`
                    : ''}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64615B]">TRM Labs #2 (Pre-Release TOCTOU)</dt>
                <dd
                  className={`font-mono font-semibold ${
                    order.compliance.trmPreReleaseStatus === 'FLAGGED'
                      ? 'text-[#BE123C]'
                      : order.compliance.trmPreReleaseStatus === 'CLEAR'
                        ? 'text-[#0F5132]'
                        : 'text-[#64615B]'
                  }`}
                >
                  {order.compliance.trmPreReleaseStatus}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64615B]">Notabene FATF IVMS 101</dt>
                <dd className="font-mono text-[11px] text-[#18181B]">
                  {order.compliance.notabeneTransferId ?? 'Attached at Funding'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64615B]">Physical SHA-256 Attestations</dt>
                <dd className="font-mono-num font-semibold text-[#18181B]">
                  {order.attestations.length} anchored
                </dd>
              </div>
            </dl>

            {order.onchainTxs.length > 0 && (
              <div className="border-t border-[#EFECE6] pt-3 space-y-1.5">
                <p className="text-[11px] font-semibold text-[#64615B]">
                  Arc Testnet Transactions ({order.onchainTxs.length})
                </p>
                {order.onchainTxs.map((tx) => (
                  <a
                    key={tx.id}
                    href={tx.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-lg bg-[#FAF9F6] border border-[#EFECE6] px-2.5 py-1.5 text-[11px] hover:border-[#18181B]"
                  >
                    <span className="font-medium text-[#18181B] truncate">{tx.action}</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[#64615B] shrink-0">
                      {tx.txHash.slice(0, 8)}...
                      <ExternalLink className="h-3 w-3" />
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};