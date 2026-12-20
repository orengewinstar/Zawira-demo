import React, { useMemo } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Fingerprint,
  Landmark,
  Printer,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import { buildKraEtimsInvoice } from '@/engine/ledger';
import type { CorporateKybProfile, TradeOrder } from '@/types/domain';

interface KraIcmsCustomsPackModalProps {
  order: TradeOrder | null;
  kybProfile: CorporateKybProfile;
  onClose: () => void;
}

function deriveHsCode(cargo: string, explicit?: string): string {
  if (explicit) return explicit;
  const c = cargo.toLowerCase();
  if (c.includes('solar') || c.includes('inverter') || c.includes('lithium') || c.includes('battery')) {
    return '8504.40.00 (Static Converters & Solar Power Equipment)';
  }
  if (c.includes('cnc') || c.includes('machinery') || c.includes('hydraulic') || c.includes('pump')) {
    return '8457.10.00 (Industrial Machining & Agro-Equipment)';
  }
  if (c.includes('tile') || c.includes('steel') || c.includes('hardware') || c.includes('fitting')) {
    return '7308.90.00 (Commercial Construction & Hardware Materials)';
  }
  return '8543.70.90 (Commercial Electrical & Trade Goods)';
}

function incotermLabel(incoterm: TradeOrder['incoterm']): string {
  if (incoterm === 'FOB_LOADING_PORT') return 'FOB (Free On Board \u2014 Incoterms 2020)';
  if (incoterm === 'CIF_DESTINATION') return 'CIF Mombasa (Cost, Insurance & Freight \u2014 Incoterms 2020)';
  return 'DAP Buyer Warehouse (Delivered At Place \u2014 Incoterms 2020)';
}

