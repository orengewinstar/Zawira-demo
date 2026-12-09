import React, { useState } from 'react';
import {
  Building2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileCheck2,
  Landmark,
} from 'lucide-react';
import { COMPLIANCE_LIMITS, KRA_TAX_RULES } from '@/config/constants';
import { useZawiraStore } from '@/store/useZawiraStore';
import type { CorporateKybProfile } from '@/types/domain';

const TRUST_BANKS: {
  name: CorporateKybProfile['trustBank'];
  swift: string;
  acctPrefix: string;
}[] = [
  { name: 'NCBA Bank Kenya', swift: 'CBAFKENX', acctPrefix: '0100-ZWR-884120' },
  { name: 'Equity Bank Kenya', swift: 'EQBLKENA', acctPrefix: '0240-ZWR-884120' },
  { name: 'KCB Bank Kenya', swift: 'KCBLKENX', acctPrefix: '1108-ZWR-884120' },
  { name: 'Stanbic Bank Kenya', swift: 'SBICKENX', acctPrefix: '0100-SBK-884120' },
];

export const OnboardingPage: React.FC = () => {
  const { kybProfile, updateKybProfile, setBannerMessage } = useZawiraStore();
  const [companyName, setCompanyName] = useState(kybProfile.companyName);
  const [kraPin, setKraPin] = useState(kybProfile.kraPin);
  const [cr12, setCr12] = useState(kybProfile.registrationNumber);

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    updateKybProfile({
      companyName,
      kraPin,
      registrationNumber: cr12,
      trustAccountName: `${companyName} — Zawira Trust Sub-Account`,
    });
    setBannerMessage('Corporate KYB profile and 1st-name trust sub-account updated.');
  };

  const handleBankChange = (bank: (typeof TRUST_BANKS)[number]) => {
    updateKybProfile({
      trustBank: bank.name,
      rtgsSwiftCode: bank.swift,
      trustAccountNumber: bank.acctPrefix,
    });
    setBannerMessage(`Switched 1st-name corporate trust sub-account to ${bank.name}.`);
  };

  const toggleKybTier = (tier: 1 | 2) => {
    updateKybProfile({
      kybTier: tier,
      uboVerified: tier === 2,
      smileIdReference:
        tier === 2 ? 'SMILE-KE-KYB-884129-PASS' : 'SMILE-KE-KYB-PENDING-UBO',
    });
    setBannerMessage(
      tier === 2
        ? 'SmileID KYB Tier 2 verified — order creation and Arc Testnet funding unlocked.'
        : 'KYB set to Tier 1 (Demo Guard Test) — createOrder and fundOrder will now revert.'
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
          Corporate KYB &amp; 1st-Name Trust Sub-Account
        </h1>
        <p className="text-xs text-[#64615B] mt-1">
          {KRA_TAX_RULES.ZAWIRA_KENYA_ENTITY} · {KRA_TAX_RULES.VASP_LICENSE_REF}
        </p>
      </div>

      {/* KYB Gate Status Banner */}
      <div
        className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
          kybProfile.kybTier >= 2
            ? 'bg-[#ECFDF5] border-[#A7F3D0]'
            : 'bg-[#FFF1F2] border-[#FECDD3]'
        }`}
      >
        <div className="flex items-start gap-3">
          {kybProfile.kybTier >= 2 ? (
            <ShieldCheck className="h-5 w-5 text-[#0F5132] shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-[#BE123C] shrink-0 mt-0.5" />
          )}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-[#18181B]">
                SmileID / Prembly KYB Status: Tier {kybProfile.kybTier}
              </h2>
              <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-full bg-white text-[#18181B] border border-[#E5E1D8]">
                {kybProfile.smileIdReference}
              </span>
            </div>
            <p className="text-xs text-[#64615B] mt-1">
              {kybProfile.kybTier >= 2
                ? 'Certificate of Incorporation, CR12, KRA PIN & UBO >= 20% verified. Eligible for $50,000+ trades.'
                : 'KYB Tier < 2 detected — order creation and funding deterministically revert until Tier 2 passes.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleKybTier(2)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
              kybProfile.kybTier === 2
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-white text-[#18181B] border-[#E5E1D8]'
            }`}
          >
            Pass Tier 2 KYB
          </button>
          <button
            type="button"
            onClick={() => toggleKybTier(1)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
              kybProfile.kybTier < 2
                ? 'bg-[#BE123C] text-white border-[#BE123C]'
                : 'bg-white text-[#64615B] border-[#E5E1D8] hover:text-[#BE123C]'
            }`}
          >
            Test Tier 1 Block
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left: Corporate Registry & UBO */}
        <form onSubmit={handleSaveDetails} className="lg:col-span-6 zawira-card p-6 space-y-5">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-[#0F5132]" />
            <h3 className="text-sm font-bold text-[#18181B]">
              Kenyan Corporate Registry &amp; UBO (&gt;= 20%)
            </h3>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block text-[#64615B] mb-1.5 font-medium">Legal Entity Name</label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full bg-[#F7F5F0] border border-[#E5E1D8] rounded-xl px-3.5 py-2.5 text-[#18181B] focus:outline-none focus:bg-white focus:border-[#18181B]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[#64615B] mb-1.5 font-medium">BRS CR12 Number</label>
                <input
                  value={cr12}
                  onChange={(e) => setCr12(e.target.value)}
                  className="w-full bg-[#F7F5F0] border border-[#E5E1D8] rounded-xl px-3.5 py-2.5 font-mono-num text-[#18181B]"
                />
              </div>
              <div>
                <label className="block text-[#64615B] mb-1.5 font-medium">KRA PIN (eTIMS)</label>
                <input
                  value={kraPin}
                  onChange={(e) => setKraPin(e.target.value)}
                  className="w-full bg-[#F7F5F0] border border-[#E5E1D8] rounded-xl px-3.5 py-2.5 font-mono-num text-[#18181B]"
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
                Verified Beneficial Owners (UBO &gt;= 20%)
              </p>
              {kybProfile.uboNames.map((ubo) => (
                <div key={ubo} className="flex items-center justify-between text-xs">
                  <span className="text-[#18181B] font-medium">{ubo}</span>
                  <span className="inline-flex items-center gap-1 text-[#0F5132] font-mono-num text-[11px]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    SmileID Clear
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs"
          >
            Save KYB Profile
          </button>
        </form>

        {/* Right: 1st-Name Trust Sub-Account */}
        <div className="lg:col-span-6 zawira-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[#0F5132]" />
              <h3 className="text-sm font-bold text-[#18181B]">
                1st-Name Corporate Bank Trust Sub-Account
              </h3>
            </div>
            <span className="font-mono-num text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
              Never Pooled
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {TRUST_BANKS.map((bank) => (
              <button
                key={bank.name}
                type="button"
                onClick={() => handleBankChange(bank)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  kybProfile.trustBank === bank.name
                    ? 'bg-[#F7F5F0] border-[#18181B] text-[#18181B]'
                    : 'bg-white border-[#E7E5DF] text-[#64615B] hover:border-[#BDB7AB]'
                }`}
              >
                <p className="text-xs font-bold text-[#18181B]">{bank.name}</p>
                <p className="text-[11px] font-mono-num text-[#64615B] mt-0.5">
                  SWIFT: {bank.swift}
                </p>
              </button>
            ))}
          </div>

          <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[#64615B]">1st-Name Account Title</span>
              <span className="text-[#18181B] font-semibold text-right">
                {kybProfile.trustAccountName}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#64615B]">RTGS Account No.</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(kybProfile.trustAccountNumber);
                  setBannerMessage(`Copied RTGS Trust Account ${kybProfile.trustAccountNumber}`);
                }}
                className="font-mono-num font-bold text-[#0F5132] inline-flex items-center gap-1 hover:underline"
              >
                {kybProfile.trustAccountNumber}
                <Copy className="h-3 w-3" />
              </button>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#64615B]">PesaLink Corporate Alias</span>
              <span className="font-mono-num text-[#18181B]">{kybProfile.pesalinkAlias}</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-4 flex items-start gap-2.5 text-xs text-[#B45309]">
            <Building2 className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Corporate RTGS &amp; PesaLink fund trade principal. Safaricom M-Pesa Daraja 3.0 is
              strictly capped at{' '}
              <strong className="font-mono-num">
                KES {COMPLIANCE_LIMITS.DARAJA_MAX_TX_KES.toLocaleString()}/tx
              </strong>{' '}
              for small ancillary or arbitration fees only.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};