import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ShieldCheck,
  Globe,
  Scale,
  FileCheck2,
  CheckCircle2,
  Ban,
  ExternalLink,
} from 'lucide-react';
import { BrandLogo } from '@/components/layout/BrandLogo';
import { CorridorParallaxBackdrop } from '@/components/landing/CorridorParallaxBackdrop';
import { RequestCallModal } from '@/components/landing/RequestCallModal';
import { SettlementSnapshotCard } from '@/components/landing/SettlementSnapshotCard';
import { CONTRACT_ADDRESSES, getExplorerAddressUrl } from '@/config/contracts';
import { useZawiraStore } from '@/store/useZawiraStore';

type PrimitiveId = 'trust' | 'dual' | 'rfq' | 'physical' | 'supplier';

const PRIMITIVES: {
  id: PrimitiveId;
  label: string;
  headline: string;
  summary: string;
  bullets: string[];
  metricLabel: string;
  metricValue: string;
  badge: string;
}[] = [
  {
    id: 'trust',
    label: '1st-Name Kenyan Trust Accounts',
    headline: 'Segregated Tier-1 Corporate Sub-Accounts — Never Pooled',
    summary:
      'Every KYB-verified Kenyan importer receives a dedicated 1st-name trust sub-account funded via corporate RTGS or PesaLink. Zero retail co-mingling.',
    bullets: [
      'Corporate RTGS & PesaLink rails built for $10k–$500k+ trade invoices at 0.00% deposit fee',
      'Mobile money strictly capped for ancillary fees only — never for large trade principal',
      'Zero-Custody Compliant Concierge aligned with Kenya VASP Act No. 20 of 2025',
    ],
    metricLabel: 'Trust Custody Model',
    metricValue: '100% Client-Owned & Ring-Fenced',
    badge: 'Tier-1 Kenyan Bank Trust Custody',
  },
  {
    id: 'dual',
    label: 'Dual-Mode B2B Settlement',
    headline: 'Protected Escrow for New Factories. Direct Repeat for Trusted Suppliers.',
    summary:
      'Lock funds in Protected Trade Escrow until physical cargo verification for new suppliers, then switch in one click inside your corporate portal to Direct Repeat or Closed-Loop Network transfers.',
    bullets: [
      'Protected Trade Escrow: funds release strictly upon verified origin or port milestones',
      'Direct Repeat Settlement: fast 15–120 minute onshore payouts for established suppliers',
      'Anti-WhatsApp-Hijack Maker-Checker RBAC enforced on all high-value corporate orders',
    ],
    metricLabel: 'Repeat Settlement SLA',
    metricValue: '15–120 Minutes',
    badge: 'Direct Repeat + Protected Escrow',
  },
  {
    id: 'rfq',
    label: 'Multi-OTC RFQ Engine',
    headline: '15-Minute Rate Lock Across Competing Licensed Liquidity Desks',
    summary:
      'Simultaneously polls competing licensed East Africa on-ramps and regulated Asia/UAE off-ramps inside the authenticated portal, routing every invoice to the best institutional liquidity bid.',
    bullets: [
      'Competing licensed wholesale desks across East Africa, Greater China, Singapore & Dubai',
      'Deterministic 15-minute FX rate lock protects CFO budgets while corporate RTGS clears',
      'Full itemized KRA eTIMS / IDF 2026 tax visibility before execution',
    ],
    metricLabel: 'Rate Protection',
    metricValue: '15-Minute Guaranteed Lock',
    badge: 'SFC · MAS · VARA Regulated Rails',
  },
  {
    id: 'physical',
    label: 'Physical Verification & Raw PDF Ban',
    headline: 'Geotagged SHA-256 Warehouse Receipts — 100% Raw PDF Ban',
    summary:
      'Paper Letters of Credit and forged PDF receipts are permanently blocked. KYB-vetted Guangzhou/Yiwu consolidators and Mombasa clearing agents anchor geotagged SHA-256 proofs onchain.',
    bullets: [
      'FOB Guangzhou/Yiwu: instant release upon verified origin attestation + compliance check',
      'DAP/CIF Mombasa: arrival attestation opens 48–72h Inspection Window (customs hold +30d, max 2)',
      'Structured photo/video & digital Warehouse Receipts replace forged raw PDF scans',
    ],
    metricLabel: 'Raw PDF Acceptance',
    metricValue: '0% (Hard UI + API Block)',
    badge: 'Guangzhou · Yiwu · Mombasa ICD',
  },
  {
    id: 'supplier',
    label: 'No-Touch Supplier Trust Link',
    headline: 'verify.zawira.com — Zero Login, Zero App, Zero Friction',
    summary:
      'Chinese, Emirati, and regional factories never install an app or register an account. They open a localized read-only proof-of-funds link in Mandarin, Arabic, Turkish, or English before shipping.',
    bullets: [
      'Instant localization: English | 中文 Mandarin | العربية Arabic | Türkçe Turkish',
      'Displays 100% locked principal in RMB/AED, verified buyer legal entity, and release milestone',
      'Clean verification drawer proves ring-fenced funds with sub-second finality',
    ],
    metricLabel: 'Supplier Friction',
    metricValue: 'Zero Login · Onshore Fiat',
    badge: 'EN · 中文 · العربية · Türkçe',
  },
];

