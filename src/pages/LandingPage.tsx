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
import { CorridorQuoteWidget } from '@/components/landing/CorridorQuoteWidget';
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
      'Every KYB-verified Kenyan importer receives a dedicated 1st-name trust sub-account at NCBA, Equity, Family Bank, KCB, or Stanbic funded via corporate RTGS or PesaLink. Zero retail co-mingling.',
    bullets: [
      'Corporate RTGS & PesaLink rails built for $10k–$500k+ trade invoices at 0.00% deposit fee',
      'M-Pesa Daraja 3.0 strictly capped at <= KES 250,000/tx (ancillary fees only)',
      'Zero-Custody Compliant Concierge aligned with Kenya VASP Act No. 20 of 2025',
    ],
    metricLabel: 'Client Float Yield (Bucket B)',
    metricValue: '$0.00 (VASP Ring-Fenced)',
    badge: 'NCBA · Equity · Family · KCB · Stanbic',
  },
  {
    id: 'dual',
    label: 'Dual-Mode B2B Settlement',
    headline: 'Protected Escrow for New Factories. Direct Repeat for Trusted Suppliers.',
    summary:
      'Lock funds in Mode 2 Protected Trade Escrow until physical cargo verification for new suppliers, then switch in one click to Mode 1 Direct Repeat or 0.00% Closed-Loop Network transfers.',
    bullets: [
      'Mode 2 Protected Trade Escrow: 1.25% all-in blended fee (0.75% FX + 0.50% Escrow)',
      'Mode 1 Direct Repeat Settlement: 0.90% all-in FX, $0 escrow fee, 15–120 min onshore payout',
      'Anti-WhatsApp-Hijack Maker-Checker RBAC enforced on all orders > $5,000',
    ],
    metricLabel: 'Repeat Settlement SLA',
    metricValue: '15–120 Minutes',
    badge: 'Mode 2 (1.25%) + Mode 1 (0.90%)',
  },
  {
    id: 'rfq',
    label: 'Multi-OTC RFQ Engine',
    headline: '15-Minute Rate Lock Across Competing Licensed OTC Desks',
    summary:
      'Simultaneously polls 3+ licensed East Africa on-ramps and 3+ regulated Asia/UAE off-ramps, routing every invoice to the lowest institutional wholesale liquidity bid.',
    bullets: [
      'East Africa: Yellow Card Wholesale, HoneyCoin Treasury, SCRYPT Institutional',
      'China / UAE: HashKey (HK SFC), StraitsX (SG MAS), Fuze / Rain / BitOasis (Dubai VARA)',
      'Deterministic 15-minute FX lock protects CFO budgets while corporate RTGS clears',
    ],
    metricLabel: 'Rate Protection',
    metricValue: '15-Minute Guaranteed Lock',
    badge: 'HK SFC · SG MAS · Dubai VARA',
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
    headline: 'verify.zawira.com — Zero Login, Zero App, Zero Crypto Jargon',
    summary:
      'Chinese and Emirati factories never install a wallet or touch digital assets. They open a localized read-only proof-of-funds link in Mandarin, Arabic, Turkish, or English before shipping.',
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
    name: 'Kenya → China (Guangzhou / Yiwu / Shenzhen)',
    status: 'Phase 1 Active',
    active: true,
    funding: 'KES Corporate RTGS / PesaLink (1st-Name Trust)',
    payout: 'Onshore RMB via HashKey (HK SFC) / StraitsX (MAS)',
    sla: '15–120 Min',
    compliance: 'SmileID KYB · TRM TOCTOU · Notabene IVMS 101',
  },
  {
    name: 'Kenya → UAE (Dubai / Jebel Ali / Abu Dhabi)',
    status: 'Phase 1 Active',
    active: true,
    funding: 'KES Corporate RTGS / PesaLink (1st-Name Trust)',
    payout: 'Onshore AED via Fuze / Rain / BitOasis (VARA)',
    sla: '15–90 Min',
    compliance: 'SmileID KYB · TRM TOCTOU · Notabene IVMS 101',
  },
  {
    name: 'Zawira Network Closed-Loop (Verified B2B)',
    status: 'Phase 1 Active',
    active: true,
    funding: '1:1 Corporate Digital Dollar Wallet (0.00% Deposit)',
    payout: 'Instant 0.00% B2B Credit or 0.50% Protected Escrow',
    sla: 'Instant (<1s)',
    compliance: 'KYB Tier 2/3 Directory · Full Audit Trail',
  },
  {
    name: 'Nigeria → China / UAE (NUBAN NIP)',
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
    body: 'Importer KES funds land in named Tier-1 corporate sub-accounts (NCBA, Equity, Family Bank, KCB, Stanbic). Never pooled with operating funds.',
  },
  {
    icon: ShieldCheck,
    title: 'Kenya VASP Act 2025 & $0 Float Yield',
    body: 'Client escrow float yield is hard-coded at $0.00 under Kenya VASP no-encumbrance rules. Client principal is 100% ring-fenced.',
  },
  {
    icon: FileCheck2,
    title: 'SmileID / Prembly KYB Tier 2 Gate',
    body: 'Certificate of Incorporation, CR12, KRA PIN, and UBO >= 20% verified before trading. Unverified entities are deterministically blocked.',
  },
  {
    icon: Ban,
    title: 'Dual-Pass TOCTOU TRM Labs Firewall',
    body: 'Sanctions & AML screening executes at BOTH funding and pre-release. Any mid-transit hit freezes principal in compliance quarantine.',
  },
  {
    icon: Globe,
    title: 'Notabene FATF Travel Rule (IVMS 101)',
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
        : 'Open Corporate Account';

  const openSupplierLink = () => {
    setSupplierLanguage('zh');
    navigate('/verify/ord-0843');
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18181B]">
      {/* 1. Clean Sticky Institutional Header */}
      <header className="sticky top-0 z-40 border-b border-[#E5E1D8] bg-[#F7F5F0]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <BrandLogo />

          <nav className="hidden md:flex items-center gap-8 text-[13px] font-medium text-[#64615B]">
            <a href="#solutions" className="hover:text-[#18181B] transition-colors">
              Solutions
            </a>
            <a href="#corridors" className="hover:text-[#18181B] transition-colors">
              Corridors
            </a>
            <a href="#compliance" className="hover:text-[#18181B] transition-colors">
              Safeguarding
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {authSession ? (
              <Link
                to={primaryPortalRoute}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#18181B] hover:bg-[#27272A] text-white transition-colors"
              >
                {primaryPortalLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-[#18181B] bg-white hover:bg-[#EFECE6] border border-[#E5E1D8] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#18181B] hover:bg-[#27272A] text-white transition-colors"
                >
                  Open Corporate Account
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 2. Warm Blended Editorial Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#FBF9F5] via-[#F4EFE6] to-[#EDE5D8]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.14] mix-blend-multiply"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=2000&q=80')",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-b from-transparent via-[#F7F5F0]/75 to-[#F7F5F0]"
        />

        <div className="relative max-w-7xl mx-auto px-6 pt-16 pb-24 lg:pt-24 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#18181B] leading-[1.08]">
                Programmable B2B Trade Escrow &amp; Settlement for Africa ↔ Asia
              </h1>

              <p className="text-base text-[#64615B] leading-relaxed max-w-xl">
                Replace 4%–8% bank FX spreads, 5-day SWIFT wires, and paper Letters of Credit.
                Settle verified invoices in China (RMB) and the UAE (AED) at 1.25% protected
                escrow or 0.90% direct repeat in 15–120 minutes.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={primaryPortalRoute}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-sm transition-colors"
                >
                  {primaryPortalLabel}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={openSupplierLink}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-[#EFECE6] text-[#18181B] border border-[#E5E1D8] font-semibold text-sm transition-colors"
                >
                  <Globe className="h-4 w-4 text-[#0F5132]" />
                  View Supplier Trust Link
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <CorridorQuoteWidget />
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
              sub: 'Segregated NCBA / Equity / Family / KCB / Stanbic — Never Pooled',
            },
            {
              value: '15–120 Min Payout',
              sub: 'Onshore RMB & AED via HK SFC, SG MAS & Dubai VARA',
            },
            {
              value: '12-State Escrow',
              sub: 'Deterministic smart escrow with physical SHA-256 verification',
            },
            {
              value: '$0 Client Yield',
              sub: 'Phase 1 Kenya VASP no-encumbrance fence · 100% ring-fenced',
            },
          ].map((kpi) => (
            <div key={kpi.value} className="zawira-card p-5 space-y-1.5">
              <p className="font-mono-num text-base font-bold text-[#18181B]">{kpi.value}</p>
              <p className="text-xs text-[#64615B] leading-relaxed">{kpi.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. "One Platform, Five Institutional Primitives" */}
      <section id="solutions" className="max-w-7xl mx-auto px-6 py-16 space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#0F5132]">
            Institutional Architecture
          </p>
          <h2 className="text-3xl font-extrabold tracking-tight text-[#18181B]">
            One Platform, Five Institutional Primitives
          </h2>
          <p className="text-sm text-[#64615B]">
            Strictly B2B corporate trade infrastructure — zero consumer P2P apps, virtual cards, or
            retail USSD.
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
                    ? 'bg-white border-[#18181B] text-[#18181B] shadow-[0_1px_3px_rgba(24,24,27,0.06)]'
                    : 'bg-[#EFECE6]/70 border-transparent text-[#64615B] hover:text-[#18181B] hover:bg-[#EFECE6]'
                }`}
              >
                <span className="text-xs font-semibold">
                  <span className="font-mono-num text-[#64615B] mr-2">0{idx + 1}</span>
                  {p.label}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 zawira-card p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-mono-num px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
                {current.badge}
              </span>
              <span className="text-xs font-mono-num text-[#64615B]">
                {current.metricLabel}:{' '}
                <strong className="text-[#18181B]">{current.metricValue}</strong>
              </span>
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-bold text-[#18181B]">{current.headline}</h3>
              <p className="text-sm text-[#64615B] leading-relaxed">{current.summary}</p>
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
      <section id="corridors" className="bg-[#EFECE6]/60 border-y border-[#E5E1D8] py-16">
        <div className="max-w-7xl mx-auto px-6 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#0F5132]">
                Corridor Coverage
              </p>
              <h2 className="text-3xl font-extrabold tracking-tight text-[#18181B]">
                Afro-Asian Trade Rails Built for $50k+ Invoices
              </h2>
            </div>
            <a
              href={getExplorerAddressUrl(CONTRACT_ADDRESSES.APEX_ESCROW)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-mono-num text-[#18181B] hover:underline"
            >
              Verify Settlement Contract on ArcScan
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {CORRIDORS.map((c) => (
              <div
                key={c.name}
                className={`zawira-card p-6 space-y-3 ${!c.active ? 'opacity-70' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      c.active
                        ? 'bg-[#ECFDF5] text-[#0F5132] border-[#A7F3D0]'
                        : 'bg-[#F7F5F0] text-[#64615B] border-[#E5E1D8]'
                    }`}
                  >
                    {c.status}
                  </span>
                  <span className="font-mono-num text-xs text-[#64615B]">{c.sla}</span>
                </div>
                <h3 className="text-sm font-bold text-[#18181B]">{c.name}</h3>
                <div className="space-y-1.5 text-xs text-[#64615B] pt-1">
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

      {/* 6. Safeguarding & Client-Facing Transparent Fee Schedule */}
      <section id="compliance" className="max-w-7xl mx-auto px-6 py-16 space-y-12">
        <div className="max-w-2xl space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#0F5132]">
            Safeguarding &amp; Audit Architecture
          </p>
          <h2 className="text-3xl font-extrabold tracking-tight text-[#18181B]">
            Bank-Grade Ring-Fencing. Built for Regulators.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {SAFEGUARDS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.title} className="zawira-card p-6 space-y-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] flex items-center justify-center text-[#0F5132]">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-[#18181B]">{s.title}</h3>
                <p className="text-xs text-[#64615B] leading-relaxed">{s.body}</p>
              </div>
            );
          })}
        </div>

        {/* Client-Facing Transparent Fee Schedule (Zero Internal Margins/Burn Rate) */}
        <div className="zawira-card p-7 lg:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                Transparent Corporate Pricing
              </p>
              <h3 className="text-xl font-bold text-[#18181B] mt-1">
                Save 3%–6% vs Traditional Bank SWIFT &amp; Paper L/Cs
              </h3>
            </div>
            <span className="font-mono-num text-xs px-3 py-1.5 rounded-xl bg-[#F7F5F0] border border-[#E5E1D8] text-[#64615B]">
              1st-Name Corporate Deposits: 0.00% Fee · Statutory KRA VAT/Excise Itemized
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                title: 'Mode 2 · Protected Trade Escrow',
                rate: '1.25%',
                tag: 'New Overseas Suppliers',
                detail: '0.75% FX + 0.50% Escrow workflow · Released only upon verified cargo receipt.',
              },
              {
                title: 'Mode 1 · Direct Repeat Settlement',
                rate: '0.90%',
                tag: 'Trusted Overseas Suppliers',
                detail: '0.90% all-in FX · $0 escrow fee · 15–120 minute onshore RMB / AED payout.',
              },
              {
                title: 'Zawira Network · Closed-Loop B2B',
                rate: '0.00%',
                tag: 'Verified Network Partners',
                detail: '0.00% instant corporate transfers (or 0.50% if protected escrow is enabled).',
              },
            ].map((tier) => (
              <div
                key={tier.title}
                className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-5 space-y-2"
              >
                <p className="text-xs font-semibold text-[#64615B]">{tier.title}</p>
                <div className="flex items-baseline justify-between">
                  <span className="font-mono-num text-2xl font-extrabold text-[#18181B]">
                    {tier.rate}
                  </span>
                  <span className="text-[11px] font-semibold text-[#0F5132]">{tier.tag}</span>
                </div>
                <p className="text-xs text-[#64615B] leading-relaxed">{tier.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Institutional Entry Strip & Footer */}
      <section className="border-t border-[#E5E1D8] bg-[#EFECE6]/70 py-14">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#0F5132]">
              Ready to Transact
            </p>
            <h2 className="text-2xl font-extrabold text-[#18181B]">
              Open a 1st-Name Corporate Trade Account in Minutes
            </h2>
            <p className="text-xs text-[#64615B]">
              Test live multi-business transfers, 1:1 corporate funding, consolidator verification,
              and localized supplier trust links.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-[#F7F5F0] text-[#18181B] border border-[#E5E1D8] font-semibold text-sm transition-colors"
            >
              Sign In (Demo Accounts)
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-sm transition-colors"
            >
              Open Corporate Account
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#E5E1D8] bg-[#F7F5F0] pt-8 pb-20 px-6 text-xs text-[#64615B]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>
            <strong className="text-[#18181B]">Zawira Inc.</strong> (Delaware C-Corp) ·{' '}
            <strong className="text-[#18181B]">Zawira Payments Ltd</strong> (Nairobi, Kenya · CBK
            VASP Act No. 20 of 2025 Applicant)
          </span>
          <span className="font-mono-num text-[11px]">
            Arc Testnet Interactive Demo · Strictly B2B Trade Infrastructure
          </span>
        </div>
      </footer>
    </div>
  );
};