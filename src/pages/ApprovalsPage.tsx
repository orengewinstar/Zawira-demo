import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  ShieldAlert,
  Fingerprint,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Lock,
  X,
  Smartphone,
  CheckCheck,
  Unlock,
} from 'lucide-react';
import {
  StatusBadge,
  formatCountdown,
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type TradeOrder } from '@/types/domain';

interface Modal2FAState {
  passkeyVerified: boolean;
  passkeyBusy: boolean;
  passkeyAssertionId: string | null;
  whatsappVerified: boolean;
  whatsappHmac: string | null;
  approvalCompleted: boolean;
  simSwapFrozen: boolean;
  simSwapTimestamp: string | null;
}

const initialModalState = (): Modal2FAState => ({
  passkeyVerified: false,
  passkeyBusy: false,
  passkeyAssertionId: null,
  whatsappVerified: false,
  whatsappHmac: null,
  approvalCompleted: false,
  simSwapFrozen: false,
  simSwapTimestamp: null,
});

function deterministicToken(seed: string, prefix: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `${prefix}-${hex}`;
}

export const ApprovalsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    orders,
    activeRole,
    setActiveRole,
    approveMakerChecker,
    setSelectedOrderId,
    getNowMs,
    sanctionedOrderIds,
    toggleOrderSanctionFlag,
    raiseWarRoomTicket,
    setBannerMessage,
    getCurrentBusiness,
  } = useZawiraStore();

  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<Modal2FAState>(initialModalState);
  const [frozenAuditNotes, setFrozenAuditNotes] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentBusiness = getCurrentBusiness();
  const nowMs = getNowMs();

  const pending = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.state === TradeState.CREATED &&
          o.makerChecker.required &&
          (!o.makerChecker.passkeySigned || !o.makerChecker.whatsappConfirmed)
      ),
    [orders]
  );

  const approved = useMemo(
    () =>
      orders.filter(
        (o) => o.makerChecker.passkeySigned && o.makerChecker.whatsappConfirmed
      ),
    [orders]
  );

  const activeOrder: TradeOrder | null = useMemo(
    () => (activeOrderId ? orders.find((o) => o.id === activeOrderId) ?? null : null),
    [activeOrderId, orders]
  );

  const isOrderFrozen = (orderId: string) =>
    Boolean(sanctionedOrderIds[orderId] || frozenAuditNotes[orderId]);

  const openApprovalModal = (order: TradeOrder) => {
    setErrorMsg(null);
    const frozen = isOrderFrozen(order.id);
    setActiveOrderId(order.id);
    setModalState({
      ...initialModalState(),
      simSwapFrozen: frozen,
      simSwapTimestamp: frozen ? frozenAuditNotes[order.id] ?? new Date(nowMs).toISOString() : null,
    });
  };

  const closeApprovalModal = () => {
    setActiveOrderId(null);
    setModalState(initialModalState());
  };

  const finalizeApproval = (order: TradeOrder) => {
    setErrorMsg(null);
    const res = approveMakerChecker(
      order.id,
      currentBusiness ? `${currentBusiness.legalName} CFO` : undefined
    );
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    setModalState((prev) => ({ ...prev, approvalCompleted: true }));
    setBannerMessage(
      `2-of-3 Maker-Checker CFO approval verified for ${order.orderRef} (WebAuthn + WhatsApp HMAC-SHA256).`
    );
  };

  const handleVerifyPasskey = () => {
    if (!activeOrder || modalState.simSwapFrozen || modalState.passkeyBusy) return;
    setErrorMsg(null);
    setModalState((prev) => ({ ...prev, passkeyBusy: true }));

    window.setTimeout(() => {
      const assertionId = deterministicToken(
        `${activeOrder.orderRef}-PASSKEY-${nowMs}`,
        'WEBAUTHN-FIDO2'
      );
      setModalState((prev) => {
        const next: Modal2FAState = {
          ...prev,
          passkeyBusy: false,
          passkeyVerified: true,
          passkeyAssertionId: assertionId,
        };
        if (next.whatsappVerified && !next.approvalCompleted) {
          window.setTimeout(() => finalizeApproval(activeOrder), 50);
        }
        return next;
      });
    }, 380);
  };

  const handleSimulateWhatsAppReply = () => {
    if (!activeOrder || modalState.simSwapFrozen) return;
    setErrorMsg(null);
    const hmacRef = deterministicToken(
      `${activeOrder.orderRef}-WA-HMAC-${activeOrder.principalUsd}`,
      'HMAC-SHA256'
    );

    setModalState((prev) => {
      const next: Modal2FAState = {
        ...prev,
        whatsappVerified: true,
        whatsappHmac: hmacRef,
      };
      if (next.passkeyVerified && !next.approvalCompleted) {
        window.setTimeout(() => finalizeApproval(activeOrder), 50);
      }
      return next;
    });
  };

  const handleSimulateSimSwapFreeze = () => {
    if (!activeOrder) return;
    const stamp = new Date(nowMs).toISOString();
    const auditLine = `SIM-Swap / IMSI change detected (Safaricom KE 639-02-****-4418 -> Unrecognized Device) at ${stamp}`;

    toggleOrderSanctionFlag(activeOrder.id, true);
    raiseWarRoomTicket(
      `[ANTI-HIJACK AUTO-FREEZE] SIM-Swap / Device Fingerprint Mismatch blocked CFO 2FA on ${activeOrder.orderRef} (${formatUsd(activeOrder.principalUsd)} to ${activeOrder.supplierCompany})`,
      activeOrder.orderRef
    );
    setFrozenAuditNotes((prev) => ({ ...prev, [activeOrder.id]: auditLine }));
    setModalState((prev) => ({
      ...prev,
      simSwapFrozen: true,
      simSwapTimestamp: stamp,
      whatsappVerified: false,
      whatsappHmac: null,
      approvalCompleted: false,
    }));
    setBannerMessage(
      `ANTI-HIJACK AUTO-FREEZE: Order ${activeOrder.orderRef} locked after SIM-Swap / Device change detection. Nairobi War Room alerted.`
    );
  };

  const handleClearSecurityFreeze = (order: TradeOrder) => {
    toggleOrderSanctionFlag(order.id, false);
    setFrozenAuditNotes((prev) => {
      const next = { ...prev };
      delete next[order.id];
      return next;
    });
    if (activeOrderId === order.id) {
      setModalState(initialModalState());
    }
    setBannerMessage(
      `Security hold cleared on ${order.orderRef} after out-of-band Nairobi War Room identity verification.`
    );
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
          Maker-Checker Approval Queue (&gt; $5,000)
        </h1>
        <p className="text-xs text-[#64615B] mt-1">
          Anti-WhatsApp-Hijack RBAC: CFO WebAuthn Passkey + Meta HMAC-SHA256 out-of-band
          confirmation required before segregated trust funding.
        </p>
      </div>

      {activeRole !== 'CFO' && (
        <div className="rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#B45309]">
          <span className="inline-flex items-center gap-2 font-medium">
            <Lock className="h-4 w-4 shrink-0" />
            Active role is <strong className="font-mono-num">{activeRole}</strong>. Only Importer
            CFO (Checker) can co-sign orders above $5,000.
          </span>
          <button
            type="button"
            onClick={() => setActiveRole('CFO')}
            className="px-3.5 py-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold transition-colors"
          >
            Switch to CFO Role
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-3.5 flex items-center gap-2 text-xs text-[#BE123C]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
          Awaiting CFO Co-Signature ({pending.length})
        </p>

        {pending.length === 0 ? (
          <div className="zawira-card p-10 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-[#0F5132] mx-auto" />
            <p className="text-sm font-semibold text-[#18181B]">No pending approvals</p>
            <p className="text-xs text-[#64615B]">
              Create a new $50,000 order to test the interactive CFO Passkey + WhatsApp HMAC-SHA256
              approval workflow.
            </p>
          </div>
        ) : (
          pending.map((o) => {
            const frozen = isOrderFrozen(o.id);
            return (
              <div
                key={o.id}
                className={`zawira-card p-6 space-y-4 ${
                  frozen ? 'border-[#FECDD3] bg-[#FFFDFD]' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono-num text-base font-bold text-[#18181B]">
                        {o.orderRef}
                      </span>
                      <StatusBadge state={o.state} showId />
                      <span className="font-mono-num text-[11px] px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                        RFQ Lock: {formatCountdown(o.rfq.expiresAtMs, nowMs)}
                      </span>
                      {frozen && (
                        <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          SECURITY FROZEN (ANTI-HIJACK)
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[#18181B]">{o.supplierCompany}</p>
                    <p className="text-xs text-[#64615B]">
                      Maker: {o.makerChecker.makerName} · Invoice {o.invoiceNumber}
                    </p>
                  </div>

                  <div className="text-right font-mono-num">
                    <p className="text-xl font-bold text-[#18181B]">{formatUsd(o.principalUsd)}</p>
                    <p className="text-xs text-[#64615B]">{formatKes(o.totalBuyerKesExclTax)}</p>
                    <p className="text-xs text-[#0F5132] font-semibold mt-0.5">
                      → {formatPayoutFiat(o.supplierPayoutFiat, o.payoutCurrency)}
                    </p>
                  </div>
                </div>

                {frozen ? (
                  <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-[#BE123C]">
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-bold">
                          Auto-Freeze Active — Suspected Device / SIM-Swap Hijack Blocked
                        </p>
                        <p className="text-[11px] text-[#9F1239]">
                          {frozenAuditNotes[o.id] ??
                            'Order locked by Zawira Anti-Hijack firewall. Nairobi 24/7 War Room ticket & Reg 22 WORM audit event logged.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleClearSecurityFreeze(o)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#FECDD3] hover:bg-[#FFF1F2] text-[#BE123C] font-semibold text-[11px] transition-colors"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      Clear Hold (War Room Verified)
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E7E5DF]">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64615B]">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F5F0] border border-[#E7E5DF]">
                        <Fingerprint className="h-3.5 w-3.5 text-[#18181B]" />
                        WebAuthn Hardware Passkey
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F5F0] border border-[#E7E5DF]">
                        <MessageSquare className="h-3.5 w-3.5 text-[#0F5132]" />
                        Meta WhatsApp HMAC-SHA256 2FA
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={activeRole !== 'CFO'}
                      onClick={() => openApprovalModal(o)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-40 text-white font-semibold text-xs transition-colors"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Approve (&gt; $5,000 2FA)
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Approved Audit History */}
      <div className="zawira-card p-6 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
          Verified Approval Audit Trail ({approved.length})
        </h3>
        <div className="divide-y divide-[#E7E5DF]">
          {approved.slice(0, 6).map((o) => (
            <div
              key={o.id}
              className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-mono-num font-bold text-[#18181B] mr-2">{o.orderRef}</span>
                <span className="text-[#64615B]">{o.supplierCompany}</span>
              </div>
              <div className="flex items-center gap-3 font-mono-num text-[11px]">
                <span className="text-[#0F5132]">
                  {o.makerChecker.passkeyAssertionId ?? 'PASSKEY-OK'}
                </span>
                <span className="text-[#64615B]">
                  {o.makerChecker.whatsappHmacRef ?? 'HMAC-OK'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrderId(o.id);
                    navigate(`/app/orders/${o.id}`);
                  }}
                  className="font-sans font-semibold text-[#18181B] hover:underline"
                >
                  Open
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive WhatsApp Out-of-Band 2FA & WebAuthn Passkey Split Modal */}
      {activeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18181B]/50 backdrop-blur-[2px]">
          <div className="w-full max-w-3xl bg-white rounded-2xl border border-[#E7E5DF] shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#F7F5F0] border-b border-[#E7E5DF] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-[#18181B] text-white flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#18181B]">
                    2-of-3 Maker-Checker CFO Out-of-Band Authorization
                  </h2>
                  <p className="text-[11px] text-[#64615B] font-mono-num">
                    {activeOrder.orderRef} · {formatUsd(activeOrder.principalUsd)} USD ·{' '}
                    {activeOrder.supplierCompany}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeApprovalModal}
                aria-label="Close 2FA modal"
                className="p-1.5 rounded-lg text-[#64615B] hover:text-[#18181B] hover:bg-[#EFECE6] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* SIM-Swap Freeze Crimson Banner */}
            {modalState.simSwapFrozen && (
              <div className="mx-6 mt-5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 flex items-start gap-3 text-xs text-[#BE123C]">
                <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">
                    ANTI-HIJACK AUTO-FREEZE TRIGGERED — ORDER LOCKED
                  </p>
                  <p className="text-[11px] text-[#9F1239] leading-relaxed">
                    Device / SIM-Swap change detected on registered CFO line (Safaricom KE IMSI
                    mismatch). Out-of-band approval has been aborted,{' '}
                    <strong className="font-mono-num">{activeOrder.orderRef}</strong> is frozen,
                    and a priority Reg 22 WORM security incident has been dispatched to the Nairobi
                    24/7 War Room.
                  </p>
                </div>
              </div>
            )}

            {/* Approval Complete Emerald Banner */}
            {modalState.approvalCompleted && (
              <div className="mx-6 mt-5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#0F5132]">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      2-of-3 Maker-Checker Co-Signature Complete
                    </p>
                    <p className="text-[11px] font-mono-num mt-0.5">
                      {modalState.passkeyAssertionId} · {modalState.whatsappHmac}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const id = activeOrder.id;
                    closeApprovalModal();
                    setSelectedOrderId(id);
                    navigate(`/app/orders/${id}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs transition-colors"
                >
                  Proceed to Trust Funding
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Split Two-Factor Verification Grid */}
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Pane A: WebAuthn Passkey */}
              <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0]/60 p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#64615B]">
                      Factor 1 · Hardware Biometric
                    </span>
                    {modalState.passkeyVerified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
                        <CheckCircle2 className="h-3 w-3" /> Verified
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFECE6] text-[#64615B]">
                        Pending
                      </span>
                    )}
                  </div>

                  <div className="flex items-start gap-3">
                    <div
                      className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border ${
                        modalState.passkeyVerified
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F5132]'
                          : 'bg-white border-[#E7E5DF] text-[#18181B]'
                      }`}
                    >
                      <Fingerprint className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#18181B]">
                        WebAuthn Passkey (FIDO2)
                      </p>
                      <p className="text-[11px] text-[#64615B] mt-0.5 leading-relaxed">
                        Sign cryptographic challenge using CFO TouchID / FaceID or YubiKey
                        bound to {currentBusiness?.legalName ?? 'Corporate Treasury'}.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white border border-[#E7E5DF] p-3 space-y-1.5 text-[11px] font-mono-num">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64615B]">RP ID</span>
                      <span className="text-[#18181B] font-semibold">portal.zawira.com</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64615B]">Challenge</span>
                      <span className="text-[#18181B]">
                        {deterministicToken(activeOrder.id, '0xCHLG')}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64615B]">Assertion ID</span>
                      <span
                        className={
                          modalState.passkeyAssertionId
                            ? 'text-[#0F5132] font-semibold'
                            : 'text-[#64615B]'
                        }
                      >
                        {modalState.passkeyAssertionId ?? 'Awaiting biometric touch...'}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={
                    modalState.passkeyVerified ||
                    modalState.passkeyBusy ||
                    modalState.simSwapFrozen
                  }
                  onClick={handleVerifyPasskey}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                    modalState.passkeyVerified
                      ? 'bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0] cursor-default'
                      : 'bg-[#18181B] hover:bg-[#27272A] text-white disabled:opacity-40'
                  }`}
                >
                  <Fingerprint className="h-4 w-4" />
                  {modalState.passkeyVerified
                    ? 'TouchID / FaceID Passkey Verified'
                    : modalState.passkeyBusy
                    ? 'Verifying Hardware Enclave...'
                    : 'Verify TouchID / FaceID Passkey'}
                </button>
              </div>

              {/* Pane B: WhatsApp Business API Security Alert */}
              <div className="rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0]/60 p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#64615B]">
                      Factor 2 · WhatsApp Business API
                    </span>
                    {modalState.simSwapFrozen ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
                        <ShieldAlert className="h-3 w-3" /> SIM-Swap Blocked
                      </span>
                    ) : modalState.whatsappVerified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
                        <CheckCircle2 className="h-3 w-3" /> HMAC Verified
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                        Awaiting Reply
                      </span>
                    )}
                  </div>

                  {/* Realistic WhatsApp Enterprise Security Alert Card */}
                  <div className="rounded-xl border border-[#E7E5DF] bg-white overflow-hidden">
                    <div className="px-3.5 py-2 bg-[#0F5132] text-white flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Smartphone className="h-3.5 w-3.5" />
                        <span className="text-[11px] font-semibold">
                          Zawira Enterprise Security
                        </span>
                      </div>
                      <span className="text-[10px] font-mono-num opacity-90">
                        Official Meta API
                      </span>
                    </div>

                    <div className="p-3.5 bg-[#F7F5F0] space-y-2.5">
                      <div className="rounded-xl rounded-tl-none bg-white border border-[#E7E5DF] p-3 text-[11px] text-[#18181B] font-mono-num leading-relaxed shadow-xs">
                        <p className="font-bold text-[#18181B]">
                          [ZAWIRA ENTERPRISE SECURITY ALERT]
                        </p>
                        <p>
                          Order: <strong>{activeOrder.orderRef}</strong>
                        </p>
                        <p>
                          Amount: <strong>{formatUsd(activeOrder.principalUsd)} USD</strong>
                        </p>
                        <p>
                          Beneficiary: <strong>{activeOrder.supplierCompany}</strong>
                        </p>
                        <p className="mt-1 text-[#0F5132] font-semibold">
                          Reply &quot;APPROVE&quot;
                        </p>
                      </div>

                      {modalState.whatsappVerified && (
                        <div className="flex justify-end">
                          <div className="rounded-xl rounded-tr-none bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 text-[11px] text-[#0F5132] font-mono-num inline-flex items-center gap-1.5">
                            <span className="font-bold">APPROVE</span>
                            <CheckCheck className="h-3.5 w-3.5" />
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[10px] font-mono-num pt-1">
                        <span
                          className={
                            modalState.simSwapFrozen
                              ? 'text-[#BE123C] font-semibold'
                              : 'text-[#64615B]'
                          }
                        >
                          {modalState.simSwapFrozen
                            ? 'IMSI MISMATCH · Unrecognized SIM'
                            : 'SIM IMSI: 639-02-****-4418 · Match'}
                        </span>
                        {modalState.whatsappHmac && (
                          <span className="text-[#0F5132] font-semibold">
                            {modalState.whatsappHmac}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={modalState.whatsappVerified || modalState.simSwapFrozen}
                    onClick={handleSimulateWhatsAppReply}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                      modalState.whatsappVerified
                        ? 'bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0] cursor-default'
                        : 'bg-[#18181B] hover:bg-[#27272A] text-white disabled:opacity-40'
                    }`}
                  >
                    <MessageSquare className="h-4 w-4" />
                    {modalState.whatsappVerified
                      ? 'CFO WhatsApp Reply Verified (HMAC-SHA256)'
                      : 'Simulate CFO WhatsApp Reply (HMAC-SHA256)'}
                  </button>

                  {!modalState.approvalCompleted && !modalState.simSwapFrozen && (
                    <button
                      type="button"
                      onClick={handleSimulateSimSwapFreeze}
                      className="w-full py-2 px-3 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3] transition-colors"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Test Device / SIM-Swap Change (Auto-Freeze)
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-[#F7F5F0] border-t border-[#E7E5DF] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64615B]">
              <span>
                Zero-custody RBAC policy: both factors must pass before KES RTGS / PesaLink
                trust instructions unlock.
              </span>
              <button
                type="button"
                onClick={closeApprovalModal}
                className="px-3.5 py-1.5 rounded-lg border border-[#E7E5DF] bg-white hover:bg-[#EFECE6] text-[#18181B] font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};