import React, { useState } from 'react';
import { Calendar, CheckCircle2, PhoneCall, X } from 'lucide-react';
import { useOperationsStore } from '@/store/useOperationsStore';
import type {
  CallCorridorOption,
  CallRequestRecord,
  MonthlyVolumeBand,
} from '@/types/operations';

interface RequestCallModalProps {
  open: boolean;
  onClose: () => void;
}

const VOLUME_OPTIONS: MonthlyVolumeBand[] = [
  '$10k–$50k',
  '$50k–$250k',
  '$250k–$1M',
  '$1M+',
];

const CORRIDOR_OPTIONS: CallCorridorOption[] = [
  'Kenya ↔ China RMB',
  'Kenya ↔ UAE AED',
  'Kenya → EAC',
];

const SLOT_OPTIONS = [
  'Today, 2:00 PM EAT',
  'Today, 4:30 PM EAT',
  'Tomorrow, 10:00 AM EAT',
  'Tomorrow, 2:30 PM EAT',
  'This Week — Flexible (EAT)',
];

export const RequestCallModal: React.FC<RequestCallModalProps> = ({ open, onClose }) => {
  const submitCallRequest = useOperationsStore((s) => s.submitCallRequest);

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [phoneWhatsApp, setPhoneWhatsApp] = useState('+254 ');
  const [monthlyVolume, setMonthlyVolume] = useState<MonthlyVolumeBand>('$50k–$250k');
  const [primaryCorridor, setPrimaryCorridor] = useState<CallCorridorOption>('Kenya ↔ China RMB');
  const [preferredSlotEat, setPreferredSlotEat] = useState(SLOT_OPTIONS[2]);
  const [createdRecord, setCreatedRecord] = useState<CallRequestRecord | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setCreatedRecord(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !companyName.trim() || !workEmail.trim()) return;
    const record = submitCallRequest({
      fullName: fullName.trim(),
      companyName: companyName.trim(),
      workEmail: workEmail.trim(),
      phoneWhatsApp: phoneWhatsApp.trim(),
      monthlyVolume,
      primaryCorridor,
      preferredSlotEat,
    });
    setCreatedRecord(record);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/50 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Speak with the Zawira Nairobi Trade Desk"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-lg my-auto bg-white border border-[#E7E5DF] rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#F7F5F0] border-b border-[#E7E5DF] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0F5132] flex items-center justify-center shrink-0 mt-0.5">
              <PhoneCall className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#18181B]">
                Speak with the Zawira Nairobi Trade Desk
              </h2>
              <p className="text-xs text-[#57534E] mt-0.5 leading-relaxed">
                Schedule a 15-minute walkthrough for corporate onboarding, Tier-1 trust setup, or
                high-volume corridors.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close request a call modal"
            className="p-1.5 rounded-lg text-[#57534E] hover:text-[#18181B] hover:bg-[#EFECE6] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {createdRecord ? (
            <div className="space-y-5">
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-[#0F5132] font-semibold text-sm">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  Trade Desk Walkthrough Scheduled
                </div>
                <p className="text-xs text-[#18181B] leading-relaxed">
                  Our Senior Nairobi Account Manager (<strong>Grace Wanjiku</strong>) has received
                  your corporate inquiry and will reach out via WhatsApp and email ahead of your
                  selected slot.
                </p>
                <div className="rounded-xl bg-white/90 border border-[#A7F3D0] p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Reference ID</span>
                    <span className="font-mono font-medium text-[#18181B]">
                      {createdRecord.id}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Company</span>
                    <span className="font-semibold text-[#18181B]">
                      {createdRecord.companyName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Corridor &amp; Volume</span>
                    <span className="font-sans tabular-nums font-medium text-[#18181B]">
                      {createdRecord.primaryCorridor} · {createdRecord.monthlyVolume}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Preferred Slot</span>
                    <span className="font-medium text-[#0F5132]">
                      {createdRecord.preferredSlotEat}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Wanjiku Mwangi"
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Company Legal Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Savannah Hardware Ltd"
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Work Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="cfo@company.co.ke"
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    WhatsApp / Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phoneWhatsApp}
                    onChange={(e) => setPhoneWhatsApp(e.target.value)}
                    placeholder="+254 712 345 678"
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs font-sans tabular-nums text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Monthly Cross-Border Volume
                  </label>
                  <select
                    value={monthlyVolume}
                    onChange={(e) => setMonthlyVolume(e.target.value as MonthlyVolumeBand)}
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs font-sans tabular-nums text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                  >
                    {VOLUME_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Primary Corridor
                  </label>
                  <select
                    value={primaryCorridor}
                    onChange={(e) => setPrimaryCorridor(e.target.value as CallCorridorOption)}
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                  >
                    {CORRIDOR_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44403C] mb-1">
                  Preferred Call Slot (EAT)
                </label>
                <div className="relative">
                  <Calendar className="h-3.5 w-3.5 text-[#57534E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={preferredSlotEat}
                    onChange={(e) => setPreferredSlotEat(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] pl-8 pr-3 py-2 text-xs text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
                  >
                    {SLOT_OPTIONS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#57534E]">
                  Direct Nairobi desk · Zero automated call centers
                </span>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium transition-colors shrink-0"
                >
                  Book 15-Min Call
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};