import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Fingerprint,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Lock,
} from 'lucide-react';
import {
  StatusBadge,
  formatCountdown,
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState } from '@/types/domain';

export const ApprovalsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    orders,
    activeRole,
    setActiveRole,
    approveMakerChecker,
    setSelectedOrderId,
    getNowMs,
  } = useZawiraStore();

  const [stepState, setStepState] = useState<
    Record<string, { passkey: boolean; whatsapp: boolean }>
  >({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nowMs = getNowMs();
  const pending = orders.filter(
    (o) =>
      o.state === TradeState.CREATED &&
      o.makerChecker.required &&
      (!o.makerChecker.passkeySigned || !o.makerChecker.whatsappConfirmed)
  );
  const approved = orders.filter(
    (o) => o.makerChecker.passkeySigned && o.makerChecker.whatsappConfirmed
  );

  const toggleStep = (orderId: string, field: 'passkey' | 'whatsapp') => {
    setErrorMsg(null);
    setStepState((prev) => ({
      ...prev,
      [orderId]: {
        passkey: prev[orderId]?.passkey ?? false,
        whatsapp: prev[orderId]?.whatsapp ?? false,
        [field]: !(prev[orderId]?.[field] ?? false),
      },
    }));
  };

  const handleConfirmApproval = (orderId: string) => {
    setErrorMsg(null);
    const res = approveMakerChecker(orderId);
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    setSelectedOrderId(orderId);
    navigate(`/app/orders/${orderId}`);
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
          Maker-Checker Approval Queue (&gt; $5,000)
        </h1>
        <p className="text-xs text-[#64615B] mt-1">
          Anti-WhatsApp-Hijack RBAC: CFO WebAuthn Passkey + Meta HMAC-SHA256 out-of-band confirmation
          required before funding.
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
            className="px-3.5 py-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold"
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
              Create a new $50,000 order to test the 2-factor CFO approval workflow.
            </p>
          </div>
        ) : (
          pending.map((o) => {
            const st = stepState[o.id] ?? { passkey: false, whatsapp: false };
            const ready = st.passkey && st.whatsapp && activeRole === 'CFO';
            return (
              <div key={o.id} className="zawira-card p-6 space-y-5">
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    disabled={activeRole !== 'CFO'}
                    onClick={() => toggleStep(o.id, 'passkey')}
                    className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-all disabled:opacity-50 ${
                      st.passkey
                        ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                        : 'bg-[#F7F5F0] border-[#E7E5DF] hover:border-[#18181B]'
                    }`}
                  >
                    <Fingerprint
                      className={`h-5 w-5 shrink-0 mt-0.5 ${
                        st.passkey ? 'text-[#0F5132]' : 'text-[#18181B]'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-[#18181B]">
                        Step 1 · CFO WebAuthn Passkey
                      </p>
                      <p className="text-[11px] text-[#64615B] mt-0.5">
                        {st.passkey
                          ? 'Hardware Passkey assertion signed.'
                          : 'Click to sign biometric Passkey challenge.'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={activeRole !== 'CFO'}
                    onClick={() => toggleStep(o.id, 'whatsapp')}
                    className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-all disabled:opacity-50 ${
                      st.whatsapp
                        ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                        : 'bg-[#F7F5F0] border-[#E7E5DF] hover:border-[#18181B]'
                    }`}
                  >
                    <MessageSquare
                      className={`h-5 w-5 shrink-0 mt-0.5 ${
                        st.whatsapp ? 'text-[#0F5132]' : 'text-[#18181B]'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-[#18181B]">
                        Step 2 · Meta HMAC-SHA256 WhatsApp 2FA
                      </p>
                      <p className="text-[11px] text-[#64615B] mt-0.5">
                        {st.whatsapp
                          ? `Verified out-of-band confirmation for ${formatUsd(o.principalUsd)}.`
                          : 'Click to verify signed out-of-band WhatsApp webhook.'}
                      </p>
                    </div>
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => handleConfirmApproval(o.id)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-40 text-white font-semibold text-xs transition-colors"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Approve &amp; Proceed to Trust Funding
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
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
    </div>
  );
};