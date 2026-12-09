import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Ban,
  MapPin,
  Clock,
  ShieldCheck,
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
  const {
    orders,
    activeRole,
    setActiveRole,
    isOnchainBusy,
    submitOriginAttestation,
    submitArrivalAttestation,
    extendCustomsHold,
  } = useZawiraStore();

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
  const isClearingView = activeRole === 'CLEARING_AGENT';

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

  const handleFilePick = (name: string, type: string) => {
    setSuccessMsg(null);
    const guard = validateNoRawPdfUpload(name, type);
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
      locationLabel: selected.consolidatorHub,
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
    <div className="space-y-7">
      {/* Header & Role Segmented Switch */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            Consolidator &amp; Clearing Verification
          </h1>
          <p className="text-xs text-[#64615B] mt-1">
            Anchor geotagged SHA-256 Warehouse Receipts on Arc Testnet · 100% Raw PDF Ban enforced
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#EFECE6] border border-[#E5E1D8]">
          <button
            type="button"
            onClick={() => setActiveRole('CONSOLIDATOR')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              !isClearingView
                ? 'bg-white text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.08)]'
                : 'text-[#64615B] hover:text-[#18181B]'
            }`}
          >
            Guangzhou / Yiwu Consolidator
          </button>
          <button
            type="button"
            onClick={() => setActiveRole('CLEARING_AGENT')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              isClearingView
                ? 'bg-white text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.08)]'
                : 'text-[#64615B] hover:text-[#18181B]'
            }`}
          >
            Mombasa Clearing Agent
          </button>
        </div>
      </div>

      {/* Warm Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Calm Shipment List */}
        <div className="lg:col-span-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
            Assigned Mode 2 Shipments ({mode2Orders.length})
          </p>
          <div className="space-y-2.5">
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

        {/* Right: Uncluttered Verification Card */}
        <div className="lg:col-span-8 space-y-6">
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
                <Link
                  to={`/app/orders/${selected.id}`}
                  className="text-xs font-medium text-[#64615B] hover:text-[#18181B]"
                >
                  Open Tracker →
                </Link>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 flex items-start gap-2.5 text-xs text-[#BE123C]">
                  <Ban className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 flex items-start gap-2.5 text-xs text-[#0F5132]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Step 1: Checklist */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-[#18181B]">
                  1. Physical Inspection Checklist
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { checked: checkCartons, set: setCheckCartons, label: 'Carton count & weight verified' },
                    { checked: checkSku, set: setCheckSku, label: 'SKU / serials match invoice' },
                    { checked: checkSeal, set: setCheckSeal, label: 'Container seal locked' },
                  ].map((item) => (
                    <label
                      key={item.label}
                      className="flex items-start gap-2.5 rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-3.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => item.set(e.target.checked)}
                        className="mt-0.5 accent-[#18181B]"
                      />
                      <span className="text-xs text-[#18181B]">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Step 2: SHA-256 Geotagged Uploader + Raw PDF Ban */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="text-xs font-bold text-[#18181B] flex items-center gap-1.5">
                    <Camera className="h-4 w-4 text-[#0F5132]" />
                    2. Geotagged SHA-256 Warehouse Receipt &amp; Photo
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
                    <Ban className="h-3 w-3" />
                    Raw PDFs Blocked
                  </span>
                </div>

                <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-3.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="file"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFilePick(f.name, f.type || 'application/octet-stream');
                      }}
                      className="text-xs text-[#64615B] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#E5E1D8] file:bg-white file:text-[#18181B] file:text-xs file:font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => handleFilePick('forged-warehouse-receipt.pdf', 'application/pdf')}
                      className="px-3 py-1.5 rounded-lg bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#BE123C] font-semibold text-[11px]"
                    >
                      Test Raw PDF (Blocked)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleFilePick(
                          isClearingView
                            ? 'MBA-Berth19-geotagged-arrival.jpg'
                            : 'WR-GZ-Baiyun-geotagged-seal.jpg',
                          'image/jpeg'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#EFECE6] border border-[#E5E1D8] text-[#18181B] font-medium text-[11px]"
                    >
                      Load Valid Photo
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#64615B]">
                    <span>File: {fileName}</span>
                    <span className="inline-flex items-center gap-1 text-[#0F5132]">
                      <MapPin className="h-3 w-3" />
                      {isClearingView
                        ? '4.0435° S, 39.6682° E (Mombasa)'
                        : '23.1579° N, 113.2732° E (Guangzhou)'}
                    </span>
                  </div>

                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-white border border-[#E5E1D8] rounded-xl px-3.5 py-2 text-xs text-[#18181B]"
                  />
                </div>
              </div>

              {isClearingView && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#64615B]">
                    KPA Customs Hold Notice Reference (if extending +30d)
                  </label>
                  <input
                    value={customsNotice}
                    onChange={(e) => setCustomsNotice(e.target.value)}
                    className="w-full bg-[#F7F5F0] border border-[#E5E1D8] rounded-xl px-3.5 py-2 text-xs text-[#18181B]"
                  />
                </div>
              )}

              {/* Step 3: Submit Milestone */}
              <div className="flex flex-wrap gap-3 pt-1">
                {!isClearingView ? (
                  <button
                    type="button"
                    disabled={isOnchainBusy}
                    onClick={handleOriginSubmit}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 text-white font-semibold text-xs"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {selected.incoterm === 'FOB_LOADING_PORT'
                      ? 'Submit SHA-256 Receipt & Release FOB'
                      : 'Anchor SHA-256 Origin Receipt'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isOnchainBusy}
                      onClick={handleArrivalSubmit}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 text-white font-semibold text-xs"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Attest Arrival → Start {selected.inspectionWindowHours}h Inspection
                    </button>
                    <button
                      type="button"
                      disabled={isOnchainBusy}
                      onClick={handleCustomsExtend}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A]/70 border border-[#FDE68A] text-[#B45309] font-semibold text-xs"
                    >
                      <Clock className="h-4 w-4" />
                      Extend Customs +30d ({selected.customsExtensionsUsed}/
                      {COMPLIANCE_LIMITS.MAX_CUSTOMS_EXTENSIONS})
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 0.25% Embedded Consolidator Revenue-Share Ledger */}
          <div className="zawira-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#18181B]">
                  Embedded Consolidator Revenue-Share (0.25%)
                </h3>
                <p className="text-xs text-[#64615B]">
                  Automatic $125.00 partner payout per settled $50,000 embedded Mode 2 trade.
                </p>
              </div>
              <div className="flex items-center gap-6 font-mono-num text-xs">
                <div>
                  <span className="block text-[10px] text-[#64615B]">EARNED</span>
                  <span className="text-base font-bold text-[#18181B]">
                    {formatUsd(earnedRevShare)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#64615B]">IN-FLIGHT</span>
                  <span className="text-base font-bold text-[#64615B]">
                    {formatUsd(pendingRevShare)}
                  </span>
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#E7E5DF] border-t border-[#E7E5DF]">
              {revShareOrders.map((o) => (
                <div
                  key={o.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-mono-num font-bold text-[#18181B] mr-2">
                      {o.orderRef}
                    </span>
                    <span className="text-[#64615B]">{o.consolidatorName}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono-num">
                    <StatusBadge state={o.state} />
                    <span className="font-bold text-[#0F5132]">
                      +{formatUsd(o.consolidatorRevShareUsd)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};