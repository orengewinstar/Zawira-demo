import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Lock, Zap, TrendingDown } from 'lucide-react';
import { REFERENCE_FX } from '@/config/constants';
import { calculateTradePricing } from '@/engine/unitEconomics';
import { formatKes, formatPayoutFiat, formatUsd } from '@/components/shared/StatusBadge';
import { useZawiraStore } from '@/store/useZawiraStore';
import type { CorridorCode, TradeMode } from '@/types/domain';

export const CorridorQuoteWidget: React.FC = () => {
  const navigate = useNavigate();
  const authSession = useZawiraStore((s) => s.authSession);
  const setQuoteDraft = useZawiraStore((s) => s.setQuoteDraft);
  const setActiveRole = useZawiraStore((s) => s.setActiveRole);

  const [inputCurrency, setInputCurrency] = useState<'USD' | 'KES'>('USD');
  const [rawAmount, setRawAmount] = useState<string>('50,000');
  const [corridor, setCorridor] = useState<CorridorCode>('KE_CN');
  const [mode, setMode] = useState<TradeMode>('MODE_2_ESCROW');

  const numericValue = Math.max(0, Number(rawAmount.replace(/[^0-9.]/g, '')) || 0);
  const principalUsd =
    inputCurrency === 'USD' ? numericValue : numericValue / REFERENCE_FX.KES_PER_USD;

  const pricing = calculateTradePricing({
    principalUsd,
    mode,
    channel: mode === 'MODE_2_ESCROW' ? 'EMBEDDED_CONSOLIDATOR' : 'DIRECT',
    corridor,
  });

  const handleAmountChange = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setRawAmount('');
      return;
    }
    setRawAmount(Number(cleaned).toLocaleString('en-US'));
  };

  const handleCarryToOrder = () => {
    setQuoteDraft({
      principalUsd: Math.max(1_000, Math.round(principalUsd)),
      corridor,
      mode,
      channel: mode === 'MODE_2_ESCROW' ? 'EMBEDDED_CONSOLIDATOR' : 'DIRECT',
    });
    if (authSession?.kind === 'BUSINESS') {
      setActiveRole('ACCOUNTANT');
      navigate('/app/orders/new');
      return;
    }
    navigate('/signup');
  };

  return (
    <div className="bg-white border border-[#E7E5DF] rounded-2xl p-6 shadow-[0_8px_30px_rgba(24,24,27,0.06)] space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
            Live Multi-OTC Corridor Quote
          </p>
          <h3 className="text-sm font-semibold text-[#18181B] mt-0.5">
            Exact supplier payout before you wire
          </h3>
        </div>
        <span className="font-mono-num text-[11px] px-2.5 py-1 rounded-full bg-[#F7F5F0] text-[#18181B] border border-[#E5E1D8]">
          15m Rate Lock
        </span>
      </div>

      {/* Mode 2 vs Mode 1 Segmented Control */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F7F5F0] border border-[#E7E5DF]">
        <button
          type="button"
          onClick={() => setMode('MODE_2_ESCROW')}
          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
            mode === 'MODE_2_ESCROW'
              ? 'bg-white text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.08)]'
              : 'text-[#64615B] hover:text-[#18181B]'
          }`}
        >
          <Lock className="h-3.5 w-3.5 text-[#0F5132]" />
          Mode 2 Escrow · 1.25%
        </button>
        <button
          type="button"
          onClick={() => setMode('MODE_1_DIRECT')}
          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
            mode === 'MODE_1_DIRECT'
              ? 'bg-white text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.08)]'
              : 'text-[#64615B] hover:text-[#18181B]'
          }`}
        >
          <Zap className="h-3.5 w-3.5 text-[#18181B]" />
          Mode 1 Direct · 0.90%
        </button>
      </div>

      {/* Principal & Corridor Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-[#64615B]">Invoice Principal</label>
            <div className="inline-flex rounded-md overflow-hidden border border-[#E5E1D8] text-[10px] font-mono-num">
              {(['USD', 'KES'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => {
                    if (cur === inputCurrency) return;
                    const converted =
                      cur === 'KES'
                        ? Math.round(principalUsd * REFERENCE_FX.KES_PER_USD)
                        : Math.round(principalUsd);
                    setInputCurrency(cur);
                    setRawAmount(converted.toLocaleString('en-US'));
                  }}
                  className={`px-2 py-0.5 ${
                    inputCurrency === cur
                      ? 'bg-[#18181B] text-white font-semibold'
                      : 'bg-[#F7F5F0] text-[#64615B]'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            inputMode="numeric"
            value={rawAmount}
            onChange={(e) => handleAmountChange(e.target.value)}
            className="w-full bg-[#F7F5F0] border border-[#E5E1D8] rounded-xl px-3.5 py-2.5 text-base font-mono-num font-bold text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#64615B] mb-1.5">
            Destination Corridor
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCorridor('KE_CN')}
              className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                corridor === 'KE_CN'
                  ? 'bg-[#18181B] border-[#18181B] text-white'
                  : 'bg-[#F7F5F0] border-[#E5E1D8] text-[#64615B] hover:text-[#18181B]'
              }`}
            >
              China (RMB)
            </button>
            <button
              type="button"
              onClick={() => setCorridor('KE_AE')}
              className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                corridor === 'KE_AE'
                  ? 'bg-[#18181B] border-[#18181B] text-white'
                  : 'bg-[#F7F5F0] border-[#E5E1D8] text-[#64615B] hover:text-[#18181B]'
              }`}
            >
              UAE (AED)
            </button>
          </div>
        </div>
      </div>

      {/* Exact Onshore Payout Breakdown */}
      <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-[#64615B]">Supplier Receives Onshore (15–120m)</span>
          <span className="font-mono-num text-xl font-extrabold text-[#18181B]">
            {formatPayoutFiat(pricing.supplierPayoutFiat, pricing.payoutCurrency)}
          </span>
        </div>

        <div className="h-px bg-[#E5E1D8]" />

        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between text-[#64615B]">
            <span>Reference Multi-OTC FX</span>
            <span className="font-mono-num text-[#18181B] font-medium">
              {REFERENCE_FX.KES_PER_USD} KES · {pricing.payoutRatePerUsd} {pricing.payoutCurrency}/USD
            </span>
          </div>
          <div className="flex justify-between text-[#64615B]">
            <span>
              Zawira Fee ({(pricing.blendedFeeBps / 100).toFixed(2)}%:{' '}
              {mode === 'MODE_2_ESCROW' ? '0.75% FX + 0.50% Escrow' : '0.90% Direct FX'})
            </span>
            <span className="font-mono-num text-[#18181B] font-medium">
              {formatUsd(pricing.blendedFeeUsd)}
            </span>
          </div>
          <div className="flex justify-between text-[#18181B] font-semibold">
            <span>Importer RTGS Wire (excl. KRA tax)</span>
            <span className="font-mono-num">{formatKes(pricing.totalBuyerKesExclTax)}</span>
          </div>
          <div className="flex justify-between text-[11px] text-[#64615B]">
            <span>Itemized KRA eTIMS (10% Excise + 16% VAT)</span>
            <span className="font-mono-num">+{formatUsd(pricing.totalTaxUsd)}</span>
          </div>
        </div>
      </div>

      {/* Savings Strip */}
      <div className="flex items-center justify-between rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 text-[#0F5132] font-medium">
          <TrendingDown className="h-4 w-4 text-[#0F5132]" />
          Savings vs. Kenyan Bank SWIFT (5.5%)
        </span>
        <span className="font-mono-num font-bold text-[#0F5132]">
          {formatUsd(pricing.savingsVsBankUsd)}
        </span>
      </div>

      <button
        type="button"
        onClick={handleCarryToOrder}
        className="w-full py-3 px-4 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
      >
        <span>
          {authSession?.kind === 'BUSINESS'
            ? 'Lock 15-Min Quote & Create Order'
            : 'Lock Quote & Open Corporate Account'}
        </span>
        <ArrowRight className="h-4 w-4" />
      </button>

      <div className="flex items-center justify-between text-[11px] text-[#64615B]">
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5 text-[#0F5132]" />
          1st-Name NCBA / Equity Trust · $0 Client Float Yield
        </span>
        <span className="font-mono-num">
          {corridor === 'KE_CN' ? 'HashKey / StraitsX' : 'Fuze / Rain VARA'}
        </span>
      </div>
    </div>
  );
};