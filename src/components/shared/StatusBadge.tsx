import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { TRADE_STATE_META } from '@/engine/stateMachine';
import { TradeState } from '@/types/domain';

export function formatUsd(n: number): string {
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatKes(n: number): string {
  return `KES ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPayoutFiat(n: number, currency: 'RMB' | 'AED'): string {
  const formatted = n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency === 'RMB' ? `¥${formatted} RMB` : `AED ${formatted}`;
}

export function formatCountdown(targetMs: number | undefined, nowMs: number): string {
  if (!targetMs) return '—';
  const diff = targetMs - nowMs;
  if (diff <= 0) return '00:00:00 (EXPIRED)';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const hh = String(hrs).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return days > 0 ? `${days}d ${hh}h ${mm}m` : `${hh}:${mm}:${ss}`;
}

const TONE_CLASSES: Record<string, { pill: string; dot: string }> = {
  emerald: {
    pill: 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]',
    dot: 'bg-[#0F5132]',
  },
  amber: {
    pill: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
    dot: 'bg-[#B45309]',
  },
  rose: {
    pill: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
    dot: 'bg-[#BE123C]',
  },
  sky: {
    pill: 'bg-[#F4F1EA] text-[#18181B] border-[#E5E1D8]',
    dot: 'bg-[#64615B]',
  },
  slate: {
    pill: 'bg-[#F4F1EA] text-[#64615B] border-[#E5E1D8]',
    dot: 'bg-[#A19D94]',
  },
};

export const StatusBadge: React.FC<{ state: TradeState; showId?: boolean }> = ({
  state,
  showId = false,
}) => {
  const meta = TRADE_STATE_META[state];
  const tone = TONE_CLASSES[meta.tone] ?? TONE_CLASSES.slate;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${tone.pill}`}
      title={meta.description}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${tone.dot}`} />
      <span>
        {showId ? `${state} · ` : ''}
        {meta.shortLabel}
      </span>
      {meta.isPhase3Preview && (
        <span className="ml-1 text-[10px] uppercase tracking-wider text-[#B45309]">
          Ph3
        </span>
      )}
    </span>
  );
};

export const ClientFloatYieldBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <span
      className="inline-flex items-center gap-1.5 text-[11px] text-[#64615B]"
      title="Kenya VASP Act No. 20 of 2025 client-asset no-encumbrance rule: Bucket B client escrow float yield is strictly prohibited ($0) in Phase 1."
    >
      <ShieldCheck className="h-3.5 w-3.5 text-[#0F5132] shrink-0" />
      <span className="font-mono-num">
        {compact
          ? 'Client Float Yield: $0 (VASP Ring-Fenced)'
          : 'Client Float Yield: $0 · Phase 1 VASP Ring-Fenced'}
      </span>
    </span>
  );
};