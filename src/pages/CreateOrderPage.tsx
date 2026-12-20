import { MAX_DEMO_TX_USD, parseSafeAmount, sanitizeCurrencyInput } from '@/utils/sanitizeAmount';
import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingDown,
  Wallet,
  Zap,
} from 'lucide-react';
import { COMPLIANCE_LIMITS, REFERENCE_FX } from '@/config/constants';
import { getPartnerById } from '@/config/partnerDirectory';
import type { LogisticsPartnerProfile } from '@/types/domain';
import { calculateTradePricing } from '@/engine/unitEconomics';
import { generateMultiOtcRfq } from '@/services/mockOffchainService';
import {
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import type {
  AcquisitionChannel,
  CorridorCode,
  FundingRail,
  Incoterm,
  TradeMode,
} from '@/types/domain';

type RecipientFlow = 'NETWORK_CLOSED_LOOP' | 'EXTERNAL_DIRECT' | 'EXTERNAL_ESCROW';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface CreateOrderPageProps {
  hostedPartner?: LogisticsPartnerProfile;
  hostedTagId?: string;
  hostedInitialPrincipalUsd?: number;
  hostedInitialMode?: TradeMode;
  hostedInitialCorridor?: CorridorCode;
}

export const CreateOrderPage: React.FC<CreateOrderPageProps> = ({
  hostedPartner,
  hostedTagId,
  hostedInitialPrincipalUsd,
  hostedInitialMode,
  hostedInitialCorridor,
}) => {
  const navigate = useNavigate();
  const { partnerId: routePartnerId } = useParams<{ partnerId?: string }>();
  const [searchParams] = useSearchParams();
  const preferWalletRail = searchParams.get('rail') === 'ZAWIRA_BALANCE';
  const activePartner =
    hostedPartner ?? getPartnerById(routePartnerId ?? searchParams.get('partner'));
  const queryPartnerTagId = hostedTagId ?? searchParams.get('tag') ?? undefined;
  const queryReferredCompany = searchParams.get('importer') ?? undefined;
  const isHostedCheckout = Boolean(hostedPartner);

  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const quickLoginBusiness = useZawiraStore((s) => s.quickLoginBusiness);
  const quoteDraft = useZawiraStore((s) => s.quoteDraft);
  const createOrder = useZawiraStore((s) => s.createOrder);
  const getNowMs = useZawiraStore((s) => s.getNowMs);
  const kybProfile = useZawiraStore((s) => s.kybProfile);
  const isOnchainBusy = useZawiraStore((s) => s.isOnchainBusy);
  const showArchitectureLabels = useZawiraStore((s) => s.showArchitectureLabels);

  const currentBusiness =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  // All other registered Zawira Network businesses (excluding self)
  const networkDirectory = useMemo(
    () => businessAccounts.filter((b) => b.id !== currentBusiness?.id),
    [businessAccounts, currentBusiness?.id]
  );

  const [flow, setFlow] = useState<RecipientFlow>(
    hostedInitialMode === 'MODE_1_DIRECT'
      ? 'EXTERNAL_DIRECT'
      : activePartner
        ? 'EXTERNAL_ESCROW'
        : preferWalletRail
          ? 'NETWORK_CLOSED_LOOP'
          : quoteDraft.mode === 'MODE_1_DIRECT'
            ? 'EXTERNAL_DIRECT'
            : 'EXTERNAL_ESCROW'
  );
  const [networkMode, setNetworkMode] = useState<TradeMode>('MODE_1_DIRECT');
  const [networkQuery, setNetworkQuery] = useState('');
  const [selectedBizId, setSelectedBizId] = useState<string>(networkDirectory[0]?.id ?? '');

  const [corridor, setCorridor] = useState<CorridorCode>(hostedInitialCorridor ?? quoteDraft.corridor);
  const [channel, setChannel] = useState<AcquisitionChannel>(activePartner ? 'EMBEDDED_CONSOLIDATOR' : quoteDraft.channel);
  const [incoterm, setIncoterm] = useState<Incoterm>('FOB_LOADING_PORT');
  const [inspectionHours, setInspectionHours] = useState<number>(48);
  const [rawPrincipal, setRawPrincipal] = useState<string>(
    (hostedInitialPrincipalUsd || quoteDraft.principalUsd || 50_000).toLocaleString('en-US')
  );
  const [fundingRail, setFundingRail] = useState<FundingRail>(
    preferWalletRail ? 'ZAWIRA_BALANCE' : 'RTGS'
  );
  const [invoiceNumber, setInvoiceNumber] = useState('PI-ZWR-2026-9942');
  const [cargoDescription, setCargoDescription] = useState(
    'Commercial Hybrid Solar Inverters & Mounting Rails (40ft Container)'
  );
  const [supplierCompany, setSupplierCompany] = useState(
    corridor === 'KE_CN'
      ? 'Shenzhen SunPeak Power Technology Co., Ltd'
      : 'Al Noor Industrial Trading LLC'
  );
  const [supplierCity, setSupplierCity] = useState(
    corridor === 'KE_CN' ? 'Shenzhen, Guangdong, China' : 'Jebel Ali Free Zone, Dubai, UAE'
  );
  const [supplierBankRef, setSupplierBankRef] = useState(
    corridor === 'KE_CN' ? 'CN-BOC-SZ-8829104' : 'AE-ENBD-DXB-449102'
  );
  const [consolidatorName] = useState(activePartner?.legalName ?? 'Baiyun Consolidation Hub Ltd');
  const [rfqNonce, setRfqNonce] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isClosedLoop = flow === 'NETWORK_CLOSED_LOOP';
  const effectiveMode: TradeMode =
    flow === 'NETWORK_CLOSED_LOOP'
      ? networkMode
      : flow === 'EXTERNAL_DIRECT'
        ? 'MODE_1_DIRECT'
        : 'MODE_2_ESCROW';

  const filteredDirectory = useMemo(() => {
    const q = networkQuery.trim().toLowerCase();
    if (!q) return networkDirectory;
    return networkDirectory.filter(
      (b) =>
        b.legalName.toLowerCase().includes(q) ||
        b.zawiraId.toLowerCase().includes(q) ||
        b.handle.toLowerCase().includes(q) ||
        b.viban.toLowerCase().includes(q) ||
        b.country.toLowerCase().includes(q)
    );
  }, [networkDirectory, networkQuery]);

  const selectedNetworkBiz =
    networkDirectory.find((b) => b.id === selectedBizId) ?? filteredDirectory[0] ?? null;

  const effectiveCorridor: CorridorCode = isClosedLoop
    ? selectedNetworkBiz?.country === 'UAE'
      ? 'KE_AE'
      : 'KE_CN'
    : corridor;

  const principalUsd = parseSafeAmount(rawPrincipal, MAX_DEMO_TX_USD);

  const rfq = useMemo(
    () => generateMultiOtcRfq(effectiveCorridor, getNowMs()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveCorridor, rfqNonce]
  );

  // Client-facing fee & 2026 KRA statutory tax calculation (exact match to store & ledger)
  const summary = useMemo(() => {
    const base = calculateTradePricing({
      principalUsd,
      mode: effectiveMode,
      channel: isClosedLoop ? 'DIRECT' : channel,
      corridor: effectiveCorridor,
    });

    if (!isClosedLoop) {
      return {
        principalUsd: base.principalUsd,
        fxFeeUsd: base.fxFeeUsd,
        escrowFeeUsd: base.escrowFeeUsd,
        blendedFeeUsd: base.blendedFeeUsd,
        blendedFeePct: (base.blendedFeeBps / 100).toFixed(2),
        kraExciseUsd: base.kraExciseUsd,
        kraVatUsd: base.kraVatUsd,
        totalTaxUsd: base.totalTaxUsd,
        totalDebitUsd: round2(base.principalUsd + base.blendedFeeUsd + base.totalTaxUsd),
        totalBuyerKesExclTax: base.totalBuyerKesExclTax,
        totalBuyerKesInclTax: base.totalBuyerKesInclTax,
        supplierPayoutFiat: base.supplierPayoutFiat,
        payoutCurrency: base.payoutCurrency,
        payoutRatePerUsd: base.payoutRatePerUsd,
        savingsVsBankUsd: base.savingsVsBankUsd,
      };
    }

    const escrowFeeUsd = effectiveMode === 'MODE_2_ESCROW' ? round2(principalUsd * 0.005) : 0;
    const blendedFeeUsd = escrowFeeUsd;
    const kraExciseUsd = round2(blendedFeeUsd * 0.1);
    const kraVatUsd = round2((blendedFeeUsd + kraExciseUsd) * 0.16);
    const totalTaxUsd = round2(kraExciseUsd + kraVatUsd);
    const totalDebitUsd = round2(principalUsd + blendedFeeUsd + totalTaxUsd);
    const totalBuyerKesExclTax = round2((principalUsd + blendedFeeUsd) * REFERENCE_FX.KES_PER_USD);
    const totalBuyerKesInclTax = round2(totalDebitUsd * REFERENCE_FX.KES_PER_USD);

    return {
      principalUsd,
      fxFeeUsd: 0,
      escrowFeeUsd,
      blendedFeeUsd,
      blendedFeePct: effectiveMode === 'MODE_2_ESCROW' ? '0.50' : '0.00',
      kraExciseUsd,
      kraVatUsd,
      totalTaxUsd,
      totalDebitUsd,
      totalBuyerKesExclTax,
      totalBuyerKesInclTax,
      supplierPayoutFiat: principalUsd,
      payoutCurrency: base.payoutCurrency,
      payoutRatePerUsd: base.payoutRatePerUsd,
      savingsVsBankUsd: round2(principalUsd * 0.055 - blendedFeeUsd),
    };
  }, [principalUsd, effectiveMode, isClosedLoop, channel, effectiveCorridor]);

  const darajaBlocked =
    fundingRail === 'MPESA_DARAJA' &&
    summary.totalBuyerKesInclTax > COMPLIANCE_LIMITS.DARAJA_MAX_TX_KES;

  const walletInsufficient =
    fundingRail === 'ZAWIRA_BALANCE' &&
    currentBusiness !== null &&
    currentBusiness.walletBalanceUsd < summary.totalDebitUsd;

  const handlePrincipalChange = (val: string) => {
    setRawPrincipal(sanitizeCurrencyInput(val, MAX_DEMO_TX_USD));
  };

  const handleFlowSwitch = (next: RecipientFlow) => {
    setFlow(next);
    setErrorMsg(null);
    if (next === 'NETWORK_CLOSED_LOOP') {
      setFundingRail('ZAWIRA_BALANCE');
    }
  };

  const handleCorridorSwitch = (next: CorridorCode) => {
    setCorridor(next);
    if (next === 'KE_CN') {
      setSupplierCompany('Shenzhen SunPeak Power Technology Co., Ltd');
      setSupplierCity('Shenzhen, Guangdong, China');
      setSupplierBankRef('CN-BOC-SZ-8829104');
    } else {
      setSupplierCompany('Al Noor Industrial Trading LLC');
      setSupplierCity('Jebel Ali Free Zone, Dubai, UAE');
      setSupplierBankRef('AE-ENBD-DXB-449102');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (principalUsd < 100) {
      setErrorMsg('Enter an invoice principal of at least $100.');
      return;
    }
    if (darajaBlocked) {
      setErrorMsg(
        `M-Pesa Daraja 3.0 cap exceeded (KES ${summary.totalBuyerKesInclTax.toLocaleString()} > KES 250,000/tx). Switch to Zawira Wallet or Corporate RTGS.`
      );
      return;
    }
    if (isClosedLoop && !selectedNetworkBiz) {
      setErrorMsg('Select a KYB-verified Zawira Network counterparty.');
      return;
    }

    const res = await createOrder({
      invoiceNumber: invoiceNumber.trim() || `PI-${Date.now().toString().slice(-5)}`,
      cargoDescription:
        cargoDescription.trim() ||
        (isClosedLoop ? 'Closed-Loop B2B Trade Settlement' : 'Commercial B2B Cargo Import'),
      mode: effectiveMode,
      incoterm: effectiveMode === 'MODE_2_ESCROW' ? incoterm : 'FOB_LOADING_PORT',
      channel: isClosedLoop ? 'DIRECT' : channel,
      corridor: effectiveCorridor,
      principalUsd,
      supplierCompany: isClosedLoop ? selectedNetworkBiz!.legalName : supplierCompany.trim(),
      supplierCity: isClosedLoop ? selectedNetworkBiz!.country : supplierCity.trim(),
      supplierBankRef: isClosedLoop ? selectedNetworkBiz!.viban : supplierBankRef.trim(),
      consolidatorName: activePartner ? activePartner.legalName : consolidatorName,
      consolidatorHub: activePartner
        ? activePartner.hubLocation
        : effectiveCorridor === 'KE_CN'
          ? 'Guangzhou / Yiwu Hub'
          : 'Jebel Ali Dubai Hub',
      inspectionWindowHours: inspectionHours,
      fundingRail,
      counterpartyType: isClosedLoop ? 'ZAWIRA_NETWORK' : 'EXTERNAL_TRUST_LINK',
      networkBusinessId: isClosedLoop ? selectedNetworkBiz!.zawiraId : undefined,
      networkHandle: isClosedLoop ? selectedNetworkBiz!.handle : undefined,
      originationChannel: activePartner ? 'PARTNER_REFERRAL' : 'DIRECT',
      originatingPartnerId: activePartner?.partnerId,
      originatingPartnerName: activePartner?.legalName,
      verifyingPartnerId: activePartner?.partnerId,
      verifyingPartnerName: activePartner?.legalName,
      partnerTagId: queryPartnerTagId,
    });

    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    if (activePartner && authSession?.kind !== 'BUSINESS' && businessAccounts[0]) {
      quickLoginBusiness(businessAccounts[0].id);
    }
    navigate(`/app/orders/${res.orderId}`);
  };

  return (
    <div className="space-y-6">
      {/* Co-Branded Partner Checkout Banner (Day-1 Proof of Neutrality) */}
      {activePartner && !isHostedCheckout && (
        <div className="rounded-2xl border border-[#0F5132]/25 bg-[#FFFFFF] p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-3 py-1 text-xs font-semibold text-[#0F5132]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Neutral Payment Infrastructure &middot; Partner-Attributed
                </span>
                <span className="rounded-full bg-[#EFECE6] px-2.5 py-1 text-[11px] font-semibold text-[#18181B] tabular-nums">
                  {activePartner.partnerId}
                </span>
                {queryPartnerTagId && (
                  <span className="rounded-full border border-[#D8D2C6] bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-semibold text-[#18181B] tabular-nums">
                    Importer Tag: {queryPartnerTagId}
                  </span>
                )}
              </div>
              <h2 className="font-heading text-lg font-bold tracking-tight text-[#18181B] sm:text-xl">
                Escrow &amp; FX Powered by Zawira &mdash; Freight &amp; Verification by{' '}
                <span className="text-[#0F5132]">{activePartner.legalName}</span>
              </h2>
              <p className="text-xs text-[#52525B]">
                1st-Name Bank Trust &middot; Protected Trade Escrow &middot; Regulated USD Settlement.
                {queryReferredCompany
                  ? ` Pre-tagged for ${queryReferredCompany}. `
                  : ' '}
                Every Mode 2 escrow (0.25%) and Mode 1 repeat wire (0.05% lifetime tail) submitted here
                is permanently attributed to {activePartner.shortName}.
              </p>
            </div>
            <Link
              to={`/consolidator?partner=${encodeURIComponent(activePartner.partnerId)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3.5 py-2 text-xs font-semibold text-[#18181B] transition hover:bg-[#EFECE6]"
            >
              &larr; Back to Partner Attribution Ledger
            </Link>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
            Dual-Mode B2B Settlement &amp; Trade Escrow
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#18181B]">
            Send Money &amp; Create Trade Order
          </h1>
          <p className="mt-1 text-sm text-[#64615B]">
            Pay verified Zawira Network partners instantly at 0.00%, or settle overseas factories in
            RMB / AED with 15-minute Multi-OTC FX rate protection.
          </p>
        </div>
        <Link
          to="/app/dashboard"
          className="text-xs font-medium text-[#64615B] hover:text-[#18181B]"
        >
          ← Back to Command Center
        </Link>
      </div>

      {/* 3 Recipient Flow Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => handleFlowSwitch('NETWORK_CLOSED_LOOP')}
          className={`text-left rounded-2xl border p-4 transition-all ${
            flow === 'NETWORK_CLOSED_LOOP'
              ? 'bg-white border-[#18181B] shadow-[0_2px_8px_rgba(24,24,27,0.08)]'
              : 'bg-[#FAF9F6] border-[#E7E5DF] hover:border-[#18181B]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#18181B]">
              <Building2 className="h-4 w-4 text-[#0F5132]" />
              Zawira Network Business
            </span>
            <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
              0.00% / 0.50%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#64615B] leading-relaxed">
            Closed-loop B2B transfer to verified network entities. Credits recipient Zawira Wallet
            directly.
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleFlowSwitch('EXTERNAL_DIRECT')}
          className={`text-left rounded-2xl border p-4 transition-all ${
            flow === 'EXTERNAL_DIRECT'
              ? 'bg-white border-[#18181B] shadow-[0_2px_8px_rgba(24,24,27,0.08)]'
              : 'bg-[#FAF9F6] border-[#E7E5DF] hover:border-[#18181B]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#18181B]">
              <Zap className="h-4 w-4 text-[#18181B]" />
              External Direct Repeat
            </span>
            <span className="rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-2 py-0.5 text-[10px] font-semibold text-[#18181B]">
              Mode 1 · 0.90%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#64615B] leading-relaxed">
            Trusted overseas factories (Order #3+). Bypasses escrow hold; 15–120m onshore RMB/AED
            payout.
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleFlowSwitch('EXTERNAL_ESCROW')}
          className={`text-left rounded-2xl border p-4 transition-all ${
            flow === 'EXTERNAL_ESCROW'
              ? 'bg-white border-[#18181B] shadow-[0_2px_8px_rgba(24,24,27,0.08)]'
              : 'bg-[#FAF9F6] border-[#E7E5DF] hover:border-[#18181B]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#18181B]">
              <Lock className="h-4 w-4 text-[#0F5132]" />
              External Protected Escrow
            </span>
            <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
              Mode 2 · 1.25%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#64615B] leading-relaxed">
            New factories / high-value cargo. Locked until SHA-256 consolidator verification +
            Trust Link.
          </p>
        </button>
      </div>

      {kybProfile.kybTier < 2 && (
        <div className="rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] px-5 py-3.5 text-xs text-[#BE123C] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          KYB Tier {kybProfile.kybTier} active — order creation is deterministically blocked until
          KYB Tier 2 passes.
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] px-5 py-3.5 text-xs font-medium text-[#BE123C] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main 2-Column Order Form */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Counterparty, Amount, Terms & Rail */}
        <div className="lg:col-span-7 space-y-5">
          {/* FLOW 1: Zawira Network Counterparty Directory */}
          {isClosedLoop ? (
            <div className="zawira-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#18181B]">
                    Select Zawira Network Counterparty
                  </h2>
                  <p className="text-xs text-[#64615B]">
                    Search registered corporate entities by ZWR ID, @handle, vIBAN, or legal name.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#64615B]">
                  {networkDirectory.length} verified entities
                </span>
              </div>

              <div className="relative">
                <Search className="h-4 w-4 text-[#64615B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={networkQuery}
                  onChange={(e) => setNetworkQuery(e.target.value)}
                  placeholder="Search ZWR-AE-309184, @alfuttaim, @sunpeak, or company name..."
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] pl-10 pr-4 py-2.5 text-xs text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-2 max-h-56 overflow-y-auto pr-1">
                {filteredDirectory.map((biz) => {
                  const selected = selectedNetworkBiz?.id === biz.id;
                  return (
                    <button
                      key={biz.id}
                      type="button"
                      onClick={() => setSelectedBizId(biz.id)}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'bg-[#ECFDF5]/60 border-[#0F5132]'
                          : 'bg-[#FAF9F6] border-[#E7E5DF] hover:border-[#18181B]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-[#18181B] truncate">
                            {biz.legalName}
                          </p>
                          <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132] shrink-0">
                            KYB Tier {biz.kybTier}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-[#64615B]">
                          {biz.zawiraId} · {biz.handle} · {biz.country}
                        </p>
                      </div>
                      {selected && <CheckCircle2 className="h-4 w-4 text-[#0F5132] shrink-0" />}
                    </button>
                  );
                })}
                {filteredDirectory.length === 0 && (
                  <p className="text-xs text-[#64615B] py-4 text-center">
                    No matching Zawira Network business found.
                  </p>
                )}
              </div>

              {/* Verified Network Entity Confirmation Card */}
              {selectedNetworkBiz && (
                <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="h-4 w-4 text-[#0F5132] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#0F5132]">
                        KYB Verified Network Entity · {selectedNetworkBiz.legalName}
                      </p>
                      <p className="font-mono text-[11px] text-[#0F5132]/85 mt-0.5">
                        ID: {selectedNetworkBiz.zawiraId} · vIBAN: {selectedNetworkBiz.viban} ·{' '}
                        {selectedNetworkBiz.bankName}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Closed-Loop Settlement Mode Toggle */}
              <div className="space-y-2 pt-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                  Closed-Loop Settlement Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNetworkMode('MODE_1_DIRECT')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      networkMode === 'MODE_1_DIRECT'
                        ? 'bg-[#18181B] border-[#18181B] text-white'
                        : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#18181B] hover:border-[#18181B]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Instant Settlement</span>
                      <span className="font-mono">0.00% Fee</span>
                    </div>
                    <p
                      className={`mt-1 text-[11px] ${
                        networkMode === 'MODE_1_DIRECT' ? 'text-white/75' : 'text-[#64615B]'
                      }`}
                    >
                      Credits recipient Zawira Wallet immediately after approval.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNetworkMode('MODE_2_ESCROW')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      networkMode === 'MODE_2_ESCROW'
                        ? 'bg-[#18181B] border-[#18181B] text-white'
                        : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#18181B] hover:border-[#18181B]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Protected Escrow</span>
                      <span className="font-mono">0.50% Fee</span>
                    </div>
                    <p
                      className={`mt-1 text-[11px] ${
                        networkMode === 'MODE_2_ESCROW' ? 'text-white/75' : 'text-[#64615B]'
                      }`}
                    >
                      Locks principal until physical delivery verification.
                    </p>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* FLOW 2 & 3: External Overseas Supplier Details & Multi-OTC Corridor */
            <div className="zawira-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#18181B]">
                  Overseas Supplier &amp; Settlement Corridor
                </h2>
                <div className="inline-flex rounded-xl border border-[#E5E1D8] p-1 bg-[#F7F5F0]">
                  <button
                    type="button"
                    onClick={() => handleCorridorSwitch('KE_CN')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      corridor === 'KE_CN'
                        ? 'bg-[#18181B] text-white'
                        : 'text-[#64615B] hover:text-[#18181B]'
                    }`}
                  >
                    China (RMB)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCorridorSwitch('KE_AE')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      corridor === 'KE_AE'
                        ? 'bg-[#18181B] text-white'
                        : 'text-[#64615B] hover:text-[#18181B]'
                    }`}
                  >
                    UAE (AED)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#64615B]">
                    Overseas Supplier Legal Name
                  </label>
                  <input
                    type="text"
                    value={supplierCompany}
                    onChange={(e) => setSupplierCompany(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#64615B]">
                    Factory / Hub City
                  </label>
                  <input
                    type="text"
                    value={supplierCity}
                    onChange={(e) => setSupplierCity(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#64615B]">
                  Beneficiary Onshore Bank Account / IBAN Reference
                </label>
                <input
                  type="text"
                  value={supplierBankRef}
                  onChange={(e) => setSupplierBankRef(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Live 15-Minute Multi-OTC RFQ Desk Comparison */}
              <div className="rounded-xl border border-[#E7E5DF] bg-[#F7F5F0] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
                    <Globe className="h-3.5 w-3.5 text-[#0F5132]" />
                    15-Min Multi-OTC Liquidity Routing ({rfq.quoteId})
                  </span>
                  <button
                    type="button"
                    onClick={() => setRfqNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64615B] hover:text-[#18181B]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh Quotes
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {rfq.desks.map((d) => (
                    <div
                      key={d.deskId}
                      className={`rounded-lg border px-3 py-2 text-[11px] flex items-center justify-between ${
                        d.isWinner
                          ? 'bg-white border-[#0F5132]'
                          : 'bg-[#FAF9F6] border-[#E7E5DF] opacity-75'
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-[#18181B]">{d.deskName}</p>
                        <p className="text-[10px] text-[#64615B]">
                          {d.regulator} · {d.etaMinutes}
                        </p>
                      </div>
                      <div className="text-right font-mono-num">
                        <p className="font-semibold text-[#18181B]">{d.spreadBps} bps</p>
                        {d.isWinner && (
                          <span className="text-[10px] font-semibold text-[#0F5132]">Selected</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Invoice Principal, Cargo & Escrow Terms */}
          <div className="zawira-card p-6 space-y-4">
            <h2 className="text-sm font-bold text-[#18181B]">
              Invoice Details &amp; Funding Source
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#64615B]">
                  Invoice Principal (USD)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono-num font-bold text-[#64615B]">
                    $
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={rawPrincipal}
                    onChange={(e) => handlePrincipalChange(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] pl-8 pr-3 py-2.5 font-mono-num text-base font-bold text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#64615B]">
                  Proforma Invoice Number
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2.5 font-mono text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#64615B]">
                Cargo / Trade Reference Description
              </label>
              <input
                type="text"
                value={cargoDescription}
                onChange={(e) => setCargoDescription(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Mode 2 Escrow Terms (Incoterms + Consolidator) */}
            {effectiveMode === 'MODE_2_ESCROW' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#64615B]">
                    Escrow Release Incoterm
                  </label>
                  <select
                    value={incoterm}
                    onChange={(e) => setIncoterm(e.target.value as Incoterm)}
                    className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                  >
                    <option value="FOB_LOADING_PORT">
                      FOB Loading Port (Instant release on SHA-256 origin receipt)
                    </option>
                    <option value="DAP_BUYER_WAREHOUSE">
                      DAP Buyer Warehouse (48–72h Mombasa inspection window)
                    </option>
                    <option value="CIF_DESTINATION">
                      CIF Destination Port (48–72h inspection window)
                    </option>
                  </select>
                </div>

                {incoterm !== 'FOB_LOADING_PORT' ? (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#64615B]">
                      Buyer Inspection Window
                    </label>
                    <select
                      value={inspectionHours}
                      onChange={(e) => setInspectionHours(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                    >
                      <option value={48}>48 Hours (Standard)</option>
                      <option value={72}>72 Hours (Extended)</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#64615B]">
                      Assigned Origin Verifier
                    </label>
                    <div className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs text-[#18181B]">
                      {consolidatorName}
                    </div>
                  </div>
                )}

                {!isClosedLoop && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#64615B]">
                      Origination Channel
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setChannel('DIRECT')}
                        className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                          channel === 'DIRECT'
                            ? 'bg-[#18181B] text-white border-[#18181B]'
                            : 'bg-[#FAF9F6] text-[#64615B] border-[#E5E1D8]'
                        }`}
                      >
                        Direct Corporate Portal
                      </button>
                      <button
                        type="button"
                        onClick={() => setChannel('EMBEDDED_CONSOLIDATOR')}
                        className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                          channel === 'EMBEDDED_CONSOLIDATOR'
                            ? 'bg-[#18181B] text-white border-[#18181B]'
                            : 'bg-[#FAF9F6] text-[#64615B] border-[#E5E1D8]'
                        }`}
                      >
                        Partner Consolidator Referral
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Funding Rail Picker */}
            <div className="space-y-2 pt-1">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                Funding Rail
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'ZAWIRA_BALANCE', label: 'Zawira Wallet', sub: currentBusiness ? formatUsd(currentBusiness.walletBalanceUsd) : '1:1 USD' },
                    { id: 'RTGS', label: 'Corporate RTGS', sub: 'Unlimited' },
                    { id: 'PESALINK', label: 'PesaLink Corp', sub: 'Instant KES' },
                    { id: 'MPESA_DARAJA', label: 'M-Pesa Daraja', sub: '<= KES 250k' },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setFundingRail(r.id)}
                    className={`rounded-xl border p-2.5 text-left transition-all ${
                      fundingRail === r.id
                        ? 'bg-[#18181B] border-[#18181B] text-white'
                        : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#18181B] hover:border-[#18181B]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{r.label}</p>
                    <p
                      className={`mt-0.5 font-mono text-[10px] ${
                        fundingRail === r.id ? 'text-white/75' : 'text-[#64615B]'
                      }`}
                    >
                      {r.sub}
                    </p>
                  </button>
                ))}
              </div>

              {walletInsufficient && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#92400E]">
                  <span className="inline-flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 shrink-0" />
                    Available wallet ({formatUsd(currentBusiness?.walletBalanceUsd ?? 0)}) is below
                    total debit ({formatUsd(summary.totalDebitUsd)}).
                  </span>
                  <Link
                    to="/app/fund-wallet"
                    className="font-semibold underline shrink-0 text-[#92400E]"
                  >
                    + Add Funds
                  </Link>
                </div>
              )}

              {darajaBlocked && (
                <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C]">
                  <strong>M-Pesa Daraja 3.0 Hard Cap:</strong>{' '}
                  {formatKes(summary.totalBuyerKesInclTax)} exceeds KES 250,000/tx. Switch to
                  Zawira Wallet or Corporate RTGS.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Transparent Client Cost & KRA 2026 Tax Summary (Zero Internal Margins) */}
        <aside className="lg:col-span-5 zawira-card p-6 space-y-5 sticky top-20">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#18181B]">
              Client Fee &amp; KRA 2026 Tax Summary
            </h2>
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#F7F5F0] border border-[#E5E1D8] text-[#64615B]">
              {isClosedLoop ? 'Closed-Loop' : '15m RFQ Lock'}
            </span>
          </div>

          {/* Recipient Payout Highlight */}
          <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-1">
            <p className="text-[11px] font-medium text-[#64615B]">
              {isClosedLoop
                ? `Credited to ${selectedNetworkBiz?.legalName ?? 'Recipient'} Zawira Wallet`
                : `Supplier Receives Onshore (${rfq.winningAsiaUaeDesk})`}
            </p>
            <p className="font-mono-num text-2xl font-extrabold text-[#18181B]">
              {isClosedLoop
                ? `${formatUsd(summary.principalUsd)} USD`
                : formatPayoutFiat(summary.supplierPayoutFiat, summary.payoutCurrency)}
            </p>
            <p className="text-[11px] text-[#64615B]">
              {isClosedLoop
                ? effectiveMode === 'MODE_1_DIRECT'
                  ? 'Instant closed-loop credit upon funding'
                  : 'Released to recipient wallet upon verified delivery'
                : `Ref FX: ${REFERENCE_FX.KES_PER_USD} KES/USD · ${summary.payoutRatePerUsd} ${summary.payoutCurrency}/USD`}
            </p>
          </div>

          {/* Itemized Client Cost & Statutory KRA Taxes */}
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-[#64615B]">Invoice Principal</dt>
              <dd className="font-mono-num font-semibold text-[#18181B]">
                {formatUsd(summary.principalUsd)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#64615B]">
                Zawira Service Fee ({summary.blendedFeePct}%)
              </dt>
              <dd className="font-mono-num font-semibold text-[#18181B]">
                {formatUsd(summary.blendedFeeUsd)}
              </dd>
            </div>
            <div className="flex justify-between text-[#64615B]">
              <dt>KRA 10% Excise Duty (eff. Jul 2025)</dt>
              <dd className="font-mono-num">{formatUsd(summary.kraExciseUsd)}</dd>
            </div>
            <div className="flex justify-between text-[#64615B]">
              <dt>KRA 16% VAT on Fee + Excise (Finance Act 2026)</dt>
              <dd className="font-mono-num">{formatUsd(summary.kraVatUsd)}</dd>
            </div>

            <div className="h-px bg-[#E7E5DF] my-1" />

            <div className="flex justify-between text-sm font-bold text-[#18181B]">
              <dt>Total Corporate Debit (incl. KRA Tax)</dt>
              <dd className="font-mono-num">{formatUsd(summary.totalDebitUsd)}</dd>
            </div>
            <div className="flex justify-between text-[11px] text-[#64615B]">
              <dt>KES Corporate Equivalent (@ {REFERENCE_FX.KES_PER_USD})</dt>
              <dd className="font-mono-num font-medium text-[#18181B]">
                {formatKes(summary.totalBuyerKesInclTax)}
              </dd>
            </div>
          </dl>

          {/* Bank Savings Callout */}
          <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 flex items-center justify-between text-xs text-[#0F5132]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <TrendingDown className="h-4 w-4" />
              Estimated Savings vs Bank Wire
            </span>
            <span className="font-mono-num font-bold">
              {formatUsd(Math.max(0, summary.savingsVsBankUsd))}
            </span>
          </div>

          {/* Maker-Checker Threshold Notice */}
          {principalUsd > COMPLIANCE_LIMITS.MAKER_CHECKER_THRESHOLD_USD && (
            <div className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-[11px] text-[#64615B]">
              <strong className="text-[#18181B]">Maker-Checker RBAC Active (&gt; $5,000):</strong>{' '}
              CFO WebAuthn Passkey + WhatsApp HMAC-SHA256 confirmation required before funding.
            </div>
          )}

          <button
            type="submit"
            disabled={isOnchainBusy || darajaBlocked || principalUsd < 100}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 disabled:cursor-not-allowed px-5 py-3.5 text-sm font-semibold text-white transition-colors"
          >
            {isOnchainBusy ? 'Creating Order...' : 'Create Order & Lock Quote'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </aside>
      </form>
    </div>
  );
};