const CORRIDORS = [
  {
    name: 'Kenya → China & Broader Asia (CN / HK / SG / MY)',
    status: 'Phase 1 Active',
    active: true,
    funding: 'KES Corporate RTGS / PesaLink (1st-Name Trust)',
    payout: 'Onshore RMB & Asian Commercial Bank Rails',
    sla: '15–120 Min',
    compliance: 'KYB Tier 2 · Dual-Pass AML · Travel Rule IVMS 101',
  },
  {
    name: 'Kenya → UAE (Dubai / Jebel Ali / Abu Dhabi)',
    status: 'Phase 1 Active',
    active: true,
    funding: 'KES Corporate RTGS / PesaLink (1st-Name Trust)',
    payout: 'Direct Onshore AED via UAEFTS Corporate Rails',
    sla: '15–90 Min',
    compliance: 'KYB Tier 2 · Dual-Pass AML · Travel Rule IVMS 101',
  },
  {
    name: 'Kenya → East African Community (UG / TZ / RW)',
    status: 'Phase 1 Active',
    active: true,
    funding: 'KES Corporate RTGS / PesaLink (1st-Name Trust)',
    payout: 'Direct Regional Bank & Corporate Treasury Rails',
    sla: '15–45 Min',
    compliance: 'Maker-Checker RBAC · Full KRA eTIMS Audit Trail',
  },
  {
    name: 'Nigeria → Asia / UAE (NUBAN NIP)',
    status: 'Phase 2 Expansion',
    active: false,
    funding: 'NGN Corporate NUBAN NIP Segregated Accounts',
    payout: 'Onshore RMB / AED Institutional Liquidity',
    sla: 'Q4 2027',
    compliance: 'SEC Nigeria / CBN Partner Licensing',
  },
  {
    name: 'South Africa → Asia / UAE (RTC / EFT)',
    status: 'Phase 3 Expansion',
    active: false,
    funding: 'ZAR Corporate Real-Time Clearing (RTC / EFT)',
    payout: 'Onshore RMB / AED + 20/80 eBL Preview',
    sla: '2028',
    compliance: 'FSCA CASP Licensed Partner Stack',
  },
];

