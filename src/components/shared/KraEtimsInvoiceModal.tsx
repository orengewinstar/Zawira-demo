import React, { useMemo } from 'react';
import { Printer, ShieldCheck, X } from 'lucide-react';
import { BrandLogo } from '@/components/layout/BrandLogo';
import { REFERENCE_FX } from '@/config/constants';
import { buildKraEtimsInvoice } from '@/engine/ledger';
import {
  formatKes,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import type { TradeOrder } from '@/types/domain';

interface KraEtimsInvoiceModalProps {
  order: TradeOrder | null;
  buyerLegalName?: string;
  buyerKraPin: string;
  onClose: () => void;
}

/** Deterministic 21x21 QR-style verification SVG with crisp finder patterns */
const KraVerificationQr: React.FC<{ seed: string }> = ({ seed }) => {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => false)
    );

    const drawFinder = (ox: number, oy: number) => {
      for (let y = 0; y < 7; y += 1) {
        for (let x = 0; x < 7; x += 1) {
          const border = x === 0 || x === 6 || y === 0 || y === 6;
          const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          grid[oy + y][ox + x] = border || center;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(size - 7, 0);
    drawFinder(0, size - 7);

    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const inTopLeft = x < 8 && y < 8;
        const inTopRight = x >= size - 8 && y < 8;
        const inBottomLeft = x < 8 && y >= size - 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;

        hash ^= (x + 1) * 31 + (y + 1) * 17;
        hash = Math.imul(hash, 16777619);
        grid[y][x] = ((hash >>> 0) & 1) === 1;
      }
    }
    return grid;
  }, [seed]);

  return (
    <svg
      viewBox="0 0 21 21"
      className="h-24 w-24 border border-[#18181B] p-1 bg-white"
      shapeRendering="crispEdges"
      aria-label="KRA eTIMS Verification QR Code"
    >
      <rect width="21" height="21" fill="#FFFFFF" />
      {cells.map((row, y) =>
        row.map((on, x) =>
          on ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#18181B" /> : null
        )
      )}
    </svg>
  );
};

