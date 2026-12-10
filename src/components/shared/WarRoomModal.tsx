import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Headphones,
  MessageSquare,
  PhoneCall,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useZawiraStore } from '@/store/useZawiraStore';

interface WarRoomModalProps {
  open: boolean;
  onClose: () => void;
  defaultOrderRef?: string;
}

const SLA_TOTAL_SECONDS = 15 * 60;

const QUICK_URGENCY_PRESETS = [
  {
    label: 'RTGS / PesaLink Delay',
    text: 'Urgent RTGS / PesaLink 1st-name trust deposit reconciliation required.',
  },
  {
    label: 'Mombasa Customs Hold',
    text: 'KRA Simba customs clearance hold — request clearing desk coordination.',
  },
  {
    label: 'Cargo / Inspection',
    text: 'Time-sensitive cargo inspection / consolidator SHA-256 receipt query.',
  },
  {
    label: 'Compliance / Security',
    text: 'Priority TRM Labs / Anti-Hijack verification needed for release.',
  },
];

function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const WarRoomModal: React.FC<WarRoomModalProps> = ({
  open,
  onClose,
  defaultOrderRef,
}) => {
  const { raiseWarRoomTicket, warRoomTickets, orders } = useZawiraStore();

  const [orderRef, setOrderRef] = useState(defaultOrderRef ?? orders[0]?.orderRef ?? '');
  const [urgencyLevel, setUrgencyLevel] = useState<'CRITICAL' | 'HIGH'>('CRITICAL');
  const [subject, setSubject] = useState(
    'Urgent RTGS / Customs Clearance Treasury Escalation'
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(SLA_TOTAL_SECONDS);
  const [dispatchedTicket, setDispatchedTicket] = useState<{
    id: string;
    orderRef: string;
    subject: string;
    dispatchedAt: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    if (defaultOrderRef) {
      setOrderRef(defaultOrderRef);
    } else if (!orderRef && orders[0]?.orderRef) {
      setOrderRef(orders[0].orderRef);
    }
    setSecondsLeft(SLA_TOTAL_SECONDS);
    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(intervalId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultOrderRef]);

  if (!open) return null;

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / SLA_TOTAL_SECONDS) * 100));

  const handleClose = () => {
    setDispatchedTicket(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    const formattedSubject = `[${urgencyLevel}] ${subject.trim()}`;
    raiseWarRoomTicket(formattedSubject, orderRef || undefined);
    const latest = useZawiraStore.getState().warRoomTickets[0];
    setSecondsLeft(SLA_TOTAL_SECONDS);
    setDispatchedTicket({
      id: latest?.id ?? `WR-${Date.now().toString().slice(-6)}`,
      orderRef: orderRef || 'General Treasury Desk',
      subject: formattedSubject,
      dispatchedAt: new Date().toLocaleTimeString('en-KE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#18181B]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="24/7 B2B Treasury War Room"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <aside className="w-full max-w-md h-full bg-white border-l border-[#E7E5DF] shadow-2xl flex flex-col">
        {/* Slide-Over Header */}
        <div className="px-6 py-4 bg-[#F7F5F0] border-b border-[#E7E5DF] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] flex items-center justify-center text-[#BE123C]">
              <PhoneCall className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#18181B]">
                  24/7 B2B Treasury War Room
                </h3>
                <span className="h-2 w-2 rounded-full bg-[#0F5132]" />
              </div>
              <p className="text-[11px] text-[#64615B]">
                15-Minute Human Escalation SLA · Nairobi &amp; Guangzhou Desk
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close War Room drawer"
            className="p-1.5 rounded-lg text-[#64615B] hover:text-[#18181B] hover:bg-[#EFECE6] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Live Ticking 15:00 Human Escalation SLA Countdown */}
          <div className="rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                <Clock className="h-3.5 w-3.5 text-[#B45309]" />
                <span>
                  {dispatchedTicket ? 'Active Ticket SLA Countdown' : 'Guaranteed Human SLA Clock'}
                </span>
              </div>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  dispatchedTicket
                    ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                    : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                }`}
              >
                {dispatchedTicket ? 'Desk Paged · Live' : 'Standing By'}
              </span>
            </div>

            <div className="flex items-baseline justify-between">
              <p className="font-mono-num text-3xl font-bold tracking-tight text-[#18181B]">
                {formatMmSs(secondsLeft)}
              </p>
              <p className="text-[11px] text-[#64615B] text-right">
                Direct human callback
                <br />
                <span className="font-mono-num text-[#18181B] font-semibold">
                  Zero chatbot queues
                </span>
              </p>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[#EFECE6] overflow-hidden">
              <div
                className="h-full bg-[#0F5132] transition-all duration-1000"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Assigned Senior Nairobi Account Manager */}
          <div className="rounded-2xl border border-[#E7E5DF] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-[#18181B] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                  GW
                </div>
                <div>
                  <p className="text-sm font-bold text-[#18181B]">Grace Wanjiku</p>
                  <p className="text-[11px] text-[#64615B]">
                    Senior Account Manager · Enterprise Trade Desk
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                <Headphones className="h-3 w-3" />
                Nairobi Online
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#EFECE6] text-[11px]">
              <div className="rounded-xl bg-[#F7F5F0] px-3 py-2 space-y-0.5">
                <p className="text-[#64615B] inline-flex items-center gap-1 font-medium">
                  <MessageSquare className="h-3 w-3 text-[#0F5132]" />
                  Priority WhatsApp Desk
                </p>
                <p className="font-mono-num font-semibold text-[#18181B]">+254 711 082 400</p>
              </div>
              <div className="rounded-xl bg-[#F7F5F0] px-3 py-2 space-y-0.5">
                <p className="text-[#64615B] inline-flex items-center gap-1 font-medium">
                  <PhoneCall className="h-3 w-3 text-[#18181B]" />
                  Direct Nairobi Line
                </p>
                <p className="font-mono-num font-semibold text-[#18181B]">+254 20 514 8900</p>
              </div>
            </div>
          </div>

          {/* Ticket Dispatch Confirmation OR Escalation Form */}
          {dispatchedTicket ? (
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-5 space-y-3">
              <div className="flex items-start gap-2.5 text-[#0F5132]">
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">Priority Escalation Dispatched</p>
                  <p className="text-[11px] font-mono-num mt-0.5">
                    Ticket ID: <strong>{dispatchedTicket.id}</strong> · Logged at{' '}
                    {dispatchedTicket.dispatchedAt}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-white/80 border border-[#A7F3D0] p-3 text-xs space-y-1">
                <p className="text-[#64615B]">
                  Order:{' '}
                  <strong className="font-mono-num text-[#18181B]">
                    {dispatchedTicket.orderRef}
                  </strong>
                </p>
                <p className="text-[#18181B]">{dispatchedTicket.subject}</p>
              </div>

              <p className="text-xs text-[#0F5132] leading-relaxed">
                <strong>Grace Wanjiku</strong> (Nairobi Enterprise Trade Desk) and Compliance Key 3
                have been paged. Expect direct voice/WhatsApp outreach before the{' '}
                <span className="font-mono-num font-bold">{formatMmSs(secondsLeft)}</span> SLA
                timer expires.
              </p>

              <button
                type="button"
                onClick={() => setDispatchedTicket(null)}
                className="w-full py-2 rounded-xl bg-white border border-[#A7F3D0] hover:bg-[#F7F5F0] text-xs font-semibold text-[#0F5132] transition-colors"
              >
                Dispatch Another Escalation
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                  Active Order Reference
                </label>
                <select
                  value={orderRef}
                  onChange={(e) => setOrderRef(e.target.value)}
                  className="w-full bg-[#FAF9F6] border border-[#E5E1D8] rounded-xl px-3 py-2.5 text-xs text-[#18181B] font-mono-num focus:outline-none focus:border-[#18181B]"
                >
                  <option value="">General Treasury / Compliance Desk</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.orderRef}>
                      {o.orderRef} — {o.supplierCompany} (${o.principalUsd.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                  Priority Tier
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUrgencyLevel('CRITICAL')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      urgencyLevel === 'CRITICAL'
                        ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]'
                        : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#64615B]'
                    }`}
                  >
                    Critical · 15m SLA
                  </button>
                  <button
                    type="button"
                    onClick={() => setUrgencyLevel('HIGH')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      urgencyLevel === 'HIGH'
                        ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]'
                        : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#64615B]'
                    }`}
                  >
                    High · Trade Desk
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#18181B]">
                  Issue / Urgency Note
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_URGENCY_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setSubject(preset.text)}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-[#F7F5F0] hover:bg-[#EFECE6] border border-[#E5E1D8] text-[#18181B] transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Describe the RTGS reference, customs notice, or compliance query..."
                  className="w-full bg-[#FAF9F6] border border-[#E5E1D8] rounded-xl px-3 py-2.5 text-xs text-[#18181B] focus:outline-none focus:border-[#18181B]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-[#18181B] hover:bg-[#27272A] inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="h-3.5 w-3.5" />
                Dispatch Priority Escalation
              </button>
            </form>
          )}

          {/* Dispatched War Room Ticket Queue */}
          <div className="pt-4 border-t border-[#E7E5DF] space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                Live War Room Queue ({warRoomTickets.length})
              </p>
              <span className="text-[10px] font-mono-num text-[#64615B]">Synced to Admin Ops</span>
            </div>

            {warRoomTickets.length === 0 ? (
              <p className="text-xs text-[#64615B] bg-[#FAF9F6] border border-[#EFECE6] rounded-xl p-3">
                No active escalations logged yet. Dispatched tickets appear here and in the
                Zawira Admin War Room queue immediately.
              </p>
            ) : (
              <div className="space-y-2">
                {warRoomTickets.slice(0, 5).map((t) => {
                  const isSecurity = t.subject.includes('ANTI-HIJACK');
                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl border p-3 text-xs space-y-1 ${
                        isSecurity
                          ? 'bg-[#FFF1F2] border-[#FECDD3]'
                          : 'bg-[#FAF9F6] border-[#E7E5DF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 font-mono-num text-[11px] font-bold ${
                            isSecurity ? 'text-[#BE123C]' : 'text-[#18181B]'
                          }`}
                        >
                          {isSecurity && <ShieldAlert className="h-3 w-3" />}
                          {t.id}
                        </span>
                        <span className="font-mono-num text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
                          SLA {t.slaTargetMinutes}m
                        </span>
                      </div>
                      <p className="text-[#18181B] leading-snug">{t.subject}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Slide-Over Footer */}
        <div className="px-6 py-3 bg-[#F7F5F0] border-t border-[#E7E5DF] flex items-center justify-between text-[11px] text-[#64615B] shrink-0">
          <span>Reg 22 WORM Audit Logged</span>
          <button
            type="button"
            onClick={handleClose}
            className="font-semibold text-[#18181B] hover:underline"
          >
            Dismiss Drawer
          </button>
        </div>
      </aside>
    </div>
  );
};