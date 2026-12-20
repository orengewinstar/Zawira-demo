import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Container,
  Copy,
  FileText,
  Link2,
  Lock,
  MapPin,
  Scale,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { COMPLIANCE_LIMITS, REFERENCE_FX } from '@/config/constants';
import {
  TIER_B_PARTNERS,
  buildPartnerCheckoutDisplayUrl,
  buildPartnerCheckoutPath,
  computePartnerCommissionSplit,
  getPartnerById,
} from '@/config/partnerDirectory';
import { summarizeLedger } from '@/engine/ledger';
import { validateNoRawPdfUpload } from '@/engine/stateMachine';
import { KraIcmsCustomsPackModal } from '@/components/shared/KraIcmsCustomsPackModal';
import {
  StatusBadge,
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import {
  TradeState,
  type PartnerCommissionPayout,
  type PartnerKybStageStatus,
  type TradeOrder,
} from '@/types/domain';

type PortalSection = 'SHIPMENTS' | 'ATTRIBUTION' | 'FAST_TRACK_KYB';

function formatSlaElapsed(elapsedMinutes: number, targetHours: number): string {
  const hrs = Math.floor(elapsedMinutes / 60);
  const mins = elapsedMinutes % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m / ${targetHours}h SLA \u2014 On Track`;
}

function getAttributionStatus(order: TradeOrder): {
  label: 'Locked' | 'Payable T+1' | 'Settled';
  className: string;
} {
  if (
    order.state === TradeState.SETTLED_RELEASED ||
    order.state === TradeState.SETTLED_SPLIT
  ) {
    if (order.id === 'ord-0841') {
      return {
        label: 'Settled',
        className: 'border-[#0F5132]/25 bg-[#0F5132]/10 text-[#0F5132]',
      };
    }
    return {
      label: 'Payable T+1',
      className: 'border-[#0F5132]/30 bg-[#ECFDF5] text-[#0F5132]',
    };
  }
  return {
    label: 'Locked',
    className: 'border-[#D8D2C6] bg-[#EFECE6] text-[#18181B]',
  };
}

const StageChip: React.FC<{ label: string; status: PartnerKybStageStatus }> = ({
  label,
  status,
}) => {
  const style =
    status === 'CLEARED'
      ? 'border-[#0F5132]/25 bg-[#0F5132]/10 text-[#0F5132]'
      : status === 'IN_PROGRESS'
        ? 'border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]'
        : 'border-[#E2DDD4] bg-[#F7F5F0] text-[#71717A]';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${style}`}
    >
      {status === 'CLEARED' && <CheckCircle2 className="h-3 w-3" />}
      {status === 'IN_PROGRESS' && <Clock className="h-3 w-3" />}
      {label}
    </span>
  );
};

