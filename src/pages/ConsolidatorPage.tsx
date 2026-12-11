import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Camera,
  CheckCircle2,
  Clock,
  Container,
  Lock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { COMPLIANCE_LIMITS } from '@/config/constants';
import { validateNoRawPdfUpload } from '@/engine/stateMachine';
import {
  StatusBadge,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState } from '@/types/domain';

export const ConsolidatorPage: React.FC = () => {
  const authSession = useZawiraStore((s) => s.authSession);
  const logisticsAccounts = useZawiraStore((s) => s.logisticsAccounts);
  const orders = useZawiraStore((s) => s.orders);
  const isOnchainBusy = useZawiraStore((s) => s.isOnchainBusy);
  const submitOriginAttestation = useZawiraStore((s) => s.submitOriginAttestation);
  const submitArrivalAttestation = useZawiraStore((s) => s.submitArrivalAttestation);
  const extendCustomsHold = useZawiraStore((s) => s.extendCustomsHold);

  const currentGatekeeper =
    authSession?.kind === 'LOGISTICS'
      ? logisticsAccounts.find((l) => l.id === authSession.logisticsId) ?? null
      : null;

  const isConsolidator = currentGatekeeper?.roleKind === 'CONSOLIDATOR';
  const isClearingAgent = currentGatekeeper?.roleKind === 'CLEARING_AGENT';

  const mode2Orders = orders.filter((o) => o.mode === 'MODE_2_ESCROW');
  const actionable = mode2Orders.filter(
    (o) =>
      o.state === TradeState.FUNDED_IN_TRANSIT ||
      o.state === TradeState.CUSTOMS_HOLD_EXTENDED
  );

  const [selectedId, setSelectedId] = useState(
    actionable[0]?.id ?? mode2Orders[0]?.id ?? ''
  );
  const selected =
    mode2Orders.find((o) => o.id === selectedId) ?? actionable[0] ?? mode2Orders[0];

  const [viewMode, setViewMode] = useState<'CONSOLIDATOR' | 'CLEARING_AGENT'>(
    isClearingAgent ? 'CLEARING_AGENT' : 'CONSOLIDATOR'
  );
  const activeTab: 'CONSOLIDATOR' | 'CLEARING_AGENT' = currentGatekeeper
    ? currentGatekeeper.roleKind
    : viewMode;

  const [checkCartons, setCheckCartons] = useState(true);
  const [checkSku, setCheckSku] = useState(true);
  const [checkSeal, setCheckSeal] = useState(true);
  const [fileName, setFileName] = useState('WR-GZ-Baiyun-geotagged-seal.jpg');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [notes, setNotes] = useState(
    'Cartons matched against proforma packing list; tamper-evident container seal photographed with GPS watermark.'
  );
  const [customsNotice, setCustomsNotice] = useState(
    'KPA Mombasa Customs Verification Hold Notice #KPA-2026-881'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const checklistComplete = checkCartons && checkSku && checkSeal;
  const pdfBlocked = !validateNoRawPdfUpload(fileName, mimeType).ok;

  const revShareOrders = mode2Orders.filter((o) => o.consolidatorRevShareUsd > 0);
  const earnedRevShare = revShareOrders
    .filter((o) => o.state === TradeState.SETTLED_RELEASED || o.state === TradeState.SETTLED_SPLIT)
    .reduce((acc, o) => acc + o.consolidatorRevShareUsd, 0);
  const pendingRevShare = revShareOrders
    .filter(
      (o) =>
        o.state === TradeState.FUNDED_IN_TRANSIT ||
        o.state === TradeState.CUSTOMS_HOLD_EXTENDED ||
        o.state === TradeState.INSPECTION_WINDOW
    )
    .reduce((acc, o) => acc + o.consolidatorRevShareUsd, 0);

  const handleFilePick = (name: string, type: string, sizeBytes?: number) => {
    setSuccessMsg(null);
    const guard = validateNoRawPdfUpload(name, type, sizeBytes);
    setFileName(name);
    setMimeType(type);
    setErrorMsg(guard.ok ? null : guard.message!);
  };

  const handleOriginSubmit = async () => {
    if (!selected) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await submitOriginAttestation(selected.id, {
      fileName,
      mimeType,
      locationLabel: currentGatekeeper?.hub ?? selected.consolidatorHub,
      geoCoordinates: '23.1579° N, 113.2732° E',
      notes,
      checklistConfirmed: checklistComplete,
    });
    if (!res.ok) setErrorMsg(res.message);
    else setSuccessMsg(res.message);
  };

  const handleArrivalSubmit = async () => {
    if (!selected) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await submitArrivalAttestation(selected.id, {
      fileName,
      mimeType,
      locationLabel: 'Port of Mombasa — Berth 19 ICD Gate',
      geoCoordinates: '4.0435° S, 39.6682° E',
      notes,
    });
    if (!res.ok) setErrorMsg(res.message);
    else setSuccessMsg(res.message);
  };

  const handleCustomsExtend = async () => {
    if (!selected) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await extendCustomsHold(selected.id, customsNotice);
    if (!res.ok) setErrorMsg(res.message);
    else setSuccessMsg(res.message);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
            Surface 2 · Tier B Physical Cargo Verification
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B] mt-0.5">
            Consolidator &amp; Clearing Agent Portal
          </h1>
          <p className="text-xs text-[#64615B] mt-1">
            Anchor geotagged SHA-256 Warehouse Receipts on Arc Testnet · 100% Raw PDF Ban enforced
          </p>
        </div>

        {!currentGatekeeper && (
          <div className="inline-flex p-1 rounded-xl bg-[#EFECE6] border border-[#E5E1D8]">
            <button
              type="button"
              onClick={() => setViewMode('CONSOLIDATOR')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'CONSOLIDATOR'
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#64615B] hover:text-[#18181B]'
              }`}
            >
              Guangzhou / Yiwu Consolidator
            </button>
            <button
              type="button"
              onClick={() => setViewMode('CLEARING_AGENT')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'CLEARING_AGENT'
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#64615B] hover:text-[#18181B]'
              }`}
            >
              Mombasa Clearing Agent
            </button>
          </div>
        )}
      </div>

      {/* Tier B Gatekeeper Verification Status Banner */}
      {currentGatekeeper ? (
        <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-center text-[#0F5132] shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#18181B]">{currentGatekeeper.companyName}</span>
                <span className="font-mono rounded-full bg-white border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                  {currentGatekeeper.gatekeeperId}
                </span>
                <span className="rounded-full bg-[#0F5132] text-white px-2 py-0.5 text-[10px] font-semibold">
                  {isConsolidator ? 'Authorized Origin Consolidator' : 'Authorized Mombasa Clearing Agent'}
                </span>
              </div>
              <p className="text-[#0F5132] mt-1">
                Hub: <strong>{currentGatekeeper.hub}</strong> · License:{' '}
                <span className="font-mono">{currentGatekeeper.licenseNumber}</span> · Payout Bank:{' '}
                <span>{currentGatekeeper.payoutBankDetails}</span>
              </p>
            </div>
          </div>

          <Link
            to="/login?redirect=/consolidator"
            className="text-xs font-semibold text-[#0F5132] underline underline-offset-4 hover:text-[#18181B]"
          >
            Switch Logistics Hub →
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF3C7] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 text-xs text-[#92400E]">
            <ShieldAlert className="h-5 w-5 text-[#B45309] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#92400E]">
                Read-Only Preview — Registered Tier B Logistics Gatekeeper Required
              </p>
              <p className="mt-0.5 text-[#B45309]">
                Only registered Tier B Cargo Consolidators (<code>ZWR-LOG-771204</code>) and
                Mombasa Clearing Agents (<code>ZWR-LOG-882910</code>) can submit geotagged SHA-256
                attestations or trigger +30d customs extensions.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/login?redirect=/consolidator"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold"
            >
              <Lock className="h-3.5 w-3.5" />
              Sign In as Gatekeeper
            </Link>
            <Link
              to="/signup?type=logistics"
              className="px-3.5 py-2 rounded-xl bg-white border border-[#E5E1D8] hover:border-[#18181B] text-[#18181B] text-xs font-semibold"
            >
              Register Partner
            </Link>
          </div>
        </div>
      )}

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Assigned Mode 2 Shipments & 0.25% Rev-Share Summary */}
        <div className="lg:col-span-4 space-y-5">
          <div className="zawira-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64615B]">
                <Wallet className="h-3.5 w-3.5 text-[#0F5132]" />
                0.25% Embedded Rev-Share Ledger
              </span>
              <span className="font-mono text-[10px] text-[#0F5132] font-semibold">
                25 bps / Trade
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-3">
                <p className="text-[10px] text-[#64615B] uppercase font-semibold">Earned</p>
                <p className="font-mono-num text-base font-bold text-[#18181B] mt-0.5">
                  {formatUsd(earnedRevShare)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-3">
                <p className="text-[10px] text-[#64615B] uppercase font-semibold">Pending</p>
                <p className="font-mono-num text-base font-bold text-[#18181B] mt-0.5">
                  {formatUsd(pendingRevShare)}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
              Assigned Mode 2 Shipments ({mode2Orders.length})
            </p>
            {mode2Orders.map((o) => {
              const isSelected = selected?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(o.id);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`w-full text-left rounded-2xl p-4 border transition-all space-y-2 ${
                    isSelected
                      ? 'bg-white border-[#18181B] shadow-[0_2px_6px_rgba(24,24,27,0.06)]'
                      : 'bg-white/75 border-[#E7E5DF] hover:border-[#BDB7AB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold text-[#18181B]">
                      {o.orderRef}
                    </span>
                    <StatusBadge state={o.state} />
                  </div>
                  <p className="text-xs font-medium text-[#18181B] truncate">{o.supplierCompany}</p>
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-[#64615B]">
                    <span>{o.incoterm.replace(/_/g, ' ')}</span>
                    <span className="font-semibold text-[#18181B]">{formatUsd(o.principalUsd)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Physical Verification & Attestation Panel */}
        <div className="lg:col-span-8 space-y-5">
          {selected && (
            <div className="zawira-card p-6 lg:p-7 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-[#E7E5DF]">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="font-mono-num text-lg font-bold text-[#18181B]">
                      {selected.orderRef}
                    </h2>
                    <StatusBadge state={selected.state} showId />
                  </div>
                  <p className="text-xs text-[#18181B] font-medium mt-1">
                    {selected.cargoDescription}
                  </p>
                  <p className="text-xs text-[#64615B] mt-0.5">
                    {selected.supplierCompany} · Payout{' '}
                    <span className="font-mono-num text-[#18181B] font-semibold">
                      {formatPayoutFiat(selected.supplierPayoutFiat, selected.payoutCurrency)}
                    </span>
                  </p>
                </div>

                <div className="text-right text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-2.5 py-1 font-mono text-[11px] text-[#18181B]">
                    <MapPin className="h-3 w-3 text-[#0F5132]" />
                    {activeTab === 'CONSOLIDATOR' ? 'Guangzhou / Yiwu Origin' : 'Mombasa Port / ICD'}
                  </span>
                </div>
              </div>

              {/* Feedback Banners */}
              {errorMsg && (
                <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-xs text-[#BE123C] flex items-start gap-2.5 font-medium">
                  <Ban className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-xs text-[#0F5132] flex items-start gap-2.5 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Packing-List Physical Inspection Checklist */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                  1. Physical Packing-List Checklist
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  {[
                    { label: 'Carton Count Matched', checked: checkCartons, set: setCheckCartons },
                    { label: 'SKU & Spec Verified', checked: checkSku, set: setCheckSku },
                    { label: 'Container Seal Intact', checked: checkSeal, set: setCheckSeal },
                  ].map((item) => (
                    <label
                      key={item.label}
                      className="flex items-center gap-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => item.set(e.target.checked)}
                        className="h-4 w-4 accent-[#18181B]"
                      />
                      <span className="font-medium text-[#18181B]">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Geotagged Photo / Video Uploader with 100% Raw PDF Ban */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                    2. Geotagged SHA-256 Proof Upload (100% Raw PDF Ban)
                  </p>
                  <span className="text-[11px] font-mono text-[#0F5132]">
                    Allowed: .jpg · .png · .mp4 · .json
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleFilePick('WR-GZ-Baiyun-geotagged-seal.jpg', 'image/jpeg')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E1D8] bg-white hover:border-[#18181B] text-xs font-medium text-[#18181B]"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#0F5132]" />
                    Attach Geotagged Photo (.jpg)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFilePick('Container-Unstuffing-Walkthrough.mp4', 'video/mp4')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E1D8] bg-white hover:border-[#18181B] text-xs font-medium text-[#18181B]"
                  >
                    <Container className="h-3.5 w-3.5 text-[#18181B]" />
                    Attach Cargo Video (.mp4)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFilePick('Forged-Scan-Warehouse-Receipt.pdf', 'application/pdf')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] text-xs font-semibold text-[#BE123C]"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Test Raw .pdf Upload (Blocked)
                  </button>
                </div>

                <div className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <span className="font-mono text-[#18181B] truncate">{fileName}</span>
                  <span className="font-mono text-[11px] text-[#64615B] shrink-0">{mimeType}</span>
                </div>

                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Action Controls by Gatekeeper Hub */}
              {activeTab === 'CONSOLIDATOR' ? (
                <div className="pt-2 border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#64615B]">
                    {selected.incoterm === 'FOB_LOADING_PORT'
                      ? 'FOB Origin: Triggers pre-release TOCTOU check & instant settlement.'
                      : 'DAP/CIF Origin: Anchors origin Warehouse Receipt; Mombasa agent handles arrival.'}
                  </p>
                  <button
                    type="button"
                    disabled={isOnchainBusy || !isConsolidator || pdfBlocked || !checklistComplete}
                    onClick={handleOriginSubmit}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Anchor SHA-256 Origin Warehouse Receipt
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-[#EFECE6] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#64615B]">
                      Mombasa Arrival Proof routes DAP/CIF cargo into the{' '}
                      <strong>{selected.inspectionWindowHours}h INSPECTION_WINDOW</strong>.
                    </p>
                    <button
                      type="button"
                      disabled={isOnchainBusy || !isClearingAgent || pdfBlocked}
                      onClick={handleArrivalSubmit}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Submit Port Arrival Proof (Start Inspection)
                    </button>
                  </div>

                  {/* +30d Customs Hold Extension */}
                  <div className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B]">
                        <Clock className="h-3.5 w-3.5 text-[#B45309]" />
                        Mombasa Customs Hold Extension (+30 Days)
                      </span>
                      <span className="font-mono text-[11px] text-[#64615B]">
                        Used: {selected.customsExtensionsUsed} / {COMPLIANCE_LIMITS.MAX_CUSTOMS_EXTENSIONS}
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={customsNotice}
                        onChange={(e) => setCustomsNotice(e.target.value)}
                        className="flex-1 rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs text-[#18181B]"
                      />
                      <button
                        type="button"
                        disabled={isOnchainBusy || !isClearingAgent}
                        onClick={handleCustomsExtend}
                        className="px-4 py-2 rounded-xl border border-[#18181B] bg-white hover:bg-[#18181B] hover:text-white disabled:opacity-45 disabled:cursor-not-allowed text-[#18181B] text-xs font-semibold shrink-0 transition-colors"
                      >
                        Extend Lock +30d
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Anchored Attestations Log */}
              {selected.attestations.length > 0 && (
                <div className="border-t border-[#EFECE6] pt-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                    Anchored SHA-256 Attestations ({selected.attestations.length})
                  </p>
                  {selected.attestations.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#18181B]">{a.submittedByName}</span>
                        <span className="font-mono text-[10px] text-[#0F5132]">{a.type}</span>
                      </div>
                      <p className="font-mono text-[10px] text-[#64615B] break-all">
                        SHA-256: {a.sha256Hash}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};