export const KraEtimsInvoiceModal: React.FC<KraEtimsInvoiceModalProps> = ({
  order,
  buyerLegalName,
  buyerKraPin,
  onClose,
}) => {
  const etims = useMemo(
    () => (order ? buildKraEtimsInvoice(order, buyerKraPin) : null),
    [order, buyerKraPin]
  );

  if (!order || !etims) return null;

  const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';
  const kesRate = REFERENCE_FX.KES_PER_USD;
  const totalFeeAndTaxUsd = order.blendedFeeUsd + order.totalTaxUsd;
  const cuSerialNo = etims.cuInvoiceNumber.startsWith('KRA-ETIMS-')
    ? etims.cuInvoiceNumber
    : `KRA-ETIMS-2026-${etims.cuInvoiceNumber.replace(/[^A-Z0-9-]/gi, '').slice(-10)}`;

  const issuedDate = new Date(
    order.supplierPayoutSettledAt ?? order.createdAtMs
  ).toLocaleString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .kra-etims-print-sheet,
          .kra-etims-print-sheet * {
            visibility: visible !important;
          }
          .kra-etims-print-sheet {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            max-width: 210mm !important;
            margin: 0 auto !important;
            padding: 12mm !important;
            background: #FFFFFF !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
          }
          .kra-etims-no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/60 p-4 overflow-y-auto backdrop-blur-[2px]">
        <div className="w-full max-w-3xl my-auto rounded-2xl border border-[#E7E5DF] bg-[#F7F5F0] shadow-2xl overflow-hidden">
          {/* Top Modal Toolbar (hidden on print) */}
          <div className="kra-etims-no-print px-6 py-3.5 bg-[#EFECE6] border-b border-[#E5E1D8] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#18181B]">
              <ShieldCheck className="h-4 w-4 text-[#0F5132]" />
              <span>KRA eTIMS / IDF 2026 A4 Fiscalized Tax Invoice Preview</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold transition-colors"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E5E1D8] bg-white hover:bg-[#F7F5F0] text-xs font-semibold text-[#18181B] transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>
          </div>

          {/* Printable White A4 Paper Sheet */}
          <div className="p-4 sm:p-6 max-h-[82vh] overflow-y-auto">
            <article className="kra-etims-print-sheet mx-auto max-w-[760px] bg-white border border-[#D6D3CD] shadow-sm rounded-lg p-7 sm:p-9 text-[#18181B] space-y-6">
              {/* Paper Header + QR Block */}
              <div className="flex flex-wrap items-start justify-between gap-5 border-b-2 border-[#18181B] pb-5">
                <div className="space-y-1.5">
                  <div className="pb-2"><BrandLogo showMark showSubtitle size="sm" /></div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0F5132]">
                    Kenya Revenue Authority · Electronic Tax Invoice Management System
                  </p>
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#18181B]">
                    TAX INVOICE — KRA eTIMS FISCALIZED RECEIPT
                  </h1>
                  <div className="pt-1 space-y-0.5 text-xs font-mono-num text-[#64615B]">
                    <p>
                      CU Serial No:{' '}
                      <strong className="text-[#18181B]">{cuSerialNo}</strong>
                    </p>
                    <p>
                      CU Invoice Ref:{' '}
                      <strong className="text-[#18181B]">{etims.cuInvoiceNumber}</strong>
                    </p>
                    <p>
                      Fiscalized Date: <strong className="text-[#18181B]">{issuedDate}</strong> ·
                      FX Ref: <strong className="text-[#18181B]">{kesRate.toFixed(2)} KES/USD</strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-center gap-1 shrink-0">
                  <KraVerificationQr seed={`${cuSerialNo}|${order.orderRef}|P052398411Z`} />
                  <span className="text-[9px] font-mono-num text-[#64615B] uppercase tracking-wider">
                    itax.kra.go.ke verify
                  </span>
                </div>
              </div>

              {/* Seller & Buyer Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                <div className="rounded-lg border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64615B]">
                    Supplier / Issuer (Seller)
                  </p>
                  <p className="text-sm font-bold text-[#18181B]">Zawira Payments Ltd</p>
                  <p className="text-[#64615B]">
                    Nairobi, Republic of Kenya · CBK VASP Act 2025 Applicant
                  </p>
                  <p className="font-mono-num pt-1">
                    Seller KRA PIN:{' '}
                    <strong className="text-[#18181B]">P052398411Z</strong>
                  </p>
                  <p className="font-mono-num text-[11px] text-[#64615B]">
                    Control Unit ID: ZWR-CU-KE-00419
                  </p>
                </div>

                <div className="rounded-lg border border-[#E7E5DF] bg-[#FAF9F6] p-4 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64615B]">
                    Customer / B2B Importer (Input VAT Recovery)
                  </p>
                  <p className="text-sm font-bold text-[#18181B]">
                    {buyerLegalName ?? order.buyerCompany}
                  </p>
                  <p className="font-mono-num">
                    Buyer KRA PIN:{' '}
                    <strong className="text-[#18181B]">{etims.buyerKraPin}</strong>
                  </p>
                  <p className="font-mono-num text-[11px] text-[#64615B] pt-1">
                    Order Ref: <strong className="text-[#18181B]">{order.orderRef}</strong> ·
                    Proforma: <strong className="text-[#18181B]">{order.invoiceNumber}</strong>
                  </p>
                  <p className="text-[11px] text-[#64615B] truncate">
                    Cargo / IDF Scope: {order.cargoDescription}
                  </p>
                </div>
              </div>

              {/* Statutory Tax & Service Fee Line Items */}
              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#64615B]">
                  Taxable Service Fees &amp; 2026 Kenya Statutory Levies
                </p>
                <div className="overflow-x-auto border border-[#E7E5DF] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F7F5F0] border-b border-[#E7E5DF] text-[10px] font-bold uppercase tracking-wider text-[#64615B]">
                        <th className="py-2.5 px-3.5">Description</th>
                        <th className="py-2.5 px-3 text-right">Tax Rate</th>
                        <th className="py-2.5 px-3 text-right">Amount (USD)</th>
                        <th className="py-2.5 px-3.5 text-right">Amount (KES)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7E5DF]">
                      <tr>
                        <td className="py-3 px-3.5">
                          <p className="font-semibold text-[#18181B]">
                            Cross-Border FX &amp; Escrow Orchestration Fee
                          </p>
                          <p className="text-[11px] text-[#64615B] mt-0.5">
                            FX Spread Share ({formatUsd(order.fxFeeUsd)}) + B2B Escrow Workflow
                            Fee ({formatUsd(order.escrowFeeUsd)})
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[#64615B]">
                          Taxable Base
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#18181B]">
                          {formatUsd(order.blendedFeeUsd)}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-num text-[#18181B]">
                          {formatKes(order.blendedFeeUsd * kesRate)}
                        </td>
                      </tr>

                      <tr>
                        <td className="py-3 px-3.5">
                          <p className="font-semibold text-[#18181B]">
                            10% KRA Excise Duty
                          </p>
                          <p className="text-[11px] text-[#64615B]">
                            Kenya Excise Duty Act (VASP / Payment Service Fee, eff. Jul 1, 2025)
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[#64615B]">
                          10.00%
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#18181B]">
                          {formatUsd(order.kraExciseUsd)}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-num text-[#18181B]">
                          {formatKes(order.kraExciseUsd * kesRate)}
                        </td>
                      </tr>

                      <tr>
                        <td className="py-3 px-3.5">
                          <p className="font-semibold text-[#18181B]">
                            16% KRA VAT (on Fee + Excise)
                          </p>
                          <p className="text-[11px] text-[#64615B]">
                            Kenya Finance Act 2026 (eff. Jul 1, 2026) · Input VAT Claimable
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[#64615B]">
                          16.00%
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#18181B]">
                          {formatUsd(order.kraVatUsd)}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-num text-[#18181B]">
                          {formatKes(order.kraVatUsd * kesRate)}
                        </td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#FAF9F6] border-t-2 border-[#18181B]">
                        <td colSpan={2} className="py-3 px-3.5 font-bold text-[#18181B]">
                          Total Tax &amp; Service Fee Payable (KRA eTIMS Fiscalized Total)
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-extrabold text-[#18181B]">
                          {formatUsd(totalFeeAndTaxUsd)}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-num font-extrabold text-[#18181B]">
                          {formatKes(totalFeeAndTaxUsd * kesRate)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Clearly Separated Non-Taxed Principal Pass-Through */}
              <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F5F0] p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#18181B]">
                    Non-Taxed Principal Pass-Through (Excluded from VAT / Excise Base)
                  </span>
                  <span className="text-[10px] font-mono-num font-semibold px-2 py-0.5 rounded bg-white border border-[#E5E1D8] text-[#0F5132]">
                    Zero-Rated Trade Principal
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 font-mono-num">
                  <div>
                    <p className="font-sans text-[11px] text-[#64615B]">Principal (USD)</p>
                    <p className="text-sm font-bold text-[#18181B]">
                      {formatUsd(order.principalUsd)}
                    </p>
                  </div>
                  <div>
                    <p className="font-sans text-[11px] text-[#64615B]">
                      Beneficiary Settlement Value
                    </p>
                    <p className="text-sm font-bold text-[#18181B]">
                      {isClosedLoop
                        ? `${formatUsd(order.principalUsd)} (Closed-Loop USD)`
                        : formatPayoutFiat(order.supplierPayoutFiat, order.payoutCurrency)}
                    </p>
                  </div>
                  <div>
                    <p className="font-sans text-[11px] text-[#64615B]">Beneficiary</p>
                    <p className="font-sans text-xs font-semibold text-[#18181B] truncate">
                      {order.supplierCompany}
                    </p>
                  </div>
                </div>
              </div>

              {/* Compliance Footer */}
              <div className="border-t border-[#E7E5DF] pt-4 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#64615B]">
                <span>
                  Zawira Payments Ltd · Zero-Custody Segregated Client Trust · Client Float Yield:
                  $0.00 (Kenya VASP Act 2025)
                </span>
                <span className="font-mono-num text-[#18181B] font-semibold">
                  eTIMS Status: FISCALIZED
                </span>
              </div>
            </article>
          </div>
        </div>
      </div>
    </>
  );
};