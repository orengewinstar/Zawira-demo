import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useZawiraStore } from '@/store/useZawiraStore';

type SnapshotCorridorId = 'asia' | 'uae' | 'eac';

interface TraceStep {
  title: string;
  time: string;
  detail: string;
}

interface CorridorSnapshot {
  id: SnapshotCorridorId;
  tabLabel: string;
  originLabel: string;
  destinationLabel: string;
  sourceAmount: string;
  payoutAmount: string;
  statusLine: string;
  steps: [TraceStep, TraceStep, TraceStep];
}

const CORRIDOR_SNAPSHOTS: CorridorSnapshot[] = [
  {
    id: 'asia',
    tabLabel: 'Asia',
    originLabel: 'Nairobi, KE',
    destinationLabel: 'Shenzhen · Broader Asia',
    sourceAmount: 'KES 6,504,000',
    payoutAmount: '¥333,230 RMB',
    statusLine: 'Settled Onshore in 42 mins · KRA eTIMS Ready',
    steps: [
      {
        title: 'Local Fiat Funded',
        time: '09:04',
        detail: 'Segregated Kenyan Bank Trust (RTGS)',
      },
      {
        title: 'Trade Milestone Verified',
        time: '09:28',
        detail: 'Origin Warehouse & Packing Check Passed',
      },
      {
        title: 'Onshore Supplier Paid',
        time: '09:46',
        detail: 'Direct Local Bank Credit · Zero Supplier App',
      },
    ],
  },
  {
    id: 'uae',
    tabLabel: 'UAE',
    originLabel: 'Nairobi, KE',
    destinationLabel: 'Dubai, UAE',
    sourceAmount: 'KES 5,200,000',
    payoutAmount: 'AED 146,900',
    statusLine: 'Settled Onshore in 35 mins · KRA eTIMS Ready',
    steps: [
      {
        title: 'Local Fiat Funded',
        time: '11:10',
        detail: 'Segregated Kenyan Bank Trust (RTGS)',
      },
      {
        title: 'Invoice & KYB Cleared',
        time: '11:24',
        detail: 'Deira / Jebel Ali Trade Verification Passed',
      },
      {
        title: 'Onshore Supplier Paid',
        time: '11:45',
        detail: 'Direct UAEFTS Corporate Bank Credit',
      },
    ],
  },
  {
    id: 'eac',
    tabLabel: 'EAC',
    originLabel: 'Nairobi, KE',
    destinationLabel: 'Kampala, EAC',
    sourceAmount: 'KES 2,500,000',
    payoutAmount: 'UGX 71,250,000',
    statusLine: 'Settled Onshore in 18 mins · KRA eTIMS Ready',
    steps: [
      {
        title: 'Local Fiat Funded',
        time: '14:02',
        detail: 'Segregated Kenyan Bank Trust (PesaLink / RTGS)',
      },
      {
        title: 'Corporate Approval Cleared',
        time: '14:09',
        detail: 'Maker-Checker & AML Compliance Passed',
      },
      {
        title: 'Regional Beneficiary Paid',
        time: '14:20',
        detail: 'Direct Local Bank & Business Rail Credit',
      },
    ],
  },
];

const ORDER_IDS: SnapshotCorridorId[] = ['asia', 'uae', 'eac'];