export const ConsolidatorPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const logisticsAccounts = useZawiraStore((s) => s.logisticsAccounts);
  const quickLoginLogistics = useZawiraStore((s) => s.quickLoginLogistics);
  const orders = useZawiraStore((s) => s.orders);
  const journals = useZawiraStore((s) => s.journals);
  const kybProfile = useZawiraStore((s) => s.kybProfile);
  const partnerKybReferrals = useZawiraStore((s) => s.partnerKybReferrals);
  const isOnchainBusy = useZawiraStore((s) => s.isOnchainBusy);
  const submitOriginAttestation = useZawiraStore((s) => s.submitOriginAttestation);
  const submitArrivalAttestation = useZawiraStore((s) => s.submitArrivalAttestation);
  const extendCustomsHold = useZawiraStore((s) => s.extendCustomsHold);
  const referPartnerImporterKyb = useZawiraStore((s) => s.referPartnerImporterKyb);
  const simulatePartnerKybInstantClear = useZawiraStore(
    (s) => s.simulatePartnerKybInstantClear
  );

  const isPartnerAuthorized =
    authSession?.kind === 'LOGISTICS' || authSession?.kind === 'ADMIN';

  const activeImporterBiz =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  const currentGatekeeper =
    authSession?.kind === 'LOGISTICS'
      ? logisticsAccounts.find((l) => l.id === authSession.logisticsId) ?? null
      : null;

  const isConsolidator = currentGatekeeper?.roleKind === 'CONSOLIDATOR';
  const isClearingAgent = currentGatekeeper?.roleKind === 'CLEARING_AGENT';

  const queryPartner = getPartnerById(searchParams.get('partner'));
  const gatekeeperPartner = getPartnerById(currentGatekeeper?.gatekeeperId);

  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(
    gatekeeperPartner?.partnerId ?? queryPartner?.partnerId ?? TIER_B_PARTNERS[0].partnerId
  );

  useEffect(() => {
    if (gatekeeperPartner?.partnerId) {
      setSelectedPartnerId(gatekeeperPartner.partnerId);
    } else if (queryPartner?.partnerId) {
      setSelectedPartnerId(queryPartner.partnerId);
    }
  }, [gatekeeperPartner?.partnerId, queryPartner?.partnerId]);

  const activePartner = getPartnerById(selectedPartnerId) ?? TIER_B_PARTNERS[0];

  const [portalSection, setPortalSection] = useState<PortalSection>('SHIPMENTS');
  const [customsPackOrder, setCustomsPackOrder] = useState<TradeOrder | null>(null);
  const [copiedToast, setCopiedToast] = useState<string | null>(null);
  const [ledgerScope, setLedgerScope] = useState<'ACTIVE_PARTNER' | 'ALL_PARTNERS'>(
    'ACTIVE_PARTNER'
  );

  // Shipment verification state (preserved 100%)
  const mode2Orders = orders.filter((o) => o.mode === 'MODE_2_ESCROW');
  const actionable = mode2Orders.filter(
    (o) =>
      o.state === TradeState.FUNDED_IN_TRANSIT ||
      o.state === TradeState.CUSTOMS_HOLD_EXTENDED
  );

  const [selectedId, setSelectedId] = useState(
    actionable[0]?.id ?? mode2Orders[0]?.id ?? ''
  );
  const selected =
    mode2Orders.find((o) => o.id === selectedId) ?? actionable[0] ?? mode2Orders[0];

  const [viewMode, setViewMode] = useState<'CONSOLIDATOR' | 'CLEARING_AGENT'>(
    activePartner.roleType === 'CLEARING_AGENT' ? 'CLEARING_AGENT' : 'CONSOLIDATOR'
  );
  const activeTab: 'CONSOLIDATOR' | 'CLEARING_AGENT' = currentGatekeeper
    ? currentGatekeeper.roleKind
    : viewMode;

  useEffect(() => {
    if (!currentGatekeeper) {
      setViewMode(activePartner.roleType);
    }
  }, [activePartner.roleType, currentGatekeeper]);

  const [checkCartons, setCheckCartons] = useState(true);
  const [checkSku, setCheckSku] = useState(true);
  const [checkSeal, setCheckSeal] = useState(true);
  const [fileName, setFileName] = useState('WR-GZ-Baiyun-geotagged-seal.jpg');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [notes, setNotes] = useState(
    'Cartons matched against proforma packing list; tamper-evident container seal photographed with GPS watermark.'
  );
  const [customsNotice, setCustomsNotice] = useState(
    'KPA Mombasa Customs Verification Hold Notice #KPA-2026-881'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Fast-Track KYB referral form state
  const [kybCompanyName, setKybCompanyName] = useState('');
  const [kybKraPin, setKybKraPin] = useState('');
  const [kybCr12Ref, setKybCr12Ref] = useState('');
  const [kybDirectorContact, setKybDirectorContact] = useState('');
  const [kybFeedback, setKybFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const checklistComplete = checkCartons && checkSku && checkSeal;
  const pdfBlocked = !validateNoRawPdfUpload(fileName, mimeType).ok;

  const ledgerSummary = useMemo(() => summarizeLedger(journals), [journals]);

  // Real-Time Attribution Ledger dataset (supports Full 0.25%, Mode 1 0.05% Tail, and Capped 0.15%/0.10% Cross-Partner Splits)
  const attributionRows = useMemo(() => {
    const rows: { rowKey: string; order: TradeOrder; payout: PartnerCommissionPayout }[] = [];

    for (const order of orders) {
      const payouts: PartnerCommissionPayout[] =
        order.partnerCommissionPayouts && order.partnerCommissionPayouts.length > 0
          ? order.partnerCommissionPayouts
          : computePartnerCommissionSplit({
              principalUsd: order.principalUsd,
              mode: order.mode,
              originatingPartnerId: order.originatingPartnerId,
              verifyingPartnerId: order.verifyingPartnerId,
            }).payouts;

      for (const payout of payouts) {
        if (ledgerScope === 'ACTIVE_PARTNER' && payout.partnerId !== activePartner.partnerId) {
          continue;
        }
        rows.push({
          rowKey: `${order.id}-${payout.partnerId}-${payout.role}`,
          order,
          payout,
        });
      }
    }

    return rows;
  }, [orders, ledgerScope, activePartner.partnerId]);

  const attributionMetrics = useMemo(() => {
    const uniqueImporters = new Set<string>();
    const seenOrderIds = new Set<string>();
    let activeMode2Count = 0;
    let activeMode2LockedUsd = 0;
    let mode1RepeatVolumeUsd = 0;
    let totalCommissionUsd = 0;

    attributionRows.forEach(({ order, payout }) => {
      uniqueImporters.add(order.partnerTagId ?? order.buyerCompany);
      totalCommissionUsd += payout.usd;

      if (!seenOrderIds.has(order.id)) {
        seenOrderIds.add(order.id);
        if (
          order.mode === 'MODE_2_ESCROW' &&
          (order.state === TradeState.FUNDED_IN_TRANSIT ||
            order.state === TradeState.CUSTOMS_HOLD_EXTENDED ||
            order.state === TradeState.INSPECTION_WINDOW ||
            order.state === TradeState.CREATED)
        ) {
          activeMode2Count += 1;
          activeMode2LockedUsd += order.principalUsd;
        }
        if (order.mode === 'MODE_1_DIRECT') {
          mode1RepeatVolumeUsd += order.principalUsd;
        }
      }
    });

    partnerKybReferrals
      .filter(
        (r) =>
          (ledgerScope === 'ALL_PARTNERS' || r.partnerId === activePartner.partnerId) &&
          r.status === 'KYB_TIER_2_CLEARED'
      )
      .forEach((r) => uniqueImporters.add(r.importerTagId));

    return {
      taggedImportersCount: uniqueImporters.size,
      activeMode2Count,
      activeMode2LockedUsd,
      mode1RepeatVolumeUsd,
      totalCommissionUsd: Math.round(totalCommissionUsd * 100) / 100,
      totalCommissionKes:
        Math.round(totalCommissionUsd * REFERENCE_FX.KES_PER_USD * 100) / 100,
    };
  }, [attributionRows, partnerKybReferrals, ledgerScope, activePartner.partnerId]);

  const partnerKybQueue = useMemo(() => {
    return partnerKybReferrals.filter((r) =>
      ledgerScope === 'ALL_PARTNERS' ? true : r.partnerId === activePartner.partnerId
    );
  }, [partnerKybReferrals, ledgerScope, activePartner.partnerId]);

  const checkoutPath = buildPartnerCheckoutPath(activePartner.partnerId);
  const checkoutDisplayUrl = buildPartnerCheckoutDisplayUrl(activePartner.partnerId);

  const handleCopyText = async (text: string, toastLabel: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Fallback silent in demo environment
    }
    setCopiedToast(toastLabel);
    window.setTimeout(() => {
      setCopiedToast((prev) => (prev === toastLabel ? null : prev));
    }, 2600);
  };

  const handlePartnerSelect = (partnerId: string) => {
    setSelectedPartnerId(partnerId);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('partner', partnerId);
    setSearchParams(nextParams, { replace: true });

    // If signed in as a Tier B partner, switch demo logistics session seamlessly
    if (authSession?.kind === 'LOGISTICS') {
      const matchingAccount = logisticsAccounts.find(
        (l) => l.gatekeeperId.toUpperCase() === partnerId.toUpperCase()
      );
      if (matchingAccount && matchingAccount.id !== authSession.logisticsId) {
        quickLoginLogistics(matchingAccount.id);
      }
    }
  };

  const handleFilePick = (name: string, type: string, sizeBytes?: number) => {
    setSuccessMsg(null);
    const guard = validateNoRawPdfUpload(name, type, sizeBytes);
    setFileName(name);
    setMimeType(type);
    setErrorMsg(guard.ok ? null : guard.message!);
  };

  const handleOriginSubmit = async () => {
    if (!selected) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await submitOriginAttestation(selected.id, {
      fileName,
      mimeType,
      locationLabel: currentGatekeeper?.hub ?? selected.consolidatorHub,
      geoCoordinates: '23.1579\u00b0 N, 113.2732\u00b0 E',
      notes,
      checklistConfirmed: checklistComplete,
    });
    if (!res.ok) setErrorMsg(res.message);
    else setSuccessMsg(res.message);
  };

  const handleArrivalSubmit = async () => {
    if (!selected) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await submitArrivalAttestation(selected.id, {
      fileName,
      mimeType,
      locationLabel: 'Port of Mombasa \u2014 Berth 19 ICD Gate',
      geoCoordinates: '4.0435\u00b0 S, 39.6682\u00b0 E',
      notes,
    });
    if (!res.ok) setErrorMsg(res.message);
    else setSuccessMsg(res.message);
  };

  const handleCustomsExtend = async () => {
    if (!selected) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await extendCustomsHold(selected.id, customsNotice);
    if (!res.ok) setErrorMsg(res.message);
    else setSuccessMsg(res.message);
  };

  const handleKybSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = referPartnerImporterKyb({
      partnerId: activePartner.partnerId,
      companyName: kybCompanyName,
      kraPin: kybKraPin,
      cr12Ref: kybCr12Ref,
      directorContact: kybDirectorContact,
    });
    setKybFeedback(res);
    if (res.ok) {
      setKybCompanyName('');
      setKybKraPin('');
      setKybCr12Ref('');
      setKybDirectorContact('');
    }
  };

  // =========================================================================
  // STRICT MULTI-TENANT CONFIDENTIALITY GATE (Importers never see Partner data)
  // =========================================================================
  if (!isPartnerAuthorized) {
    return (
      <div className="mx-auto max-w-3xl py-6 space-y-6">
        <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-7 shadow-sm space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F5132]/10 text-[#0F5132]">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-3 py-0.5 text-[11px] font-semibold text-[#0F5132]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Strict Multi-Tenant Isolation &middot; Kenya Data Protection Act Compliant
              </span>
              <h1 className="font-heading text-xl font-bold tracking-tight text-[#18181B]">
                Surface 2 &mdash; Restricted to Registered Tier B Logistics Partners
              </h1>
              <p className="text-xs leading-relaxed text-[#52525B]">
                {activeImporterBiz ? (
                  <>
                    You are currently signed in as a Corporate Importer account (
                    <strong className="text-[#18181B]">{activeImporterBiz.legalName}</strong>). For
                    commercial confidentiality, Tier B partner commission ledgers (0.25% Mode 2 /
                    0.05% Mode 1 tail), co-branded checkout controls, and other importers&apos;
                    Fast-Track KYB queues are strictly isolated from buyer accounts.
                  </>
                ) : (
                  <>
                    Sign in as a registered Tier B Cargo Consolidator or Mombasa Clearing Agent to
                    access physical cargo verification, real-time attribution &amp; commission
                    ledgers, KRA iCMS customs packs, and Fast-Track KYB onboarding.
                  </>
                )}
              </p>
            </div>
          </div>

          {/* 1-Click Demo Presenter Switch into Registered Tier B Logistics Accounts */}
          <div className="space-y-3 border-t border-[#EFECE6] pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
              Switch to a Registered Tier B Partner Session (Demo 1-Click Access)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {logisticsAccounts.slice(0, 2).map((acct) => (
                <div
                  key={acct.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-[#FFFFFF] border border-[#E2DDD4] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F5132]">
                        {acct.gatekeeperId}
                      </span>
                      <span className="text-[10px] font-semibold text-[#64615B]">
                        {acct.roleKind === 'CONSOLIDATOR'
                          ? 'Origin Consolidator'
                          : 'Mombasa Clearing Agent'}
                      </span>
                    </div>
                    <p className="mt-2 font-heading text-sm font-bold text-[#18181B]">
                      {acct.companyName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#52525B]">{acct.hub}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      quickLoginLogistics(acct.id);
                      setSelectedPartnerId(acct.gatekeeperId);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F5132] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0B3D25]"
                  >
                    <Container className="h-3.5 w-3.5" />
                    Sign In to Partner Portal
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE6] pt-4">
            {activeImporterBiz ? (
              <Link
                to="/app/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D2C6] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#18181B] transition hover:bg-[#EFECE6]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Return to Importer Command Center
              </Link>
            ) : (
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D2C6] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#18181B] transition hover:bg-[#EFECE6]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Website
              </Link>
            )}
            <div className="flex items-center gap-2">
              <Link
                to="/login?redirect=/consolidator"
                className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3.5 py-2 text-xs font-semibold text-[#18181B] hover:bg-[#EFECE6]"
              >
                Partner Sign-In Page
              </Link>
              <Link
                to="/signup?type=logistics"
                className="rounded-xl bg-[#18181B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
              >
                Register New Logistics Partner
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Clipboard Toast */}
      {copiedToast && (
        <div className="fixed bottom-20 right-6 z-40 inline-flex items-center gap-2 rounded-xl border border-[#0F5132]/30 bg-[#0F5132] px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          <Check className="h-4 w-4" />
          <span>{copiedToast}</span>
        </div>
      )}

      {/* Top Header + Feature 1: Co-Branded Partner Checkout Link Bar */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-stretch">
        <div className="xl:col-span-6 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                Surface 2 &middot; Tier B Partner Trust &amp; Verification Portal
              </p>
              <span className="rounded-full border border-[#0F5132]/20 bg-[#0F5132]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                Client Float Yield: $0.00 (Phase 1 Ring-Fenced)
              </span>
            </div>
            <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-[#18181B]">
              Consolidator &amp; Clearing-Agent Portal
            </h1>
            <p className="mt-1 text-xs text-[#64615B]">
              Neutral settlement infrastructure &middot; Permanent partner attribution across Mode 2
              escrows (0.25%) &amp; Mode 1 repeat wires (0.05%) &middot; 100% Raw PDF Ban enforced.
            </p>
          </div>

          {/* Active Partner Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
              Active Tier B Partner:
            </span>
            <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[#E5E1D8] bg-[#EFECE6] p-1">
              {TIER_B_PARTNERS.map((partner) => {
                const isActive = partner.partnerId === activePartner.partnerId;
                return (
                  <button
                    key={partner.partnerId}
                    type="button"
                    onClick={() => handlePartnerSelect(partner.partnerId)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                        : 'text-[#64615B] hover:text-[#18181B]'
                    }`}
                  >
                    {partner.shortName}{' '}
                    <span className="font-mono text-[10px] text-[#0F5132]">
                      &middot; {partner.partnerId}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Feature 1: Co-Branded Checkout Link Card */}
        <div className="xl:col-span-6 rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F5132]/10 text-[#0F5132]">
                <Link2 className="h-4 w-4" />
              </div>
              <div>
                <p className="font-heading text-xs font-bold text-[#18181B]">
                  Co-Branded Checkout Link
                </p>
                <p className="text-[11px] text-[#64615B]">
                  {activePartner.legalName} &middot;{' '}
                  <span className="font-mono text-[#0F5132]">{activePartner.partnerId}</span>
                </p>
              </div>
            </div>
            <span className="rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#0F5132]">
              Partner Owns Client
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2">
            <code className="flex-1 truncate font-mono text-[11px] font-medium text-[#18181B]">
              {checkoutPath}
            </code>
            <button
              type="button"
              onClick={() =>
                handleCopyText(
                  checkoutDisplayUrl,
                  `Copied co-branded link for ${activePartner.partnerId}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C6] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-semibold text-[#18181B] transition hover:bg-[#EFECE6]"
            >
              <Copy className="h-3.5 w-3.5 text-[#0F5132]" />
              Copy Link
            </button>
            <Link
              to={checkoutPath}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F5132] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#0B3D25]"
            >
              Preview Importer View
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Primary Workspace Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E1D8] pb-3">
        <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-[#E5E1D8] bg-[#EFECE6] p-1">
          <button
            type="button"
            onClick={() => setPortalSection('SHIPMENTS')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
              portalSection === 'SHIPMENTS'
                ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                : 'text-[#64615B] hover:text-[#18181B]'
            }`}
          >
            <Container className="h-3.5 w-3.5 text-[#0F5132]" />
            Shipment Verification ({mode2Orders.length})
          </button>
          <button
            type="button"
            onClick={() => setPortalSection('ATTRIBUTION')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
              portalSection === 'ATTRIBUTION'
                ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                : 'text-[#64615B] hover:text-[#18181B]'
            }`}
          >
            <Scale className="h-3.5 w-3.5 text-[#0F5132]" />
            Attribution &amp; Commission Ledger ({attributionRows.length})
          </button>
          <button
            type="button"
            onClick={() => setPortalSection('FAST_TRACK_KYB')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
              portalSection === 'FAST_TRACK_KYB'
                ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                : 'text-[#64615B] hover:text-[#18181B]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5 text-[#0F5132]" />
            Fast-Track Importer KYB (&lt;24h SLA)
          </button>
        </div>

        {/* Trial Balance Integrity Pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-[#0F5132]/20 bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-semibold text-[#18181B]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[#0F5132]" />
          <span>Ledger Variance:</span>
          <span className="font-mono-num text-[#0F5132]">
            {formatUsd(ledgerSummary.varianceUsd)}
          </span>
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: SHIPMENT VERIFICATION (ALL EXISTING FEATURES PRESERVED)    */}
      {/* ================================================================= */}
      {portalSection === 'SHIPMENTS' && (
        <div className="space-y-5">
          {/* Tier B Gatekeeper Verification Status Banner */}
          {currentGatekeeper && (
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-center text-[#0F5132] shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#18181B]">
                      {currentGatekeeper.companyName}
                    </span>
                    <span className="font-mono rounded-full bg-white border border-[#A7F3D0] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                      {currentGatekeeper.gatekeeperId}
                    </span>
                    <span className="rounded-full bg-[#0F5132] text-white px-2 py-0.5 text-[10px] font-semibold">
                      {isConsolidator
                        ? 'Authorized Origin Consolidator'
                        : 'Authorized Mombasa Clearing Agent'}
                    </span>
                  </div>
                  <p className="text-[#0F5132] mt-1">
                    Hub: <strong>{currentGatekeeper.hub}</strong> &middot; License:{' '}
                    <span className="font-mono">{currentGatekeeper.licenseNumber}</span> &middot;
                    Payout Bank: <span>{currentGatekeeper.payoutBankDetails}</span>
                  </p>
                </div>
              </div>

              <Link
                to="/login?redirect=/consolidator"
                className="text-xs font-semibold text-[#0F5132] underline underline-offset-4 hover:text-[#18181B]"
              >
                Switch Account &rarr;
              </Link>
            </div>
          )}

          {/* Split View: Shipment Queue + Verification Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Assigned Mode 2 Shipments with One-Click KRA iCMS / IDF Pack */}
            <div className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                  Assigned Mode 2 Shipments ({mode2Orders.length})
                </p>
                <button
                  type="button"
                  onClick={() => setPortalSection('ATTRIBUTION')}
                  className="text-[11px] font-semibold text-[#0F5132] hover:underline"
                >
                  View Rev-Share Ledger &rarr;
                </button>
              </div>

              {mode2Orders.map((o) => {
                const isSelected = selected?.id === o.id;
                return (
                  <div
                    key={o.id}
                    onClick={() => {
                      setSelectedId(o.id);
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setSelectedId(o.id);
                      }
                    }}
                    className={`w-full cursor-pointer text-left rounded-2xl p-4 border transition-all space-y-2.5 ${
                      isSelected
                        ? 'bg-[#FFFFFF] border-[#18181B] shadow-[0_2px_6px_rgba(24,24,27,0.06)]'
                        : 'bg-[#FFFFFF]/80 border-[#E7E5DF] hover:border-[#BDB7AB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-bold text-[#18181B]">
                        {o.orderRef}
                      </span>
                      <StatusBadge state={o.state} />
                    </div>
                    <p className="text-xs font-medium text-[#18181B] truncate">
                      {o.supplierCompany}
                    </p>
                    <div className="flex items-center justify-between text-[11px] font-mono-num text-[#64615B]">
                      <span>{o.incoterm.replace(/_/g, ' ')}</span>
                      <span className="font-semibold text-[#18181B]">
                        {formatUsd(o.principalUsd)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-[#EFECE6] pt-2">
                      <span className="text-[10px] font-medium text-[#64615B] truncate">
                        {o.originatingPartnerId
                          ? `Tagged: ${o.originatingPartnerId}`
                          : 'Direct Order'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCustomsPackOrder(o);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#0F5132]/25 bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-semibold text-[#0F5132] transition hover:bg-[#0F5132] hover:text-white"
                      >
                        <FileText className="h-3 w-3" />
                        KRA iCMS / IDF Pack
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right: Physical Verification & Attestation Panel */}
            <div className="lg:col-span-8 space-y-5">
              {selected && (
                <div className="zawira-card p-6 lg:p-7 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-[#E7E5DF]">
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="font-mono-num text-lg font-bold text-[#18181B]">
                          {selected.orderRef}
                        </h2>
                        <StatusBadge state={selected.state} showId />
                      </div>
                      <p className="text-xs text-[#18181B] font-medium mt-1">
                        {selected.cargoDescription}
                      </p>
                      <p className="text-xs text-[#64615B] mt-0.5">
                        {selected.supplierCompany} &middot; Payout{' '}
                        <span className="font-mono-num text-[#18181B] font-semibold">
                          {formatPayoutFiat(selected.supplierPayoutFiat, selected.payoutCurrency)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-2.5 py-1 font-mono text-[11px] text-[#18181B]">
                        <MapPin className="h-3 w-3 text-[#0F5132]" />
                        {activeTab === 'CONSOLIDATOR'
                          ? 'Guangzhou / Yiwu Origin'
                          : 'Mombasa Port / ICD'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomsPackOrder(selected)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F5132] bg-[#0F5132] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0B3D25]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        KRA iCMS / IDF Pack
                      </button>
                    </div>
                  </div>

                  {/* Feedback Banners */}
                  {errorMsg && (
                    <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-xs text-[#BE123C] flex items-start gap-2.5 font-medium">
                      <Ban className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {successMsg && (
                    <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-xs text-[#0F5132] flex items-start gap-2.5 font-medium">
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  {/* Packing-List Physical Inspection Checklist */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                      1. Physical Packing-List Checklist
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      {[
                        { label: 'Carton Count Matched', checked: checkCartons, set: setCheckCartons },
                        { label: 'SKU & Spec Verified', checked: checkSku, set: setCheckSku },
                        { label: 'Container Seal Intact', checked: checkSeal, set: setCheckSeal },
                      ].map((item) => (
                        <label
                          key={item.label}
                          className="flex items-center gap-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2.5 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={(e) => item.set(e.target.checked)}
                            className="h-4 w-4 accent-[#18181B]"
                          />
                          <span className="font-medium text-[#18181B]">{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Geotagged Photo / Video Uploader with 100% Raw PDF Ban */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                        2. Geotagged SHA-256 Proof Upload (100% Raw PDF Ban)
                      </p>
                      <span className="text-[11px] font-mono text-[#0F5132]">
                        Allowed: .jpg &middot; .png &middot; .mp4 &middot; .json
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleFilePick('WR-GZ-Baiyun-geotagged-seal.jpg', 'image/jpeg')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E1D8] bg-white hover:border-[#18181B] text-xs font-medium text-[#18181B]"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#0F5132]" />
                        Attach Geotagged Photo (.jpg)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleFilePick('Container-Unstuffing-Walkthrough.mp4', 'video/mp4')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E1D8] bg-white hover:border-[#18181B] text-xs font-medium text-[#18181B]"
                      >
                        <Container className="h-3.5 w-3.5 text-[#18181B]" />
                        Attach Cargo Video (.mp4)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleFilePick('Forged-Scan-Warehouse-Receipt.pdf', 'application/pdf')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] text-xs font-semibold text-[#BE123C]"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Test Raw .pdf Upload (Blocked)
                      </button>
                    </div>

                    <div className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <span className="font-mono text-[#18181B] truncate">{fileName}</span>
                      <span className="font-mono text-[11px] text-[#64615B] shrink-0">
                        {mimeType}
                      </span>
                    </div>

                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {/* Action Controls by Gatekeeper Hub */}
                  {activeTab === 'CONSOLIDATOR' ? (
                    <div className="pt-2 border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[#64615B]">
                        {selected.incoterm === 'FOB_LOADING_PORT'
                          ? 'FOB Origin: Triggers pre-release compliance check & instant settlement.'
                          : 'DAP/CIF Origin: Anchors origin Warehouse Receipt; Mombasa agent handles arrival.'}
                      </p>
                      <button
                        type="button"
                        disabled={
                          isOnchainBusy || !isConsolidator || pdfBlocked || !checklistComplete
                        }
                        onClick={handleOriginSubmit}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Anchor SHA-256 Origin Warehouse Receipt
                      </button>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-[#EFECE6] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-[#64615B]">
                          Mombasa Arrival Proof routes DAP/CIF cargo into the{' '}
                          <strong>{selected.inspectionWindowHours}h INSPECTION_WINDOW</strong>.
                        </p>
                        <button
                          type="button"
                          disabled={isOnchainBusy || !isClearingAgent || pdfBlocked}
                          onClick={handleArrivalSubmit}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Submit Port Arrival Proof (Start Inspection)
                        </button>
                      </div>

                      {/* +30d Customs Hold Extension */}
                      <div className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] p-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B]">
                            <Clock className="h-3.5 w-3.5 text-[#B45309]" />
                            Mombasa Customs Hold Extension (+30 Days)
                          </span>
                          <span className="font-mono text-[11px] text-[#64615B]">
                            Used: {selected.customsExtensionsUsed} /{' '}
                            {COMPLIANCE_LIMITS.MAX_CUSTOMS_EXTENSIONS}
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={customsNotice}
                            onChange={(e) => setCustomsNotice(e.target.value)}
                            className="flex-1 rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs text-[#18181B]"
                          />
                          <button
                            type="button"
                            disabled={isOnchainBusy || !isClearingAgent}
                            onClick={handleCustomsExtend}
                            className="px-4 py-2 rounded-xl border border-[#18181B] bg-white hover:bg-[#18181B] hover:text-white disabled:opacity-45 disabled:cursor-not-allowed text-[#18181B] text-xs font-semibold shrink-0 transition-colors"
                          >
                            Extend Lock +30d
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Anchored Attestations Log */}
                  {selected.attestations.length > 0 && (
                    <div className="border-t border-[#EFECE6] pt-4 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                        Anchored SHA-256 Attestations ({selected.attestations.length})
                      </p>
                      {selected.attestations.map((a) => (
                        <div
                          key={a.id}
                          className="rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#18181B]">
                              {a.submittedByName}
                            </span>
                            <span className="font-mono text-[10px] text-[#0F5132]">{a.type}</span>
                          </div>
                          <p className="font-mono text-[10px] text-[#64615B] break-all">
                            SHA-256: {a.sha256Hash}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: REAL-TIME ATTRIBUTION & COMMISSION LEDGER (FEATURE 2)      */}
      {/* ================================================================= */}
      {portalSection === 'ATTRIBUTION' && (
        <div className="space-y-5">
          {/* 4 Calm Institutional KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64615B]">Tagged Importers</p>
                <Users className="h-4 w-4 text-[#0F5132]" />
              </div>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#18181B] tabular-nums">
                {attributionMetrics.taggedImportersCount}
              </p>
              <p className="mt-1 text-[11px] text-[#64615B]">
                Permanently attributed corporates
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64615B]">Active Mode 2 Escrows</p>
                <ShieldCheck className="h-4 w-4 text-[#0F5132]" />
              </div>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#18181B] tabular-nums">
                {attributionMetrics.activeMode2Count}{' '}
                <span className="text-sm font-semibold text-[#0F5132]">
                  ({formatUsd(attributionMetrics.activeMode2LockedUsd)})
                </span>
              </p>
              <p className="mt-1 text-[11px] text-[#64615B]">
                Protected Trade Escrow &middot; 0.25% rev-share
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64615B]">Repeat Mode 1 Volume</p>
                <Building2 className="h-4 w-4 text-[#0F5132]" />
              </div>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#18181B] tabular-nums">
                {formatUsd(attributionMetrics.mode1RepeatVolumeUsd)}
              </p>
              <p className="mt-1 text-[11px] text-[#64615B]">
                Lifetime attributed direct wires &middot; 0.05% tail
              </p>
            </div>

            <div className="rounded-2xl border border-[#0F5132]/25 bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#0F5132]">Total Accrued Commission</p>
                <span className="rounded-md bg-[#0F5132]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                  T+1 PesaLink/RTGS
                </span>
              </div>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#0F5132] tabular-nums">
                {formatUsd(attributionMetrics.totalCommissionUsd)}
              </p>
              <p className="mt-1 font-mono-num text-[11px] font-medium text-[#52525B] tabular-nums">
                {formatKes(attributionMetrics.totalCommissionKes)} eq. @{' '}
                {REFERENCE_FX.KES_PER_USD.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Live Attribution Table */}
          <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE6] bg-[#F7F5F0]/70 px-5 py-4">
              <div>
                <h2 className="font-heading text-sm font-bold text-[#18181B]">
                  Real-Time Partner Attribution Ledger
                </h2>
                <p className="text-xs text-[#64615B]">
                  Every order originating from {activePartner.shortName}&apos;s co-branded checkout
                  or tagged importers posts live with $0.00 ledger variance.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#E5E1D8] bg-[#EFECE6] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setLedgerScope('ACTIVE_PARTNER')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    ledgerScope === 'ACTIVE_PARTNER'
                      ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                      : 'text-[#64615B]'
                  }`}
                >
                  {activePartner.partnerId}
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerScope('ALL_PARTNERS')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    ledgerScope === 'ALL_PARTNERS'
                      ? 'bg-[#FFFFFF] text-[#18181B] shadow-sm'
                      : 'text-[#64615B]'
                  }`}
                >
                  All Tier B Partners
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFECE6] bg-[#F7F5F0]/50 text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                  <tr>
                    <th className="px-5 py-3">Importer &amp; Tag ID</th>
                    <th className="px-4 py-3">Order Ref</th>
                    <th className="px-4 py-3">Flow Type</th>
                    <th className="px-4 py-3 text-right">Principal</th>
                    <th className="px-4 py-3 text-right">Accrued Commission</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {attributionRows.map(({ rowKey, order, payout }) => {
                    const st = getAttributionStatus(order);
                    const isSplitPot =
                      payout.role === 'ACTIVE_VERIFIER' ||
                      payout.role === 'ORIGINATION_CREDIT';
                    const isMode2 = order.mode === 'MODE_2_ESCROW';

                    return (
                      <tr key={rowKey} className="hover:bg-[#F7F5F0]/60 transition-colors">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#18181B]">{order.buyerCompany}</p>
                          <p className="mt-0.5 font-mono text-[10px] text-[#0F5132]">
                            {order.partnerTagId ?? `TAG-${payout.partnerId.slice(-4)}`} &middot;{' '}
                            {payout.partnerId}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-mono-num font-bold text-[#18181B]">
                            {order.orderRef}
                          </span>
                          <p className="text-[10px] text-[#64615B] truncate max-w-[180px]">
                            {order.supplierCompany}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              isSplitPot
                                ? 'border-[#0F5132]/30 bg-[#ECFDF5] text-[#0F5132]'
                                : isMode2
                                  ? 'border-[#0F5132]/25 bg-[#0F5132]/10 text-[#0F5132]'
                                  : 'border-[#D8D2C6] bg-[#EFECE6] text-[#18181B]'
                            }`}
                          >
                            {payout.label}
                          </span>
                          {isSplitPot && (
                            <p className="mt-0.5 text-[10px] text-[#64615B]">
                              Capped 0.25% Gatekeeper Pot (never double-paid)
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono-num font-semibold text-[#18181B] tabular-nums">
                          {formatUsd(order.principalUsd)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <p className="font-mono-num font-bold text-[#0F5132] tabular-nums">
                            {formatUsd(payout.usd)}
                          </p>
                          <p className="font-mono-num text-[10px] text-[#64615B] tabular-nums">
                            {formatKes(payout.usd * REFERENCE_FX.KES_PER_USD)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.className}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setCustomsPackOrder(order)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D8D2C6] bg-[#F7F5F0] px-2.5 py-1.5 text-[11px] font-semibold text-[#18181B] transition hover:border-[#0F5132] hover:bg-[#0F5132] hover:text-white"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            KRA iCMS / IDF Pack
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {attributionRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#64615B]">
                        No orders attributed to {activePartner.legalName} yet. Preview the
                        co-branded checkout link above to create a live attributed trade.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Restrained 1-line Neutrality Covenant Bar */}
            <div className="border-t border-[#E5E1D8] bg-[#F7F5F0] px-5 py-3 text-[11px] text-[#3F3F46] flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">
                <span className="font-bold text-[#0F5132]">Neutral Software Guarantee:</span> Zawira
                holds zero clearing licenses and operates zero warehouses. Importers remain 100%
                free to ship with any agent (Cap. 24 compliant), while tagged referrals earn 0.25%
                on Mode 2 escrows, 0.05% lifetime tail on Mode 1 repeat wires, and a capped 0.15%
                Verifier / 0.10% Originator split on cross-partner Mode 2 shipments.
              </p>
              <span className="font-mono text-[10px] font-semibold text-[#0F5132]">
                Trial Balance Variance: {formatUsd(ledgerSummary.varianceUsd)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: FAST-TRACK PARTNER KYB SLA (<24H ONBOARDING TRACKER)       */}
      {/* ================================================================= */}
      {portalSection === 'FAST_TRACK_KYB' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Compact Priority Referral Form */}
          <form
            onSubmit={handleKybSubmit}
            className="xl:col-span-4 rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5 space-y-4"
          >
            <div>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                &lt;24h Partner Priority SLA
              </span>
              <h2 className="mt-2 font-heading text-base font-bold text-[#18181B]">
                Refer New Importer (Priority Queue)
              </h2>
              <p className="mt-1 text-xs text-[#64615B]">
                Submit corporate details in 20 seconds so cargo never stalls at origin waiting on
                compliance. Tagged permanently to{' '}
                <span className="font-semibold text-[#18181B]">{activePartner.partnerId}</span>.
              </p>
            </div>

            {kybFeedback && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  kybFeedback.ok
                    ? 'border-[#0F5132]/25 bg-[#ECFDF5] text-[#0F5132]'
                    : 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                }`}
              >
                {kybFeedback.message}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#18181B]">Company Legal Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rift Valley Cold-Chain Supplies Ltd"
                  value={kybCompanyName}
                  onChange={(e) => setKybCompanyName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3 py-2 text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18181B]">KRA PIN</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. P052148903L"
                  value={kybKraPin}
                  onChange={(e) => setKybKraPin(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3 py-2 font-mono text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18181B]">Form CR12 Reference</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CR12-PVT-2024-66210"
                  value={kybCr12Ref}
                  onChange={(e) => setKybCr12Ref(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3 py-2 font-mono text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18181B]">Director Contact</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Peter Kamau \u00b7 +254 712 340 890"
                  value={kybDirectorContact}
                  onChange={(e) => setKybDirectorContact(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3 py-2 text-xs text-[#18181B] focus:border-[#0F5132] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5132] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0B3D25]"
            >
              <UserPlus className="h-4 w-4" />
              Submit to Fast-Track KYB Queue (&lt;24h SLA)
            </button>
          </form>

          {/* Live Partner KYB SLA Queue Table */}
          <div className="xl:col-span-8 rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] bg-[#F7F5F0]/70 px-5 py-4">
              <div>
                <h2 className="font-heading text-sm font-bold text-[#18181B]">
                  Partner KYB SLA Queue (&lt;24h Onboarding Guarantee)
                </h2>
                <p className="text-xs text-[#64615B]">
                  Live CR12, KRA PIN, SmileID / Prembly UBO Liveness, and TRM AML clearance status
                  for {activePartner.legalName}.
                </p>
              </div>
              <span className="rounded-full bg-[#EFECE6] px-2.5 py-1 text-[11px] font-semibold text-[#18181B] tabular-nums">
                {partnerKybQueue.length} Referrals
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFECE6] bg-[#F7F5F0]/50 text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                  <tr>
                    <th className="px-5 py-3">Importer Name</th>
                    <th className="px-3 py-3">Partner Tag</th>
                    <th className="px-3 py-3">Verification Pipeline</th>
                    <th className="px-3 py-3">SLA Timer</th>
                    <th className="px-5 py-3 text-right">Status &amp; Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {partnerKybQueue.map((ref) => {
                    const isCleared = ref.status === 'KYB_TIER_2_CLEARED';
                    const personalCheckoutPath = `${buildPartnerCheckoutPath(ref.partnerId)}?tag=${encodeURIComponent(ref.importerTagId)}&importer=${encodeURIComponent(ref.companyName)}`;
                    const personalCheckoutUrl = `${buildPartnerCheckoutDisplayUrl(ref.partnerId)}?tag=${encodeURIComponent(ref.importerTagId)}&importer=${encodeURIComponent(ref.companyName)}`;

                    return (
                      <tr key={ref.id} className="hover:bg-[#F7F5F0]/60 transition-colors">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-[#18181B]">{ref.companyName}</p>
                          <p className="mt-0.5 font-mono text-[10px] text-[#64615B]">
                            PIN: {ref.kraPin} &middot; {ref.cr12Ref}
                          </p>
                          <p className="text-[10px] text-[#64615B]">{ref.directorContact}</p>
                        </td>
                        <td className="px-3 py-4">
                          <span className="rounded-md border border-[#E2DDD4] bg-[#F7F5F0] px-2 py-1 font-mono text-[11px] font-semibold text-[#18181B]">
                            {ref.importerTagId}
                          </span>
                        </td>
                        <td className="px-3 py-4">
                          <div className="flex flex-wrap items-center gap-1">
                            <StageChip label="CR12 & KRA PIN" status={ref.stages.cr12Kra} />
                            <span className="text-[#A1A1AA]">&rarr;</span>
                            <StageChip
                              label="SmileID / Prembly UBO"
                              status={ref.stages.smileIdUbo}
                            />
                            <span className="text-[#A1A1AA]">&rarr;</span>
                            <StageChip label="TRM AML Screen" status={ref.stages.trmAml} />
                          </div>
                        </td>
                        <td className="px-3 py-4 font-mono-num text-[11px] font-semibold text-[#18181B] tabular-nums">
                          {isCleared
                            ? ref.clearedDurationLabel ?? 'Cleared in 4h 12m'
                            : formatSlaElapsed(ref.elapsedMinutes, ref.slaTargetHours)}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {isCleared ? (
                            <div className="flex flex-col items-end gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                                <CheckCircle2 className="h-3 w-3" />
                                KYB Tier 2 Cleared &mdash; Ready to Wire
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyText(
                                      personalCheckoutUrl,
                                      `Copied checkout link for ${ref.companyName} (${ref.importerTagId})`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#D8D2C6] bg-[#F7F5F0] px-2 py-1 text-[10px] font-semibold text-[#18181B] hover:bg-[#EFECE6]"
                                >
                                  <Copy className="h-3 w-3 text-[#0F5132]" />
                                  Copy Link
                                </button>
                                <Link
                                  to={personalCheckoutPath}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F5132] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#0B3D25]"
                                >
                                  Co-Branded Checkout
                                  <ArrowUpRight className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col items-end gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#D97706]/30 bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                                <Clock className="h-3 w-3" />
                                In Priority Review
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = simulatePartnerKybInstantClear(ref.id);
                                  setKybFeedback(res);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#18181B] bg-[#18181B] px-2.5 py-1 text-[10px] font-semibold text-white transition hover:bg-[#0F5132] hover:border-[#0F5132]"
                              >
                                <Sparkles className="h-3 w-3" />
                                Simulate SmileID Instant Clear
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Feature 3: One-Click Print-Ready KRA iCMS / eTIMS Customs Pack Modal */}
      <KraIcmsCustomsPackModal
        order={customsPackOrder}
        kybProfile={kybProfile}
        onClose={() => setCustomsPackOrder(null)}
      />
    </div>
  );
};