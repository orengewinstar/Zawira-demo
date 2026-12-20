import React, { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  Landmark,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { REFERENCE_FX } from '@/config/constants';
import {
  DEFAULT_PARTNER_ID,
  getPartnerById,
} from '@/config/partnerDirectory';
import { calculateTradePricing } from '@/engine/unitEconomics';
import { BrandLogo } from '@/components/layout/BrandLogo';
import {
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { CreateOrderPage } from '@/pages/CreateOrderPage';
import { useZawiraStore } from '@/store/useZawiraStore';
import type { CorridorCode, TradeMode } from '@/types/domain';
import { MAX_DEMO_TX_USD, parseSafeAmount, sanitizeCurrencyInput } from '@/utils/sanitizeAmount';

type FrontDoorStep = 'LANDING_QUOTE' | 'NEW_ACCOUNT' | 'ONE_TIME_KYB' | 'ORDER_FORM';

export const PartnerCheckoutPage: React.FC = () => {
  const { partnerId } = useParams<{ partnerId?: string }>();
  const [searchParams] = useSearchParams();

  const partner =
    getPartnerById(partnerId) ?? getPartnerById(DEFAULT_PARTNER_ID)!;

  const queryTagId = searchParams.get('tag') ?? undefined;
  const queryImporterName = searchParams.get('importer') ?? undefined;

  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const partnerKybReferrals = useZawiraStore((s) => s.partnerKybReferrals);
  const quickLoginBusiness = useZawiraStore((s) => s.quickLoginBusiness);
  const registerBusiness = useZawiraStore((s) => s.registerBusiness);
  const completeBusinessKybTier2 = useZawiraStore((s) => s.completeBusinessKybTier2);

  const isPartnerPreview = authSession?.kind === 'LOGISTICS';
  const currentBusiness =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  // Check if partner pre-cleared this importer in the Fast-Track KYB Queue
  const matchingPreClearedReferral = useMemo(() => {
    return partnerKybReferrals.find(
      (r) =>
        r.partnerId === partner.partnerId &&
        r.status === 'KYB_TIER_2_CLEARED' &&
        ((queryTagId && r.importerTagId.toUpperCase() === queryTagId.toUpperCase()) ||
          (queryImporterName &&
            r.companyName.toLowerCase() === queryImporterName.toLowerCase()))
    );
  }, [partnerKybReferrals, partner.partnerId, queryTagId, queryImporterName]);

  // Live Zero-Friction Quote Calculator state
  const [calcMode, setCalcMode] = useState<TradeMode>('MODE_2_ESCROW');
  const [calcCorridor, setCalcCorridor] = useState<CorridorCode>('KE_CN');
  const [rawPrincipal, setRawPrincipal] = useState<string>('50,000');
  const calcPrincipalUsd = parseSafeAmount(rawPrincipal, MAX_DEMO_TX_USD) || 50_000;

  const pricing = useMemo(
    () =>
      calculateTradePricing({
        principalUsd: calcPrincipalUsd,
        mode: calcMode,
        channel: calcMode === 'MODE_2_ESCROW' ? 'EMBEDDED_CONSOLIDATOR' : 'DIRECT',
        corridor: calcCorridor,
      }),
    [calcPrincipalUsd, calcMode, calcCorridor]
  );

  // Explicit step state so a logged-in Logistics Partner previewing the link sees Step 1 (Landing Quote)
  const [step, setStep] = useState<FrontDoorStep>(() => {
    if (currentBusiness && currentBusiness.kybTier >= 2) return 'ORDER_FORM';
    if (currentBusiness && currentBusiness.kybTier < 2) return 'ONE_TIME_KYB';
    return 'LANDING_QUOTE';
  });

  // Inline New Importer Registration state
  const [legalName, setLegalName] = useState(
    queryImporterName ?? matchingPreClearedReferral?.companyName ?? ''
  );
  const [workEmail, setWorkEmail] = useState('');
  const [kraPin, setKraPin] = useState(matchingPreClearedReferral?.kraPin ?? '');
  const [cr12Ref, setCr12Ref] = useState(matchingPreClearedReferral?.cr12Ref ?? '');
  const [directorName, setDirectorName] = useState('');
  const [passkeyConfirmed, setPasskeyConfirmed] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const effectiveStep: FrontDoorStep =
    step === 'ORDER_FORM' && currentBusiness && currentBusiness.kybTier < 2
      ? 'ONE_TIME_KYB'
      : step;

  const stepIndex =
    effectiveStep === 'LANDING_QUOTE'
      ? 1
      : effectiveStep === 'NEW_ACCOUNT'
        ? 2
        : effectiveStep === 'ONE_TIME_KYB'
          ? 3
          : 4;

  const handleReturningSignIn = (bizId: string) => {
    setFormError(null);
    const res = quickLoginBusiness(bizId);
    if (!res.ok) {
      setFormError(res.error ?? 'Unable to sign in.');
      return;
    }
    const biz = businessAccounts.find((b) => b.id === bizId);
    setStatusBanner(
      biz
        ? `Signed in as ${biz.legalName} (KYB Tier ${biz.kybTier} Verified) \u2014 skipped onboarding.`
        : 'Signed in \u2014 skipped onboarding.'
    );
    setStep('ORDER_FORM');
  };

  const handlePrefillSampleImporter = () => {
    const suffix = Math.floor(100 + Math.random() * 899);
    setLegalName('Rift Valley Agro-Machinery Imports Ltd');
    setWorkEmail(`treasury${suffix}@riftvalleyagro.co.ke`);
    setKraPin('P052019447M');
    setCr12Ref('CR12-PVT-2023-44910');
    setDirectorName('David Kiprop (Managing Director)');
    setPasskeyConfirmed(true);
    setFormError(null);
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const preCleared = partnerKybReferrals.find(
      (r) =>
        r.status === 'KYB_TIER_2_CLEARED' &&
        (r.kraPin.toUpperCase() === kraPin.trim().toUpperCase() ||
          r.companyName.toLowerCase() === legalName.trim().toLowerCase())
    );

    const res = registerBusiness({
      legalName,
      country: 'Kenya',
      registrationNumber: cr12Ref || `CR12-PVT-2026-${Math.floor(10000 + Math.random() * 89999)}`,
      taxId: kraPin || `P052${Math.floor(100000 + Math.random() * 899999)}K`,
      uboConfirmed: Boolean(preCleared),
      email: workEmail,
      password: 'DemoPasskey@2026',
      passkeyBound: passkeyConfirmed,
      contactName: directorName || 'Corporate Finance Officer',
      originatingPartnerId: partner.partnerId,
      originatingPartnerName: partner.legalName,
      partnerTagId: queryTagId ?? preCleared?.importerTagId,
      kybTierOverride: preCleared ? 2 : 1,
    });

    if (!res.ok) {
      setFormError(res.error ?? 'Please complete all required corporate fields.');
      return;
    }

    if (preCleared) {
      setStatusBanner(
        `Fast-Track KYB Shortcut Applied: ${partner.shortName} pre-cleared ${legalName.trim()} (${preCleared.importerTagId}). Ready to fund immediately!`
      );
      setStep('ORDER_FORM');
    } else {
      setStatusBanner(
        `Corporate account created and permanently tagged to ${partner.shortName}. Complete one-time Fast-Track KYB Tier 2 below to unlock your 1st-name bank trust vIBAN.`
      );
      setStep('ONE_TIME_KYB');
    }
  };

  const handleCompleteKyb = () => {
    if (!currentBusiness) return;
    const res = completeBusinessKybTier2(currentBusiness.id, {
      registrationNumber: cr12Ref || currentBusiness.registrationNumber,
      taxId: kraPin || currentBusiness.taxId,
    });
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setStatusBanner(res.message);
    setStep('ORDER_FORM');
  };

  const kenyanImporters = businessAccounts.filter((b) => b.corridorRole === 'IMPORTER');

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18181B]">
      {/* Partner Preview Strip (ONLY visible when previewed from a Logistics Partner session) */}
      {isPartnerPreview && (
        <div className="border-b border-[#0F5132]/20 bg-[#EFECE6] px-4 py-2.5">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#18181B]">
              <span className="rounded-full bg-[#0F5132] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                Partner Preview Mode
              </span>
              <span>
                This is the standalone hosted checkout page your Kenyan importers see when you share{' '}
                <code className="rounded bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[11px] text-[#0F5132]">
                  /checkout/partner/{partner.partnerId}
                </code>{' '}
                on WhatsApp.
              </span>
            </div>
            <Link
              to={`/consolidator?partner=${encodeURIComponent(partner.partnerId)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#18181B] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#18181B] transition hover:bg-[#18181B] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Partner Portal
            </Link>
          </div>
        </div>
      )}

      {/* Clean Standalone Hosted Co-Branded Top Header (No AppShell Sidebar) */}
      <header className="sticky top-0 z-30 border-b border-[#E5E1D8] bg-[#FFFFFF]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="shrink-0 hover:opacity-85">
              <BrandLogo />
            </Link>
            <span className="text-sm font-light text-[#A1A1AA]">&times;</span>
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-bold text-[#18181B]">
                {partner.legalName}
              </p>
              <p className="text-[11px] text-[#64615B] truncate">
                {partner.hubLocation} &middot;{' '}
                <span className="font-mono text-[#0F5132]">{partner.partnerId}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-1 text-[11px] font-medium text-[#52525B] tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0F5132]" />
              USD/KES <strong className="text-[#18181B]">{REFERENCE_FX.KES_PER_USD}</strong>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#0F5132]/20 bg-[#0F5132]/10 px-3 py-1 text-[11px] font-semibold text-[#0F5132]">
              <ShieldCheck className="h-3.5 w-3.5" />
              1st-Name Bank Trust &middot; $0 Yield
            </span>
            {currentBusiness && (
              <Link
                to="/app/dashboard"
                className="rounded-full border border-[#D8D2C6] bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold text-[#18181B] hover:bg-[#EFECE6]"
              >
                {currentBusiness.legalName.split(' ').slice(0, 2).join(' ')}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
        {/* Prominent Co-Branded Hero Card (Zero Crypto Jargon, Zero Partner Commission Leak) */}
        <section className="rounded-2xl border border-[#0F5132]/20 bg-[#FFFFFF] p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-3 py-1 text-xs font-semibold text-[#0F5132]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Neutral Payment Infrastructure &middot; Partner-Attributed
                </span>
                <span className="rounded-full bg-[#EFECE6] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#18181B]">
                  {partner.partnerId}
                </span>
                {matchingPreClearedReferral && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#0F5132]/30 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#0F5132]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Pre-Cleared KYB Referral ({matchingPreClearedReferral.importerTagId})
                  </span>
                )}
              </div>
              <h1 className="font-heading text-xl font-bold tracking-tight text-[#18181B] sm:text-2xl">
                Escrow &amp; FX Powered by Zawira &mdash; Freight &amp; Verification by{' '}
                <span className="text-[#0F5132]">{partner.legalName}</span>
              </h1>
              <p className="text-xs leading-relaxed text-[#52525B]">
                Protected Trade Escrow held in a segregated 1st-Name Kenyan Bank Trust sub-account
                ($0 Client Float Yield) and settled via Regulated USD Settlement upon geotagged
                cargo verification. You own your corporate Zawira account and remain 100% free to
                ship with any verified logistics partner or send direct repeat wires anytime.
              </p>
            </div>
          </div>

          {/* 4-Step Compliance Progress Strip */}
          <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#EFECE6] pt-4 sm:grid-cols-4">
            {[
              { num: 1, label: 'Co-Branded Quote Preview' },
              { num: 2, label: 'Corporate Account / Sign-In' },
              { num: 3, label: 'One-Time Fast-Track KYB' },
              { num: 4, label: 'Order Lock & Bank Funding' },
            ].map((item) => {
              const done = stepIndex > item.num;
              const active = stepIndex === item.num;
              return (
                <div
                  key={item.num}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                    active
                      ? 'border-[#0F5132] bg-[#0F5132]/[0.06] font-semibold text-[#18181B]'
                      : done
                        ? 'border-[#0F5132]/25 bg-[#F7F5F0] text-[#0F5132]'
                        : 'border-[#EFECE6] bg-[#F7F5F0]/50 text-[#71717A]'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                      done
                        ? 'bg-[#0F5132] text-white'
                        : active
                          ? 'bg-[#18181B] text-white'
                          : 'bg-[#E5E1D8] text-[#52525B]'
                    }`}
                  >
                    {done ? '\u2713' : item.num}
                  </span>
                  <span className="truncate">{item.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {statusBanner && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#0F5132]/25 bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#0F5132]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusBanner}</span>
          </div>
        )}

        {formError && (
          <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
            {formError}
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 1: ZERO-FRICTION QUOTE PREVIEW & SMART FRONT DOOR CHOOSER    */}
        {/* ================================================================= */}
        {effectiveStep === 'LANDING_QUOTE' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Left: Live Zero-Friction KES -> RMB/AED Quote Preview */}
            <div className="lg:col-span-7 rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5132]">
                    Step 1 &middot; Live Quote Preview (No Login Required)
                  </p>
                  <h2 className="mt-0.5 font-heading text-lg font-bold text-[#18181B]">
                    Preview Exact KES Wire &amp; Supplier Payout
                  </h2>
                </div>
                <span className="rounded-full bg-[#EFECE6] px-2.5 py-1 text-[11px] font-semibold text-[#18181B]">
                  15-Min Institutional FX Lock
                </span>
              </div>

              {/* Corridor & Mode Selectors */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                    Supplier Corridor
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EFECE6] p-1">
                    <button
                      type="button"
                      onClick={() => setCalcCorridor('KE_CN')}
                      className={`rounded-lg py-2 text-xs font-semibold transition ${
                        calcCorridor === 'KE_CN'
                          ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                          : 'text-[#64615B]'
                      }`}
                    >
                      China (RMB)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalcCorridor('KE_AE')}
                      className={`rounded-lg py-2 text-xs font-semibold transition ${
                        calcCorridor === 'KE_AE'
                          ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                          : 'text-[#64615B]'
                      }`}
                    >
                      UAE (AED)
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                    Settlement Protection
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EFECE6] p-1">
                    <button
                      type="button"
                      onClick={() => setCalcMode('MODE_2_ESCROW')}
                      className={`rounded-lg py-2 text-xs font-semibold transition ${
                        calcMode === 'MODE_2_ESCROW'
                          ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                          : 'text-[#64615B]'
                      }`}
                    >
                      Protected Escrow
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalcMode('MODE_1_DIRECT')}
                      className={`rounded-lg py-2 text-xs font-semibold transition ${
                        calcMode === 'MODE_1_DIRECT'
                          ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                          : 'text-[#64615B]'
                      }`}
                    >
                      Direct Repeat
                    </button>
                  </div>
                </div>
              </div>

              {/* Principal Input */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                  Supplier Commercial Invoice Principal (USD Equivalent)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-base font-bold text-[#64615B]">
                    $
                  </span>
                  <input
                    type="text"
                    value={rawPrincipal}
                    onChange={(e) =>
                      setRawPrincipal(sanitizeCurrencyInput(e.target.value, MAX_DEMO_TX_USD))
                    }
                    className="w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] py-3 pl-9 pr-16 font-mono-num text-xl font-bold text-[#18181B] tabular-nums focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#64615B]">
                    USD
                  </span>
                </div>
              </div>

              {/* Live Settlement Summary Box */}
              <div className="rounded-2xl border border-[#E5E1D8] bg-[#F7F5F0] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#52525B]">Locked FX Reference Rate</span>
                  <span className="font-mono-num font-semibold text-[#18181B] tabular-nums">
                    {pricing.fxRateKesPerUsd.toFixed(2)} KES/USD &middot;{' '}
                    {pricing.payoutRatePerUsd.toFixed(4)} {pricing.payoutCurrency}/USD
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#52525B]">
                    Zawira Service Fee ({(pricing.blendedFeeBps / 100).toFixed(2)}%)
                  </span>
                  <span className="font-mono-num font-semibold text-[#18181B] tabular-nums">
                    {formatUsd(pricing.blendedFeeUsd)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#52525B]">
                    KRA Statutory Taxes (10% Excise + 16% VAT on fee only)
                  </span>
                  <span className="font-mono-num font-semibold text-[#18181B] tabular-nums">
                    {formatUsd(pricing.totalTaxUsd)} ($0 on principal)
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[#E2DDD4] pt-2.5">
                  <span className="font-semibold text-[#18181B]">
                    Total Corporate Bank Wire (KES incl. KRA tax)
                  </span>
                  <span className="font-mono-num text-base font-bold text-[#18181B] tabular-nums">
                    {formatKes(pricing.totalBuyerKesInclTax)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#0F5132]/20 bg-[#FFFFFF] px-3.5 py-2.5">
                  <div>
                    <p className="text-[11px] font-semibold text-[#0F5132]">
                      Supplier Receives Onshore ({pricing.payoutCurrency})
                    </p>
                    <p className="text-[10px] text-[#64615B]">
                      Settled in 15&ndash;120 min upon verified milestone
                    </p>
                  </div>
                  <p className="font-mono-num text-lg font-bold text-[#0F5132] tabular-nums">
                    {formatPayoutFiat(pricing.supplierPayoutFiat, pricing.payoutCurrency)}
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Smart Front Door (Path 1 New Importer vs Path 2 Returning Importer) */}
            <div className="lg:col-span-5 space-y-4">
              {/* Path 1: First-Time Importer (KYB Required First per VASP Reg. 32) */}
              <div className="rounded-2xl border border-[#0F5132]/30 bg-[#FFFFFF] p-5 shadow-sm space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F5132] text-white">
                      <UserPlus className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0F5132]">
                        Path 1 &middot; First-Time Importer
                      </p>
                      <h3 className="font-heading text-sm font-bold text-[#18181B]">
                        New to Zawira? Create Corporate Account
                      </h3>
                    </div>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#52525B]">
                  Under Kenya&apos;s POCAMLA &amp; VASP Regulations (2026, Reg. 32), corporate due
                  diligence is completed once before funding. Create your corporate login and unlock
                  your dedicated 1st-name Kenyan bank trust account under our{' '}
                  <strong className="text-[#18181B]">&lt;24h Fast-Track Partner KYB SLA</strong>.
                </p>

                {matchingPreClearedReferral && (
                  <div className="rounded-xl border border-[#0F5132]/25 bg-[#ECFDF5] px-3 py-2 text-[11px] font-medium text-[#0F5132]">
                    <strong>Pre-Cleared Shortcut Detected:</strong> {partner.shortName} already
                    cleared {matchingPreClearedReferral.companyName} in the Fast-Track KYB Queue
                    &mdash; you will skip Step 3 KYB automatically!
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setStep('NEW_ACCOUNT');
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F5132] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#0B3D25]"
                >
                  Start Order &mdash; Create Corporate Account
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* Path 2: Returning KYB-Verified Importer (Skip KYB -> 2-Min Fast Path) */}
              <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5 space-y-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFECE6] text-[#18181B]">
                    <UserCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64615B]">
                      Path 2 &middot; Existing KYB-Verified Importer
                    </p>
                    <h3 className="font-heading text-sm font-bold text-[#18181B]">
                      Already Have a Zawira Account? 1-Click Sign In
                    </h3>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#52525B]">
                  Skip onboarding completely and go straight to invoice lock &amp; funding with{' '}
                  <strong className="text-[#18181B]">{partner.shortName}</strong> pre-selected for
                  cargo verification.
                </p>

                <div className="space-y-2">
                  {kenyanImporters.map((biz) => {
                    const isSameOrigin = biz.originatingPartnerId === partner.partnerId;
                    const isCrossPartner =
                      Boolean(biz.originatingPartnerId) &&
                      biz.originatingPartnerId !== partner.partnerId;

                    return (
                      <button
                        key={biz.id}
                        type="button"
                        onClick={() => handleReturningSignIn(biz.id)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3.5 py-2.5 text-left transition hover:border-[#0F5132] hover:bg-[#FFFFFF]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#18181B]">
                            {biz.legalName}
                          </p>
                          <p className="text-[10px] text-[#64615B]">
                            {biz.zawiraId} &middot; KYB Tier {biz.kybTier} Verified
                            {isSameOrigin && ' \u00b7 Returning Client'}
                            {isCrossPartner && ' \u00b7 Verified Multi-Agent Account'}
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#18181B] px-2.5 py-1.5 text-[11px] font-semibold text-white">
                          Sign In
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 2: INLINE CORPORATE ACCOUNT CREATION (PERMANENT TAG STAMP)   */}
        {/* ================================================================= */}
        {effectiveStep === 'NEW_ACCOUNT' && (
          <div className="mx-auto max-w-2xl rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5132]">
                  Step 2 of 4 &middot; Corporate Account Creation
                </p>
                <h2 className="mt-0.5 font-heading text-lg font-bold text-[#18181B]">
                  Create Your Corporate Account
                </h2>
                <p className="mt-1 text-xs text-[#52525B]">
                  Your company profile is created under your own legal control (free to ship with
                  any verified partner) with referral credit attributed to{' '}
                  <strong>{partner.legalName}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePrefillSampleImporter}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C6] bg-[#F7F5F0] px-3 py-1.5 text-[11px] font-semibold text-[#18181B] hover:bg-[#EFECE6]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#0F5132]" />
                Prefill Sample Importer
              </button>
            </div>

            <form onSubmit={handleCreateAccount} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#18181B]">
                    Registered Kenyan Company Legal Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rift Valley Agro-Machinery Imports Ltd"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3.5 py-2.5 text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18181B]">Corporate Work Email</label>
                  <input
                    type="email"
                    required
                    placeholder="cfo@company.co.ke"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3.5 py-2.5 text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18181B]">
                    Director / Finance Officer Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. David Kiprop (CFO)"
                    value={directorName}
                    onChange={(e) => setDirectorName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3.5 py-2.5 text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18181B]">Company KRA PIN</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. P052019447M"
                    value={kraPin}
                    onChange={(e) => setKraPin(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3.5 py-2.5 font-mono text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18181B]">
                    Form CR12 / Incorporation Number
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CR12-PVT-2023-44910"
                    value={cr12Ref}
                    onChange={(e) => setCr12Ref(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3.5 py-2.5 font-mono text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={passkeyConfirmed}
                  onChange={(e) => setPasskeyConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#0F5132]"
                />
                <span className="text-xs text-[#3F3F46]">
                  Bind WebAuthn Passkey for CFO Maker-Checker approvals on trades above $5,000
                  (anti-WhatsApp-hijack protection).
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('LANDING_QUOTE')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D2C6] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#18181B] hover:bg-[#EFECE6]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Quote Preview
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F5132] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0B3D25]"
                >
                  Create Corporate Account &amp; Continue to KYB
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 3: ONE-TIME FAST-TRACK CORPORATE KYB TIER 2 (<24H SLA)       */}
        {/* ================================================================= */}
        {effectiveStep === 'ONE_TIME_KYB' && currentBusiness && (
          <div className="mx-auto max-w-2xl rounded-2xl border border-[#0F5132]/25 bg-[#FFFFFF] p-6 sm:p-7 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                  <Clock className="h-3 w-3" />
                  Priority Partner Fast-Track KYB (&lt;24h SLA)
                </span>
                <h2 className="mt-2 font-heading text-lg font-bold text-[#18181B]">
                  One-Time Corporate Due Diligence (KYB Tier 2)
                </h2>
                <p className="mt-1 text-xs text-[#52525B]">
                  Required under Kenya POCAMLA &amp; VASP Regulations (Legal Notice No. 134, Reg.
                  32) before your 1st-name Kenyan bank trust account number unlocks.
                </p>
              </div>
              <Lock className="h-5 w-5 text-[#0F5132] shrink-0" />
            </div>

            <div className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] p-4 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
              <div>
                <p className="text-[10px] uppercase text-[#71717A]">Corporate Entity</p>
                <p className="font-semibold text-[#18181B]">{currentBusiness.legalName}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#71717A]">KRA PIN &amp; CR12</p>
                <p className="font-mono font-semibold text-[#18181B]">
                  {currentBusiness.taxId} &middot; {currentBusiness.registrationNumber}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
              {[
                {
                  title: 'Certificate of Incorporation & CR12',
                  desc: 'Matched with Registrar of Companies Kenya',
                  icon: FileCheck2,
                },
                {
                  title: 'KRA PIN & Corporate Bank Account',
                  desc: `Provisional 1st-Name Trust: ${currentBusiness.bankName}`,
                  icon: Landmark,
                },
                {
                  title: 'SmileID / Prembly UBO (\u226520%) Liveness',
                  desc: 'Biometric director verification ready',
                  icon: UserCheck,
                },
                {
                  title: 'TRM Labs AML & Sanctions Screen',
                  desc: 'Real-time OFAC / UN / EU sanctions check',
                  icon: ShieldCheck,
                },
              ].map((check) => {
                const Icon = check.icon;
                return (
                  <div
                    key={check.title}
                    className="flex items-start gap-2.5 rounded-xl border border-[#E5E1D8] bg-[#F7F5F0]/70 p-3"
                  >
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" />
                    <div>
                      <p className="font-semibold text-[#18181B]">{check.title}</p>
                      <p className="text-[11px] text-[#64615B]">{check.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE6] pt-4">
              <p className="text-[11px] text-[#64615B]">
                Once cleared, future orders take under 2 minutes with zero repeat KYB.
              </p>
              <button
                type="button"
                onClick={handleCompleteKyb}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F5132] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0B3D25]"
              >
                <Sparkles className="h-4 w-4" />
                Complete One-Time KYB Tier 2 Verification (Unlock Bank Trust)
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 4: AUTHENTICATED & KYB-CLEARED ORDER CREATION                */}
        {/* ================================================================= */}
        {effectiveStep === 'ORDER_FORM' && currentBusiness && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0F5132]/25 bg-[#FFFFFF] px-5 py-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F5132]/10 text-[#0F5132]">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-semibold text-[#18181B]">
                    {currentBusiness.legalName}{' '}
                    <span className="font-mono text-[11px] font-normal text-[#64615B]">
                      ({currentBusiness.zawiraId})
                    </span>
                  </p>
                  <p className="text-[11px] text-[#0F5132]">
                    KYB Tier {currentBusiness.kybTier} Cleared &middot; 1st-Name Trust vIBAN:{' '}
                    <span className="font-mono font-semibold">{currentBusiness.viban}</span> (
                    {currentBusiness.bankName})
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-1 text-[11px] font-medium text-[#3F3F46]">
                  Shipment Verifier: <strong className="text-[#18181B]">{partner.shortName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setStep('LANDING_QUOTE')}
                  className="text-[11px] font-semibold text-[#64615B] underline underline-offset-4 hover:text-[#18181B]"
                >
                  Switch Importer
                </button>
              </div>
            </div>

            <CreateOrderPage
              hostedPartner={partner}
              hostedTagId={queryTagId ?? currentBusiness.partnerTagId}
              hostedInitialPrincipalUsd={calcPrincipalUsd}
              hostedInitialMode={calcMode}
              hostedInitialCorridor={calcCorridor}
            />
          </div>
        )}
      </main>
    </div>
  );
};