export const SettlementSnapshotCard: React.FC = () => {
  const authSession = useZawiraStore((s) => s.authSession);
  const [activeId, setActiveId] = useState<SnapshotCorridorId>('asia');
  const [isHovered, setIsHovered] = useState(false);
  const [userSelected, setUserSelected] = useState(false);

  useEffect(() => {
    if (isHovered || userSelected) return;
    const timerId = window.setInterval(() => {
      setActiveId((prev) => {
        const idx = ORDER_IDS.indexOf(prev);
        return ORDER_IDS[(idx + 1) % ORDER_IDS.length];
      });
    }, 6500);
    return () => window.clearInterval(timerId);
  }, [isHovered, userSelected]);

  const current =
    CORRIDOR_SNAPSHOTS.find((c) => c.id === activeId) ?? CORRIDOR_SNAPSHOTS[0];

  const quoteHref =
    authSession?.kind === 'BUSINESS'
      ? '/app/orders/new'
      : '/login?redirect=%2Fapp%2Forders%2Fnew';

  const handleSelectTab = (id: SnapshotCorridorId) => {
    setUserSelected(true);
    setActiveId(id);
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="bg-white/95 backdrop-blur-sm border border-[#E7E5DF] rounded-2xl p-5 shadow-[0_8px_28px_rgba(24,24,27,0.06)] space-y-4"
    >
      <style>{`
        @keyframes zawiraTraceFadeIn {
          from {
            opacity: 0;
            transform: translateY(4px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .zawira-trace-step {
          opacity: 0;
          animation: zawiraTraceFadeIn 340ms ease-out forwards;
        }
      `}</style>

      {/* A. Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#0F5132]" />
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#57534E]">
            SETTLEMENT SNAPSHOT
          </span>
        </div>

        <div
          className="inline-flex items-center gap-0.5 rounded-full bg-[#F7F5F0] border border-[#E7E5DF] p-0.5"
          role="tablist"
          aria-label="Settlement corridor snapshots"
        >
          {CORRIDOR_SNAPSHOTS.map((tab) => {
            const selected = tab.id === activeId;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleSelectTab(tab.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all ${
                  selected
                    ? 'bg-white text-[#18181B] shadow-xs font-semibold'
                    : 'text-[#57534E] hover:text-[#18181B]'
                }`}
              >
                {tab.tabLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* B. Corridor Amount Header */}
      <div className="rounded-xl bg-[#F7F5F0]/80 border border-[#E7E5DF] px-4 py-3.5 space-y-2">
        <div className="flex items-center gap-1.5 text-[12px] text-[#57534E]">
          <span className="font-medium text-[#18181B]">{current.originLabel}</span>
          <ArrowRight className="h-3 w-3 text-[#57534E] shrink-0" />
          <span className="font-medium text-[#18181B] truncate">{current.destinationLabel}</span>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-sans tabular-nums">
          <span className="text-[15px] font-medium text-[#44403C]">
            {current.sourceAmount}
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-[#57534E] self-center shrink-0" />
          <span className="text-[20px] font-semibold tracking-tight text-[#18181B]">
            {current.payoutAmount}
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#0F5132]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span className="font-sans tabular-nums">{current.statusLine}</span>
        </div>
      </div>

      {/* C. 3-Step Vertical Settlement Trace */}
      <div key={current.id} className="relative pl-5 space-y-3.5 py-0.5">
        {/* 1px Vertical Hairline */}
        <span
          aria-hidden="true"
          className="absolute left-[5px] top-2 bottom-2 w-px bg-[#E7E5DF]"
        />

        {current.steps.map((step, idx) => (
          <div
            key={`${current.id}-${step.title}`}
            className="zawira-trace-step relative flex items-start justify-between gap-3"
            style={{ animationDelay: `${idx * 110}ms` }}
          >
            <span
              aria-hidden="true"
              className="absolute -left-[19px] top-1.5 h-2 w-2 rounded-full bg-[#0F5132] ring-4 ring-white"
            />
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-[#18181B] leading-snug">
                {step.title}
              </p>
              <p className="text-[11.5px] text-[#57534E] leading-snug mt-0.5">
                {step.detail}
              </p>
            </div>
            <span className="font-sans tabular-nums text-[11.5px] font-medium text-[#57534E] shrink-0 pt-0.5">
              {step.time}
            </span>
          </div>
        ))}
      </div>

      {/* D. Quiet Footer Strip */}
      <div className="border-t border-[#E7E5DF] pt-3 space-y-2">
        <p className="text-[11.5px] text-[#57534E]">
          Corridors: China · HK · SG · MY · UAE · UG · TZ · RW
        </p>

        <div className="flex items-center justify-between gap-3 text-[12px]">
          <span className="inline-flex items-center gap-1.5 text-[#44403C] font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0F5132] shrink-0" />
            Ring-Fenced Trust Custody
          </span>

          <Link
            to={quoteHref}
            className="inline-flex items-center gap-1 font-medium text-[#18181B] hover:text-[#0F5132] transition-colors shrink-0"
          >
            <span>Sign in to quote</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
};