const SAFEGUARDS = [
  {
    icon: Building2,
    title: 'Segregated 1st-Name Trust Accounts',
    body: 'Importer KES funds land in named Tier-1 corporate bank trust sub-accounts. Never pooled with operating funds.',
  },
  {
    icon: ShieldCheck,
    title: 'Kenya VASP Act 2025 Ring-Fencing',
    body: 'Client trade principal is 100% segregated and unencumbered under Kenya VASP no-encumbrance safeguarding rules.',
  },
  {
    icon: FileCheck2,
    title: 'Corporate KYB Tier 2 Gate',
    body: 'Certificate of Incorporation, CR12, KRA PIN, and UBO >= 20% verified before trading. Unverified entities are deterministically blocked.',
  },
  {
    icon: Ban,
    title: 'Dual-Pass TOCTOU Compliance Firewall',
    body: 'Sanctions & AML screening executes at BOTH funding and pre-release. Any mid-transit hit freezes principal in compliance quarantine.',
  },
  {
    icon: Globe,
    title: 'FATF Travel Rule (IVMS 101)',
    body: 'Cryptographic IVMS 101 counterparty handshake attached to every cross-border leg >= $1,000.',
  },
  {
    icon: Scale,
    title: 'KRA eTIMS / IDF 2026 Tax Audit Packs',
    body: 'Auto-generated statutory KRA invoices transparently itemizing 10% Excise Duty (Jul 2025) + 16% VAT on Fee+Excise (Jul 2026).',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const authSession = useZawiraStore((s) => s.authSession);
  const setSupplierLanguage = useZawiraStore((s) => s.setSupplierLanguage);
  const [activeTab, setActiveTab] = useState<PrimitiveId>('trust');
  const [callModalOpen, setCallModalOpen] = useState(false);

  const current = PRIMITIVES.find((p) => p.id === activeTab) ?? PRIMITIVES[0];

  const primaryPortalRoute =
    authSession?.kind === 'ADMIN'
      ? '/admin'
      : authSession?.kind === 'BUSINESS'
        ? '/app/dashboard'
        : '/signup';

  const primaryPortalLabel =
    authSession?.kind === 'ADMIN'
      ? 'Open Admin Console'
      : authSession?.kind === 'BUSINESS'
        ? 'Go to Dashboard'
        : 'Open Account';

  const openSupplierLink = () => {
    setSupplierLanguage('zh');
    navigate('/verify/ord-0843');
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden text-[#18181B]">
      {/* Full-Page Scroll-Reactive Maritime & Meridian Backdrop (z-0) */}
      <CorridorParallaxBackdrop />

      {/* Foreground Content Layer (z-10 above backdrop) */}
      <div className="relative z-10">
        {/* 1. Clean Sticky Institutional Header (0px overflow on 390px, 768px, 1440px) */}
        <header className="sticky top-0 z-40 border-b border-[#E5E1D8]/90 bg-[#F7F5F0]/90 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="shrink-0">
              <BrandLogo />
            </div>

            <nav className="hidden lg:flex items-center gap-8 text-[13px] font-medium text-[#52525B]">
              <a href="#solutions" className="hover:text-[#18181B] transition-colors whitespace-nowrap">
                Solutions
              </a>
              <a href="#corridors" className="hover:text-[#18181B] transition-colors whitespace-nowrap">
                Corridors
              </a>
              <a href="#compliance" className="hover:text-[#18181B] transition-colors whitespace-nowrap">
                Safeguarding
              </a>
            </nav>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {!authSession && (
                <Link
                  to="/login"
                  className="px-2.5 sm:px-3 py-1.5 text-[13px] font-medium text-[#44403C] hover:text-[#18181B] transition-colors whitespace-nowrap"
                >
                  Sign In
                </Link>
              )}

              <button
                type="button"
                onClick={() => setCallModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#D8D2C6] bg-[#FFFFFF] hover:bg-[#EFECE6] text-[13px] font-medium text-[#18181B] transition-colors whitespace-nowrap"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#0F5132]" />
                <span>Request a Call</span>
              </button>

              <Link
                to={primaryPortalRoute}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white text-[13px] font-medium transition-colors whitespace-nowrap"
              >
                <span>{primaryPortalLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            </div>
          </div>
        </header>

        {/* 2. Orbital-Style Editorial Hero Section (12-Col Split: 7 Copy / 5 Read-Only Snapshot) */}
        <section className="relative">
          <div className="max-w-7xl mx-auto px-6 pt-8 pb-16 lg:pt-12 lg:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-7 space-y-4">
                <h1 className="font-display font-semibold text-[38px] sm:text-[44px] lg:text-[50px] tracking-[-0.03em] leading-[1.06] text-[#18181B]">
                  <span className="block">Afro-Asian trade settlement.</span>
                  <span className="block text-[#57534E] mt-1">
                    Without the correspondent banking friction.
                  </span>
                </h1>

                <p className="font-sans font-normal text-[15.5px] leading-[1.65] text-[#44403C] max-w-xl">
                  Fund, lock, verify, and settle cross-border commercial invoices between Africa,
                  China, and the UAE in local fiat and regulated digital dollars.* One connected
                  platform bringing together the programmable escrow, multi-OTC liquidity, and
                  compliance infrastructure your business needs to replace legacy SWIFT wires and
                  paper Letters of Credit.
                </p>

                {/* Corridor Proof Hairline Stat Strip */}
                <div className="border-y border-[#E5E1D8] py-2.5 max-w-xl">
                  <p className="font-sans tabular-nums text-[13px] font-medium text-[#18181B] leading-relaxed">
                    Settle verified supplier invoices across Asia, the UAE, and the EAC —{' '}
                    <span className="text-[#0F5132] font-semibold">
                      Direct Repeat &amp; Protected Escrow
                    </span>{' '}
                    · 15–120 Min Settlement.
                  </p>
                </div>

                {/* Hero CTAs */}
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  <Link
                    to={primaryPortalRoute}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white font-medium text-[13.5px] transition-colors"
                  >
                    <span>
                      {authSession ? primaryPortalLabel : 'Open Account'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={openSupplierLink}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/95 hover:bg-white text-[#18181B] border border-[#D6D3CB] font-medium text-[13.5px] transition-colors"
                  >
                    <Globe className="h-4 w-4 text-[#0F5132]" />
                    View Supplier Trust Link
                  </button>
                </div>

                {/* Access Channels Line */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#57534E]">
                  <span className="font-semibold text-[#18181B]">Access it your way:</span>
                  <span>Corporate Web Portal</span>
                  <span className="text-[#D6D3CB]">·</span>
                  <span>Clearing-Agent API</span>
                  <span className="text-[#D6D3CB]">·</span>
                  <span>Dedicated OTC Desk</span>
                </div>

                {/* Regulatory Footnote */}
                <p className="text-[11.5px] text-stone-500 leading-relaxed max-w-xl">
                  *Fiat collection and safeguarding are executed through licensed Tier-1 commercial
                  bank trust accounts and regulated Payment Service Providers (PSPs) in accordance
                  with local client-asset segregation mandates. Services and supported corridors
                  vary by jurisdiction and KYB verification tier.
                </p>
              </div>

              <div className="lg:col-span-5">
                <SettlementSnapshotCard />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Institutional Proof & Metrics Strip */}
        <section className="max-w-7xl mx-auto px-6 py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                value: '1st-Name Accounts',
                sub: 'Segregated Tier-1 Kenyan corporate bank trust sub-accounts — Never Pooled',
              },
              {
                value: '15–120 Min Payout',
                sub: 'Direct onshore RMB, AED & EAC settlement across regulated regional rails',
              },
              {
                value: '12-State Escrow',
                sub: 'Deterministic programmable escrow with physical SHA-256 verification',
              },
              {
                value: 'KRA eTIMS Ready',
                sub: 'Automated fiscalized tax packs & full Regulation 22 compliance audit trails',
              },
            ].map((kpi) => (
              <div
                key={kpi.value}
                className="zawira-card bg-white/95 backdrop-blur-xs p-5 space-y-1.5"
              >
                <p className="font-display font-semibold tabular-nums text-base text-[#18181B]">
                  {kpi.value}
                </p>
                <p className="text-xs text-[#57534E] leading-relaxed">{kpi.sub}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. "One Platform, Five Institutional Primitives" */}
        <section id="solutions" className="max-w-7xl mx-auto px-6 py-14 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#0F5132]">
              Institutional Architecture
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-[#18181B]">
              One Platform, Five Institutional Primitives
            </h2>
            <p className="text-sm text-[#44403C]">
              Strictly B2B corporate trade infrastructure — zero consumer P2P apps, virtual cards,
              or retail USSD.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 space-y-2">
              {PRIMITIVES.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveTab(p.id)}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border transition-all flex items-center justify-between ${
                    activeTab === p.id
                      ? 'bg-white border-[#18181B] text-[#18181B] shadow-xs'
                      : 'bg-white/75 border-[#E7E5DF] text-[#57534E] hover:text-[#18181B] hover:bg-white'
                  }`}
                >
                  <span className="text-xs font-semibold">
                    <span className="font-sans tabular-nums text-[#57534E] mr-2">0{idx + 1}</span>
                    {p.label}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}
            </div>

            <div className="lg:col-span-8 zawira-card bg-white/95 backdrop-blur-xs p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] font-medium px-3 py-1 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
                  {current.badge}
                </span>
                <span className="text-xs font-sans tabular-nums text-[#57534E]">
                  {current.metricLabel}:{' '}
                  <strong className="text-[#18181B]">{current.metricValue}</strong>
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-xl font-semibold text-[#18181B]">
                  {current.headline}
                </h3>
                <p className="text-sm text-[#44403C] leading-relaxed">{current.summary}</p>
              </div>

              <ul className="space-y-2.5">
                {current.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-xs text-[#18181B]">
                    <CheckCircle2 className="h-4 w-4 text-[#0F5132] shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 5. Corridor & Rail Coverage Matrix */}
        <section
          id="corridors"
          className="bg-[#EFECE6]/72 backdrop-blur-[2px] border-y border-[#E5E1D8] py-16"
        >
          <div className="max-w-7xl mx-auto px-6 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#0F5132]">
                  Corridor Coverage
                </p>
                <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-[#18181B]">
                  Afro-Asian &amp; Regional Trade Rails Built for Commercial Invoices
                </h2>
              </div>
              <a
                href={getExplorerAddressUrl(CONTRACT_ADDRESSES.APEX_ESCROW)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#18181B] hover:underline"
              >
                Verify Settlement Contract on ArcScan
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {CORRIDORS.map((c) => (
                <div
                  key={c.name}
                  className={`zawira-card bg-white/95 p-6 space-y-3 ${!c.active ? 'opacity-75' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        c.active
                          ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                          : 'bg-[#F7F5F0] text-[#57534E] border-[#E5E1D8]'
                      }`}
                    >
                      {c.status}
                    </span>
                    <span className="font-sans tabular-nums text-xs text-[#57534E]">{c.sla}</span>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-[#18181B]">{c.name}</h3>
                  <div className="space-y-1.5 text-xs text-[#44403C] pt-1">
                    <p>
                      <strong className="text-[#18181B]">Funding:</strong> {c.funding}
                    </p>
                    <p>
                      <strong className="text-[#18181B]">Payout:</strong> {c.payout}
                    </p>
                    <p>
                      <strong className="text-[#18181B]">Compliance:</strong> {c.compliance}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Safeguarding & Portal-Gated Quoting CTA */}
        <section id="compliance" className="max-w-7xl mx-auto px-6 py-16 space-y-12">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#0F5132]">
              Safeguarding &amp; Audit Architecture
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-[#18181B]">
              Bank-Grade Ring-Fencing. Built for Regulators.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {SAFEGUARDS.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.title} className="zawira-card bg-white/95 p-6 space-y-2.5">
                  <div className="h-9 w-9 rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] flex items-center justify-center text-[#0F5132]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="font-display text-sm font-semibold text-[#18181B]">{s.title}</h3>
                  <p className="text-xs text-[#44403C] leading-relaxed">{s.body}</p>
                </div>
              );
            })}
          </div>

          {/* Authenticated Quoting & Onboarding Callout */}
          <div className="zawira-card bg-white/95 p-7 lg:p-8 flex flex-wrap items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                Verified Corporate Quoting Desk
              </p>
              <h3 className="font-display text-xl font-semibold text-[#18181B]">
                Live Dual-Mode Quoting &amp; 15-Minute Rate Locks Inside the Corporate Portal
              </h3>
              <p className="text-xs text-[#44403C] leading-relaxed">
                Sign in with your verified corporate account to lock live Multi-OTC FX quotes across
                Asia, the UAE, and the EAC, toggle Protected Escrow vs. Direct Repeat, and preview
                itemized KRA eTIMS / IDF 2026 tax invoices in KES.
              </p>
            </div>
            <Link
              to={authSession?.kind === 'BUSINESS' ? '/app/orders/new' : '/login?redirect=%2Fapp%2Forders%2Fnew'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white font-medium text-xs transition-colors shrink-0"
            >
              <span>Sign In to Lock a Quote</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* 7. Institutional Entry Strip & Footer */}
        <section className="border-t border-[#E5E1D8] bg-[#EFECE6]/82 backdrop-blur-[2px] py-14">
          <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#0F5132]">
                Ready to Transact
              </p>
              <h2 className="font-display text-2xl font-semibold text-[#18181B]">
                Open a 1st-Name Corporate Trade Account in Minutes
              </h2>
              <p className="text-xs text-[#44403C]">
                Test live multi-business transfers, 1:1 corporate funding, consolidator verification,
                and localized supplier trust links.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setCallModalOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#F7F5F0] text-[#18181B] border border-[#D6D3CB] font-medium text-sm transition-colors"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#0F5132]" />
                Request a Call
              </button>
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white font-medium text-sm transition-colors"
              >
                Open Corporate Account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <footer className="border-t border-[#E5E1D8] bg-[#F7F5F0]/95 pt-8 pb-20 px-6 text-xs text-[#57534E]">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
            <span>
              <strong className="text-[#18181B]">Zawira Inc.</strong> (Delaware C-Corp) ·{' '}
              <strong className="text-[#18181B]">Zawira Payments Ltd</strong> (Nairobi, Kenya · CBK
              VASP Act No. 20 of 2025 Applicant)
            </span>
            <span className="font-sans text-[11px]">
              Arc Testnet Interactive Demo · Strictly B2B Trade Infrastructure
            </span>
          </div>
        </footer>
      </div>

      <RequestCallModal open={callModalOpen} onClose={() => setCallModalOpen(false)} />
    </div>
  );
};