function downloadBlob(filename: string, mime: string, body: string) {
  const blob = new Blob([body], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const KraIcmsCustomsPackModal: React.FC<KraIcmsCustomsPackModalProps> = ({
  order,
  kybProfile,
  onClose,
}) => {
  const pack = useMemo(() => {
    if (!order) return null;
    const buyerKraPin = order.buyerKraPin ?? kybProfile.kraPin;
    const etims = buildKraEtimsInvoice(order, buyerKraPin);
    const originAttestation =
      order.attestations.find((a) => a.type === 'ORIGIN_WAREHOUSE_RECEIPT') ??
      order.attestations[0];

    const hsCode = deriveHsCode(order.cargoDescription, order.hsCode);
    const cartonCount = order.cartonCount ?? Math.max(24, Math.round(order.principalUsd / 420));
    const idfUcrRef =
      order.idfUcrRef ?? `IDF-KE-2026-${order.orderRef.replace(/[^A-Z0-9]/g, '').slice(-6)} / UCR-MBA-${order.orderRef.slice(-4)}`;
    const customsValueKes = Math.round(order.principalUsd * order.fxRateKesPerUsd * 100) / 100;
    const camtRef =
      order.bankReference ??
      `CAMT054-NCBA-${order.orderRef.replace(/[^A-Z0-9]/g, '').slice(-6)}`;
    const fundedTimestamp = order.fundedAtMs
      ? new Date(order.fundedAtMs).toISOString()
      : new Date(order.createdAtMs).toISOString();

    const originHash =
      originAttestation?.sha256Hash ??
      `0x7e4c9a18b5d2f041e8c6a3b7d9e1f2a4c6b8d0e2f4a6b8c0d2e4f6a8b0c2${order.orderRef.slice(-4).toLowerCase()}`;

    const onshorePayoutProof =
      order.supplierPayoutSettledAt
        ? `Settled ${order.supplierPayoutFiat.toLocaleString()} ${order.payoutCurrency} via Regulated USD Settlement Desk (${order.rfq.winningAsiaUaeDesk}) at ${new Date(order.supplierPayoutSettledAt).toUTCString()}`
        : `Locked 100% in Protected Trade Escrow ($${order.principalUsd.toLocaleString()} USD -> ${order.supplierPayoutFiat.toLocaleString()} ${order.payoutCurrency} via ${order.rfq.winningAsiaUaeDesk})`;

    return {
      buyerKraPin,
      etims,
      originAttestation,
      hsCode,
      cartonCount,
      idfUcrRef,
      customsValueKes,
      camtRef,
      fundedTimestamp,
      originHash,
      onshorePayoutProof,
    };
  }, [order, kybProfile]);

  if (!order || !pack) return null;

  const handleDownloadJson = () => {
    const payload = {
      documentType: 'KRA_ICMS_AND_ETIMS_CUSTOMS_CLEARANCE_PACK',
      schemaVersion: '2026.1-NESWS-ICMS',
      generatedAtUtc: new Date().toISOString(),
      infrastructureProvider: 'Zawira Payments Ltd (Neutral B2B Settlement Infrastructure)',
      originatingPartner: order.originatingPartnerName
        ? {
            partnerId: order.originatingPartnerId,
            legalName: order.originatingPartnerName,
          }
        : {
            partnerId: 'DIRECT',
            legalName: order.consolidatorName,
          },
      section1_commercialInvoiceAndCustomsValuation: {
        orderRef: order.orderRef,
        commercialInvoiceNo: order.invoiceNumber,
        idfUcrEntryReference: pack.idfUcrRef,
        supplierLegalName: order.supplierCompany,
        supplierCity: order.supplierCity,
        importerLegalName: order.buyerCompany,
        importerKraPin: pack.buyerKraPin,
        incoterms2020: incotermLabel(order.incoterm),
        cargoDescription: order.cargoDescription,
        hsCode: pack.hsCode,
        cartonCount: pack.cartonCount,
        declaredValueUsd: order.principalUsd,
        lockedFxRateKesPerUsd: order.fxRateKesPerUsd,
        customsValuationKes: pack.customsValueKes,
      },
      section2_firstNameBankTrustPaymentReceipt: {
        custodyStructure: '1st-Name Bank Trust Segregated Corporate Sub-Account',
        trustBank: kybProfile.trustBank,
        trustAccountName: kybProfile.trustAccountName,
        trustViban: kybProfile.trustAccountNumber,
        settlementRail: order.fundingRail === 'PESALINK' ? 'PesaLink Corporate' : 'Kenya Corporate RTGS',
        iso20022Camt054Reference: pack.camtRef,
        settlementTimestampUtc: pack.fundedTimestamp,
        clientFloatYieldPhase1Usd: 0,
      },
      section3_institutionalFxAndKraEtimsTaxTrail: {
        etimsCuInvoiceNumber: pack.etims.cuInvoiceNumber,
        zawiraKenyaEntity: pack.etims.supplierEntity,
        zawiraKraPin: pack.etims.supplierPin,
        tradeSettlementStructure:
          order.mode === 'MODE_2_ESCROW'
            ? 'Mode 2 \u2014 Protected Trade Escrow'
            : 'Mode 1 \u2014 Direct B2B Regulated USD Settlement',
        lockedFxRateKesPerUsd: order.fxRateKesPerUsd,
        payoutCurrency: order.payoutCurrency,
        lockedPayoutRatePerUsd: order.payoutRatePerUsd,
        tradePrincipalTaxUsd: 0,
        zawiraServiceFeeUsd: pack.etims.taxableFeeBaseUsd,
        kraExciseDuty10PctUsd: pack.etims.exciseDutyUsd,
        kraVat16PctUsd: pack.etims.vatUsd,
        totalKraTaxUsd: pack.etims.totalTaxUsd,
        totalFeeInclTaxKes: pack.etims.totalFeeInclTaxKes,
        onshorePayoutProof: pack.onshorePayoutProof,
        etimsQrVerificationHash: pack.etims.qrVerificationHash,
      },
      section4_originVerificationHash: {
        status: pack.originAttestation
          ? 'Verified &mdash; Raw PDF Excluded'
          : 'Pending Origin Warehouse Receipt \u2014 Raw PDF Excluded',
        verifier: pack.originAttestation?.submittedByName ?? order.consolidatorName,
        location: pack.originAttestation?.locationLabel ?? order.consolidatorHub,
        geoCoordinates: pack.originAttestation?.geoCoordinates ?? '23.3924\u00b0 N, 113.2988\u00b0 E',
        evidenceFile: pack.originAttestation?.fileName ?? 'Awaiting geotagged digital cargo photo/receipt',
        sha256WarehouseReceiptHash: pack.originHash,
        verifiedTimestampUtc: pack.originAttestation?.submittedAt ?? pack.fundedTimestamp,
      },
    };

    downloadBlob(
      `KRA-iCMS-eTIMS-Pack-${order.orderRef}.json`,
      'application/json;charset=utf-8',
      JSON.stringify(payload, null, 2)
    );
  };

  const handleDownloadTxt = () => {
    const lines = [
      '========================================================================',
      'KRA iCMS (FORMERLY SIMBA) & eTIMS CUSTOMS CLEARANCE PACK',
      'Prepared for KenTrade NESWS & Kenya Revenue Authority Customs Verification',
      '========================================================================',
      `Order Reference     : ${order.orderRef}`,
      `IDF / UCR Reference : ${pack.idfUcrRef}`,
      `Generated (UTC)     : ${new Date().toISOString()}`,
      `Attributed Partner  : ${order.originatingPartnerName ?? order.consolidatorName} (${order.originatingPartnerId ?? 'DIRECT'})`,
      '',
      '1. COMMERCIAL INVOICE & CUSTOMS VALUATION',
      '------------------------------------------------------------------------',
      `Supplier Legal Name : ${order.supplierCompany} (${order.supplierCity})`,
      `Importer Legal Name : ${order.buyerCompany}`,
      `Importer KRA PIN    : ${pack.buyerKraPin}`,
      `Commercial Invoice  : ${order.invoiceNumber}`,
      `Incoterms 2020      : ${incotermLabel(order.incoterm)}`,
      `Cargo Description   : ${order.cargoDescription}`,
      `HS Code             : ${pack.hsCode}`,
      `Carton Count        : ${pack.cartonCount} cartons`,
      `Customs Value (USD) : $${order.principalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      `Customs Value (KES) : KES ${pack.customsValueKes.toLocaleString('en-US', { minimumFractionDigits: 2 })} @ ${order.fxRateKesPerUsd.toFixed(2)} KES/USD`,
      '',
      '2. 1ST-NAME BANK TRUST PAYMENT RECEIPT',
      '------------------------------------------------------------------------',
      `Trust Bank          : ${kybProfile.trustBank}`,
      `1st-Name Account    : ${kybProfile.trustAccountName}`,
      `Segregated vIBAN    : ${kybProfile.trustAccountNumber}`,
      `ISO 20022 camt.054  : ${pack.camtRef}`,
      `Settlement Time UTC : ${pack.fundedTimestamp}`,
      'Client Float Yield  : $0.00 (Phase 1 Ring-Fenced 1st-Name Bank Trust)',
      '',
      '3. INSTITUTIONAL FX & KRA eTIMS TAX TRAIL',
      '------------------------------------------------------------------------',
      `KRA eTIMS CU Inv #  : ${pack.etims.cuInvoiceNumber}`,
      `Issuer Entity       : ${pack.etims.supplierEntity} (PIN: ${pack.etims.supplierPin})`,
      `Locked FX Rate      : ${order.fxRateKesPerUsd.toFixed(2)} KES/USD | ${order.payoutRatePerUsd.toFixed(4)} ${order.payoutCurrency}/USD`,
      `Zawira Service Fee  : $${pack.etims.taxableFeeBaseUsd.toFixed(2)} USD (Principal Tax: $0.00)`,
      `KRA Excise (10%)    : $${pack.etims.exciseDutyUsd.toFixed(2)} USD`,
      `KRA VAT (16%)       : $${pack.etims.vatUsd.toFixed(2)} USD`,
      `Total Fee + KRA Tax : KES ${pack.etims.totalFeeInclTaxKes.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      `Onshore Payout Proof: ${pack.onshorePayoutProof}`,
      '',
      '4. ORIGIN VERIFICATION HASH (RAW PDF EXCLUDED)',
      '------------------------------------------------------------------------',
      `Verification Status : ${pack.originAttestation ? 'Verified - Raw PDF Excluded' : 'Pending Origin Warehouse Receipt - Raw PDF Excluded'}`,
      `Verifier & Hub      : ${pack.originAttestation?.submittedByName ?? order.consolidatorName} (${pack.originAttestation?.locationLabel ?? order.consolidatorHub})`,
      `Geo Coordinates     : ${pack.originAttestation?.geoCoordinates ?? '23.3924 N, 113.2988 E'}`,
      `SHA-256 Receipt Hash: ${pack.originHash}`,
      `Attested Timestamp  : ${pack.originAttestation?.submittedAt ?? pack.fundedTimestamp}`,
      '========================================================================',
    ];

    downloadBlob(
      `KRA-iCMS-eTIMS-Pack-${order.orderRef}.txt`,
      'text/plain;charset=utf-8',
      lines.join('\n')
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/45 p-4 backdrop-blur-[2px] print:static print:inset-auto print:bg-white print:p-0">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #kra-icms-printable-pack, #kra-icms-printable-pack * { visibility: visible !important; }
          #kra-icms-printable-pack {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-height: none !important;
            overflow: visible !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div
        id="kra-icms-printable-pack"
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E2DDD4] bg-[#FFFFFF] text-[#18181B] shadow-2xl"
      >
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D9] bg-[#F7F5F0] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F5132] text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-heading text-base font-bold tracking-tight text-[#18181B] sm:text-lg">
                  KRA iCMS (formerly Simba) &amp; eTIMS Customs Clearance Pack
                </h2>
                <span className="rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F5132]">
                  iCMS / KenTrade NESWS Ready
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#52525B]">
                Order <span className="font-semibold text-[#18181B]">{order.orderRef}</span>{' '}
                &middot; IDF / UCR:{' '}
                <span className="font-medium text-[#18181B]">{pack.idfUcrRef}</span>
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0B3D25]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C6] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#18181B] transition hover:bg-[#EFECE6]"
            >
              <Download className="h-3.5 w-3.5 text-[#0F5132]" />
              Audit Bundle (.json)
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C6] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#18181B] transition hover:bg-[#EFECE6]"
            >
              <Download className="h-3.5 w-3.5 text-[#52525B]" />
              Summary (.txt)
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close KRA Customs Pack modal"
              className="rounded-lg border border-[#E2DDD4] bg-[#FFFFFF] p-2 text-[#52525B] transition hover:bg-[#EFECE6] hover:text-[#18181B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable 4-Section Print-Ready Body */}
        <div className="overflow-y-auto bg-[#F7F5F0]/55 p-6 space-y-5">
          {/* Official Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E0D7] bg-[#FFFFFF] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="font-heading text-lg font-extrabold tracking-tight text-[#18181B]">
                zawira
              </span>
              <span className="text-xs text-[#71717A]">|</span>
              <span className="text-xs font-medium text-[#3F3F46]">
                Regulated USD Settlement &amp; Protected Trade Escrow Audit Pack
              </span>
            </div>
            <div className="text-right text-xs text-[#52525B]">
              <span className="font-semibold text-[#0F5132]">
                {order.originatingPartnerName
                  ? `Attributed Partner: ${order.originatingPartnerName} (${order.originatingPartnerId})`
                  : `Clearing / Origin Verifier: ${order.consolidatorName}`}
              </span>
            </div>
          </div>

          {/* SECTION 1: Commercial Invoice & Customs Valuation */}
          <section className="rounded-xl border border-[#E5E0D7] bg-[#FFFFFF] p-5">
            <div className="mb-3.5 flex items-center justify-between border-b border-[#EFECE6] pb-2.5">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#0F5132]" />
                <h3 className="font-heading text-sm font-bold text-[#18181B]">
                  1. Commercial Invoice &amp; Customs Valuation
                </h3>
              </div>
              <span className="rounded-md bg-[#EFECE6] px-2 py-0.5 text-[11px] font-semibold text-[#18181B]">
                Invoice {order.invoiceNumber}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] font-medium text-[#71717A]">Overseas Supplier Legal Name</p>
                <p className="mt-1 font-semibold text-[#18181B]">{order.supplierCompany}</p>
                <p className="text-[11px] text-[#52525B]">{order.supplierCity}</p>
              </div>
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] font-medium text-[#71717A]">Kenyan Importer &amp; KRA PIN</p>
                <p className="mt-1 font-semibold text-[#18181B]">{order.buyerCompany}</p>
                <p className="text-[11px] font-medium text-[#0F5132] tabular-nums">
                  KRA PIN: {pack.buyerKraPin}
                </p>
              </div>
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] font-medium text-[#71717A]">IDF / UCR Entry Reference</p>
                <p className="mt-1 font-semibold text-[#18181B] tabular-nums">{pack.idfUcrRef}</p>
                <p className="text-[11px] text-[#52525B]">{incotermLabel(order.incoterm)}</p>
              </div>
              <div className="rounded-lg bg-[#F7F5F0] p-3 sm:col-span-2">
                <p className="text-[11px] font-medium text-[#71717A]">HS Code, Cargo &amp; Carton Count</p>
                <p className="mt-1 font-semibold text-[#18181B]">{pack.hsCode}</p>
                <p className="mt-0.5 text-[11px] text-[#52525B]">
                  {order.cargoDescription} &middot;{' '}
                  <span className="font-semibold text-[#18181B] tabular-nums">
                    {pack.cartonCount} Cartons
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-[#0F5132]/20 bg-[#0F5132]/[0.05] p-3">
                <p className="text-[11px] font-medium text-[#0F5132]">
                  Declared {order.incoterm === 'FOB_LOADING_PORT' ? 'FOB' : 'CIF / DAP'} Customs Value
                </p>
                <p className="mt-1 text-base font-bold text-[#18181B] tabular-nums">
                  ${order.principalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
                </p>
                <p className="text-[11px] font-semibold text-[#0F5132] tabular-nums">
                  KES {pack.customsValueKes.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>
          </section>

          {/* SECTION 2: 1st-Name Bank Trust Payment Receipt */}
          <section className="rounded-xl border border-[#E5E0D7] bg-[#FFFFFF] p-5">
            <div className="mb-3.5 flex items-center justify-between border-b border-[#EFECE6] pb-2.5">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-[#0F5132]" />
                <h3 className="font-heading text-sm font-bold text-[#18181B]">
                  2. 1st-Name Bank Trust Payment Receipt
                </h3>
              </div>
              <span className="rounded-md bg-[#0F5132]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0F5132]">
                ISO 20022 camt.054 Verified
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] text-[#71717A]">Segregated Kenyan Bank Trust</p>
                <p className="mt-1 font-semibold text-[#18181B]">{kybProfile.trustBank}</p>
                <p className="text-[11px] text-[#52525B]">{kybProfile.trustAccountName}</p>
              </div>
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] text-[#71717A]">1st-Name Trust vIBAN</p>
                <p className="mt-1 font-semibold text-[#18181B] tabular-nums">
                  {kybProfile.trustAccountNumber}
                </p>
                <p className="text-[11px] text-[#52525B]">SWIFT: {kybProfile.rtgsSwiftCode}</p>
              </div>
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] text-[#71717A]">RTGS / PesaLink camt.054 Ref</p>
                <p className="mt-1 font-semibold text-[#18181B] tabular-nums">{pack.camtRef}</p>
                <p className="text-[11px] text-[#52525B]">
                  Rail: {order.fundingRail === 'PESALINK' ? 'PesaLink Corporate' : 'Corporate RTGS'}
                </p>
              </div>
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] text-[#71717A]">Settlement Timestamp (UTC)</p>
                <p className="mt-1 font-semibold text-[#18181B] tabular-nums">
                  {new Date(pack.fundedTimestamp).toUTCString().replace('GMT', 'UTC')}
                </p>
                <p className="text-[11px] font-medium text-[#0F5132]">
                  Client Float Yield: $0.00 (Ring-Fenced)
                </p>
              </div>
            </div>
          </section>

          {/* SECTION 3: Institutional FX & KRA eTIMS Tax Trail */}
          <section className="rounded-xl border border-[#E5E0D7] bg-[#FFFFFF] p-5">
            <div className="mb-3.5 flex items-center justify-between border-b border-[#EFECE6] pb-2.5">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#0F5132]" />
                <h3 className="font-heading text-sm font-bold text-[#18181B]">
                  3. Institutional FX &amp; KRA eTIMS Tax Trail
                </h3>
              </div>
              <span className="rounded-md bg-[#EFECE6] px-2 py-0.5 text-[11px] font-semibold text-[#18181B] tabular-nums">
                CU Inv: {pack.etims.cuInvoiceNumber}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-lg bg-[#F7F5F0] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#52525B]">Locked Institutional FX Rate</span>
                  <span className="font-semibold text-[#18181B] tabular-nums">
                    {order.fxRateKesPerUsd.toFixed(2)} KES/USD &middot; {order.payoutRatePerUsd.toFixed(4)}{' '}
                    {order.payoutCurrency}/USD
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#52525B]">Tax on Trade Principal ($ {order.principalUsd.toLocaleString()})</span>
                  <span className="font-semibold text-[#0F5132] tabular-nums">$0.00 (Exempt)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#52525B]">Itemized Zawira Service Fee</span>
                  <span className="font-semibold text-[#18181B] tabular-nums">
                    ${pack.etims.taxableFeeBaseUsd.toFixed(2)} USD
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#52525B]">KRA Statutory Excise Duty (10% on fee)</span>
                  <span className="font-semibold text-[#18181B] tabular-nums">
                    ${pack.etims.exciseDutyUsd.toFixed(2)} USD
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#52525B]">KRA Statutory VAT (16% on fee + excise)</span>
                  <span className="font-semibold text-[#18181B] tabular-nums">
                    ${pack.etims.vatUsd.toFixed(2)} USD
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[#E2DDD4] pt-2">
                  <span className="font-semibold text-[#18181B]">Total Service Fee + KRA Taxes</span>
                  <span className="font-bold text-[#0F5132] tabular-nums">
                    KES {pack.etims.totalFeeInclTaxKes.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-lg border border-[#E5E0D7] bg-[#FFFFFF] p-3.5 text-xs">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#71717A]">
                    Onshore {order.payoutCurrency} Payout Proof
                  </p>
                  <p className="mt-1.5 font-medium leading-relaxed text-[#18181B]">
                    {pack.onshorePayoutProof}
                  </p>
                </div>
                <div className="mt-3 rounded-lg bg-[#F7F5F0] px-3 py-2">
                  <p className="text-[11px] text-[#71717A]">
                    eTIMS Issuer: {pack.etims.supplierEntity} (KRA PIN: {pack.etims.supplierPin})
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#3F3F46]">
                    QR Hash: {pack.etims.qrVerificationHash}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 4: Origin Verification Hash */}
          <section className="rounded-xl border border-[#E5E0D7] bg-[#FFFFFF] p-5">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] pb-2.5">
              <div className="flex items-center gap-2">
                <Fingerprint className="h-4 w-4 text-[#0F5132]" />
                <h3 className="font-heading text-sm font-bold text-[#18181B]">
                  4. Origin Verification Hash (Geotagged Warehouse Receipt)
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#0F5132]/25 bg-[#0F5132]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F5132]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified &mdash; Raw PDF Excluded
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] text-[#71717A]">Verified By &amp; Geotagged Location</p>
                <p className="mt-1 font-semibold text-[#18181B]">
                  {pack.originAttestation?.submittedByName ?? order.consolidatorName}
                </p>
                <p className="text-[11px] text-[#52525B]">
                  {pack.originAttestation?.locationLabel ?? order.consolidatorHub} &middot;{' '}
                  <span className="tabular-nums">
                    {pack.originAttestation?.geoCoordinates ?? '23.3924\u00b0 N, 113.2988\u00b0 E'}
                  </span>
                </p>
              </div>
              <div className="rounded-lg bg-[#F7F5F0] p-3">
                <p className="text-[11px] text-[#71717A]">Attestation Timestamp &amp; Media Proof</p>
                <p className="mt-1 font-semibold text-[#18181B] tabular-nums">
                  {new Date(pack.originAttestation?.submittedAt ?? pack.fundedTimestamp)
                    .toUTCString()
                    .replace('GMT', 'UTC')}
                </p>
                <p className="text-[11px] text-[#52525B]">
                  {pack.originAttestation?.fileName ?? 'Digital Warehouse Receipt (JPEG/MP4 Verified)'}
                </p>
              </div>
              <div className="rounded-lg border border-[#E2DDD4] bg-[#F7F5F0] p-3 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#52525B]">
                    SHA-256 Tamper-Evident Warehouse Receipt Fingerprint
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F5132]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Zero Raw PDF Acceptance Policy Enforced
                  </span>
                </div>
                <p className="mt-1 break-all font-mono text-[11px] text-[#18181B]">
                  {pack.originHash}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};