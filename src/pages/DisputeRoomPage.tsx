import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Scale,
  Ban,
  Bot,
  CheckCircle2,
  KeyRound,
  FilePlus2,
  Snowflake,
  AlertTriangle,
  Play,
} from 'lucide-react';
import { calculateDisputeSplit } from '@/engine/unitEconomics';
import { validateNoRawPdfUpload } from '@/engine/stateMachine';
import {
  StatusBadge,
  formatCountdown,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { runDemoScenario } from '@/store/scenarioRunner';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type DisputeOutcome } from '@/types/domain';

export const DisputeRoomPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    orders,
    isOnchainBusy,
    getNowMs,
    submitDisputeEvidence,
    signDisputeRuling,
    setBannerMessage,
  } = useZawiraStore();

  const disputedOrders = orders.filter((o) => Boolean(o.dispute));
  const order =
    orders.find((o) => o.id === id && o.dispute) ??
    disputedOrders[0] ??
    orders.find((o) => o.id === id);

  const [outcome, setOutcome] = useState<Exclude<DisputeOutcome, 'NONE'>>('PROPORTIONAL_SPLIT');
  const [sellerPct, setSellerPct] = useState<number>(85);
  const [evFile, setEvFile] = useState('Mombasa-surveyor-defect-report.jpg');
  const [evMime, setEvMime] = useState('image/jpeg');
  const [evDesc, setEvDesc] = useState(
    'Independent SGS Mombasa surveyor photo confirming 15% outer carton moisture damage.'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nowMs = getNowMs();

  const launchDisputeScenario = async () => {
    const res = await runDemoScenario('DAP_DISPUTE_85_15');
    setBannerMessage(res.message);
    if (res.orderId) navigate(`/app/disputes/${res.orderId}`);
  };

  if (!order || !order.dispute) {
    return (
      <div className="zawira-card p-12 text-center space-y-4 max-w-xl mx-auto">
        <Scale className="h-9 w-9 text-[#BE123C] mx-auto" />
        <h1 className="text-xl font-bold text-[#18181B]">No Active Commercial Dispute</h1>
        <p className="text-xs text-[#64615B] leading-relaxed">
          Raise a dispute on an order in Inspection Window, or trigger Scenario 3 to inspect the
          7-day SHA-256 evidence locker, RAG-LLM Copilot, and 2-of-3 85/15 split with 1.00%
          arbitration neutrality fee.
        </p>
        <button
          type="button"
          onClick={launchDisputeScenario}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs"
        >
          <Play className="h-4 w-4" />
          Launch Scenario 3 (DAP Dispute &amp; 85/15 Split)
        </button>
      </div>
    );
  }

  const dispute = order.dispute;
  const effectiveSellerBps =
    outcome === 'FULL_RELEASE' ? 10_000 : outcome === 'FULL_REFUND' ? 0 : sellerPct * 100;
  const splitMath = calculateDisputeSplit(order.principalUsd, effectiveSellerBps);
  const matchingSigs = dispute.signatures.filter(
    (s) => s.outcome === outcome && s.sellerBps === effectiveSellerBps
  );

  const handleEvidenceAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = await submitDisputeEvidence(order.id, {
      fileName: evFile,
      mimeType: evMime,
      description: evDesc,
    });
    if (!res.ok) setErrorMsg(res.message);
  };

  const handleSign = async (keyRole: 'BUYER' | 'SELLER' | 'ARBITRATOR') => {
    setErrorMsg(null);
    const res = await signDisputeRuling(order.id, keyRole, outcome, effectiveSellerBps);
    if (!res.ok) setErrorMsg(res.message);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-[#18181B]">
              2-of-3 Arbitration Room ·{' '}
              <span className="font-mono-num">{order.orderRef}</span>
            </h1>
            <StatusBadge state={order.state} showId />
          </div>
          <p className="text-xs text-[#64615B]">
            {order.buyerCompany} vs. {order.supplierCompany} · Disputed Principal{' '}
            <span className="font-mono-num text-[#18181B] font-semibold">
              {formatUsd(order.principalUsd)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {disputedOrders.length > 1 && (
            <select
              value={order.id}
              onChange={(e) => navigate(`/app/disputes/${e.target.value}`)}
              className="bg-white border border-[#E5E1D8] rounded-xl px-3 py-2 text-xs font-mono-num text-[#18181B]"
            >
              {disputedOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderRef} — {o.supplierCompany}
                </option>
              ))}
            </select>
          )}
          <Link
            to={`/app/orders/${order.id}`}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#EFECE6] border border-[#E5E1D8] text-xs font-semibold text-[#18181B]"
          >
            Back to Tracker
          </Link>
        </div>
      </div>

      {/* Frozen Timer Bar */}
      <div className="rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#BE123C]">
        <span className="inline-flex items-center gap-2 font-semibold">
          <Snowflake className="h-4 w-4 shrink-0" />
          {order.state === TradeState.DISPUTED_MULTISIG
            ? 'All auto-release & timeout timers strictly frozen · <48h Arbitrator Resolution SLA'
            : `Dispute settled (${dispute.resolvedOutcome}) · Terminal state reached`}
        </span>
        <span className="font-mono-num font-semibold">
          7-Day Evidence Window: {formatCountdown(dispute.evidenceDeadlineMs, nowMs)}
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 flex items-start gap-2.5 text-xs text-[#BE123C]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Copilot + Evidence Locker */}
        <div className="lg:col-span-6 space-y-6">
          <div className="zawira-card p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#0F5132]" />
                <h2 className="text-sm font-bold text-[#18181B]">RAG-LLM Logistics Copilot</h2>
              </div>
              <span className="font-mono-num text-[11px] px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
                {dispute.copilotConfidence}% Confidence
              </span>
            </div>
            <p className="text-xs text-[#64615B] leading-relaxed">{dispute.copilotSummary}</p>
            <div className="flex items-center justify-between pt-2 border-t border-[#E7E5DF]">
              <span className="text-xs font-mono-num font-semibold text-[#18181B]">
                Suggested: {dispute.copilotRecommendedSplitSellerBps / 100}% Seller /{' '}
                {(10_000 - dispute.copilotRecommendedSplitSellerBps) / 100}% Buyer
              </span>
              {order.state === TradeState.DISPUTED_MULTISIG && (
                <button
                  type="button"
                  onClick={() => {
                    setOutcome('PROPORTIONAL_SPLIT');
                    setSellerPct(dispute.copilotRecommendedSplitSellerBps / 100);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E5E1D8] text-[#18181B] font-semibold text-xs"
                >
                  Apply 85/15 Split
                </button>
              )}
            </div>
          </div>

          <div className="zawira-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#18181B] flex items-center gap-2">
                <FilePlus2 className="h-4 w-4 text-[#0F5132]" />
                SHA-256 Evidence Locker ({dispute.evidence.length})
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
                <Ban className="h-3 w-3" />
                Raw PDFs Blocked
              </span>
            </div>

            <div className="space-y-2.5">
              {dispute.evidence.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-3.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#18181B]">{ev.fileName}</span>
                    <span className="text-[10px] font-mono-num text-[#0F5132]">
                      {ev.submittedByRole}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64615B]">{ev.description}</p>
                  <p className="font-mono-num text-[10px] text-[#A19D94] truncate">
                    SHA-256: {ev.sha256Hash}
                  </p>
                </div>
              ))}
            </div>

            {order.state === TradeState.DISPUTED_MULTISIG && (
              <form onSubmit={handleEvidenceAdd} className="space-y-3 pt-3 border-t border-[#E7E5DF]">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const g = validateNoRawPdfUpload('unverified-claim.pdf', 'application/pdf');
                      setEvFile('unverified-claim.pdf');
                      setEvMime('application/pdf');
                      setErrorMsg(g.message ?? null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-[11px] font-semibold"
                  >
                    Test Raw PDF (Blocked)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setEvFile('Mombasa-surveyor-defect-report.jpg');
                      setEvMime('image/jpeg');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#F7F5F0] border border-[#E5E1D8] text-[#18181B] text-[11px] font-medium"
                  >
                    Load Geotagged Survey Photo
                  </button>
                </div>

                <input
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className="w-full bg-[#F7F5F0] border border-[#E5E1D8] rounded-xl px-3.5 py-2 text-xs text-[#18181B]"
                />
                <button
                  type="submit"
                  disabled={isOnchainBusy}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-[#EFECE6] border border-[#E5E1D8] text-[#18181B] font-semibold text-xs"
                >
                  Hash &amp; Anchor Evidence ({evFile})
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right: Split Calculator + 2-of-3 Signing */}
        <div className="lg:col-span-6">
          <div className="zawira-card p-6 space-y-5">
            <div>
              <h2 className="text-sm font-bold text-[#18181B]">
                Payout Calculator &amp; 1.00% Arbitration Neutrality Fee
              </h2>
              <p className="text-xs text-[#64615B] mt-0.5">
                Flat 1.00% fee deducted FIRST from gross principal before proportional split.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              {(
                [
                  { id: 'PROPORTIONAL_SPLIT', label: 'Proportional Split' },
                  { id: 'FULL_RELEASE', label: '100% Seller' },
                  { id: 'FULL_REFUND', label: '100% Buyer' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={order.state !== TradeState.DISPUTED_MULTISIG}
                  onClick={() => setOutcome(opt.id)}
                  className={`py-2 px-3 rounded-xl border font-semibold transition-colors ${
                    outcome === opt.id
                      ? 'bg-[#18181B] border-[#18181B] text-white'
                      : 'bg-[#F7F5F0] border-[#E5E1D8] text-[#64615B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {outcome === 'PROPORTIONAL_SPLIT' && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono-num font-bold text-[#18181B]">
                  <span>Seller: {sellerPct}%</span>
                  <span>Buyer: {100 - sellerPct}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  step={5}
                  disabled={order.state !== TradeState.DISPUTED_MULTISIG}
                  value={sellerPct}
                  onChange={(e) => setSellerPct(Number(e.target.value))}
                  className="w-full accent-[#18181B]"
                />
              </div>
            )}

            <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-2 text-xs font-mono-num">
              <div className="flex justify-between text-[#64615B]">
                <span className="font-sans">Gross Disputed Principal</span>
                <span className="text-[#18181B]">{formatUsd(splitMath.grossPrincipalUsd)}</span>
              </div>
              <div className="flex justify-between text-[#B45309] font-semibold">
                <span className="font-sans">Step 1 · −1.00% Arbitration Neutrality Fee</span>
                <span>−{formatUsd(splitMath.arbitrationFeeUsd)}</span>
              </div>
              <div className="flex justify-between text-[#18181B] border-t border-[#E5E1D8] pt-2">
                <span className="font-sans text-[#64615B]">Net Distributable Principal</span>
                <span className="font-semibold">{formatUsd(splitMath.netDistributableUsd)}</span>
              </div>
              <div className="flex justify-between text-[#18181B] font-bold">
                <span className="font-sans">Seller Payout ({splitMath.sellerBps / 100}%)</span>
                <span>
                  {formatUsd(splitMath.sellerPayoutUsd)} (
                  {formatPayoutFiat(
                    splitMath.sellerPayoutUsd * order.payoutRatePerUsd,
                    order.payoutCurrency
                  )}
                  )
                </span>
              </div>
              <div className="flex justify-between text-[#18181B] font-bold">
                <span className="font-sans">Buyer Refund ({splitMath.buyerBps / 100}%)</span>
                <span>{formatUsd(splitMath.buyerRefundUsd)}</span>
              </div>
            </div>

            {/* 2-of-3 Quorum Signing */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64615B] flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-[#18181B]" />
                  2-of-3 Multi-Sig Signatures
                </h3>
                <span className="font-mono-num text-xs font-bold text-[#0F5132]">
                  {matchingSigs.length} / 2 Quorum
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { key: 'ARBITRATOR', label: 'Key 3 · Arbitrator', sub: 'Zawira Ops' },
                    { key: 'BUYER', label: 'Key 1 · Buyer CFO', sub: 'Importer' },
                    { key: 'SELLER', label: 'Key 2 · Supplier', sub: 'Trust Link' },
                  ] as const
                ).map((k) => {
                  const hasSigned = matchingSigs.some((s) => s.keyRole === k.key);
                  return (
                    <button
                      key={k.key}
                      type="button"
                      disabled={
                        isOnchainBusy ||
                        order.state !== TradeState.DISPUTED_MULTISIG ||
                        hasSigned
                      }
                      onClick={() => handleSign(k.key)}
                      className={`p-3.5 rounded-xl border text-left transition-all disabled:opacity-60 ${
                        hasSigned
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F5132]'
                          : 'bg-[#F7F5F0] hover:bg-[#EFECE6] border-[#E5E1D8] text-[#18181B]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{k.label}</span>
                        {hasSigned && <CheckCircle2 className="h-4 w-4 text-[#0F5132]" />}
                      </div>
                      <p className="text-[10px] text-[#64615B] mt-0.5">
                        {hasSigned ? 'Signed onchain' : `Co-sign (${k.sub})`}
                      </p>
                    </button>
                  );
                })}
              </div>

              {order.state !== TradeState.DISPUTED_MULTISIG && (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 text-xs text-[#0F5132] flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-4 w-4" />
                    2-of-3 ruling settled · Ledger balanced ($0.00 variance)
                  </span>
                  <Link to="/app/ledger" className="underline font-bold">
                    Audit Ledger →
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};