import React, { useState } from 'react';
import { PhoneCall, X, CheckCircle2, Clock } from 'lucide-react';
import { useZawiraStore } from '@/store/useZawiraStore';

interface WarRoomModalProps {
  open: boolean;
  onClose: () => void;
  defaultOrderRef?: string;
}

export const WarRoomModal: React.FC<WarRoomModalProps> = ({
  open,
  onClose,
  defaultOrderRef,
}) => {
  const { raiseWarRoomTicket, warRoomTickets, orders } = useZawiraStore();
  const [orderRef, setOrderRef] = useState(defaultOrderRef ?? orders[0]?.orderRef ?? '');
  const [subject, setSubject] = useState('Urgent RTGS / Customs Clearance Treasury Escalation');
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    raiseWarRoomTicket(subject.trim(), orderRef || undefined);
    setSubmitted(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg bg-white border border-[#E7E5DF] rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E5DF]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] flex items-center justify-center text-[#BE123C]">
              <PhoneCall className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#18181B]">24/7 B2B Treasury War Room</h3>
              <p className="text-xs text-[#64615B]">
                Guaranteed 15-Minute Human Escalation SLA · Nairobi &amp; Guangzhou Desk
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              onClose();
            }}
            className="p-1.5 rounded-lg text-[#64615B] hover:text-[#18181B] hover:bg-[#F7F5F0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {submitted ? (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-[#0F5132] font-semibold text-sm">
                <CheckCircle2 className="h-4 w-4" />
                War Room Escalation Dispatched
              </div>
              <p className="text-xs text-[#18181B] leading-relaxed">
                A senior Zawira B2B Treasury Officer and Compliance Lead have been paged. Expect
                direct callback within <span className="font-mono-num font-bold">15:00</span>.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#64615B] mb-1.5">
                  Related Order Reference
                </label>
                <select
                  value={orderRef}
                  onChange={(e) => setOrderRef(e.target.value)}
                  className="w-full bg-[#F7F5F0] border border-[#E5E1D8] rounded-xl px-3 py-2 text-sm text-[#18181B] font-mono-num focus:outline-none focus:border-[#18181B]"
                >
                  <option value="">General Treasury / Compliance Escalation</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.orderRef}>
                      {o.orderRef} — {o.supplierCompany} (${o.principalUsd.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64615B] mb-1.5">
                  Escalation Details
                </label>
                <textarea
                  rows={3}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-[#F7F5F0] border border-[#E5E1D8] rounded-xl px-3 py-2 text-sm text-[#18181B] focus:outline-none focus:border-[#18181B]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-[#64615B] bg-[#F7F5F0] hover:bg-[#EFECE6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] inline-flex items-center gap-1.5"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Trigger 15-Min SLA Escalation
                </button>
              </div>
            </form>
          )}

          {warRoomTickets.length > 0 && (
            <div className="pt-3 border-t border-[#E7E5DF] space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                Recent War Room Tickets ({warRoomTickets.length})
              </p>
              <div className="max-h-32 overflow-y-auto space-y-1.5">
                {warRoomTickets.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between text-xs bg-[#F7F5F0] border border-[#E7E5DF] rounded-lg px-3 py-2"
                  >
                    <div className="truncate pr-2">
                      <span className="font-mono-num text-[#BE123C] font-semibold mr-2">
                        {t.id}
                      </span>
                      <span className="text-[#18181B]">{t.subject}</span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[#0F5132] shrink-0">
                      SLA {t.slaTargetMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};