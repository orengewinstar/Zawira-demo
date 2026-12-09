import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Container,
  Fingerprint,
  Landmark,
  ShieldCheck,
} from 'lucide-react';
import { useZawiraStore } from '@/store/useZawiraStore';
import {
  COUNTRY_PROVISIONING_META,
  type LogisticsHub,
  type SupportedBusinessCountry,
} from '@/types/auth';

type SignupAccountType = 'BUSINESS' | 'LOGISTICS';

const COUNTRIES: SupportedBusinessCountry[] = ['Kenya', 'UAE', 'China', 'Uganda'];
const LOGISTICS_HUBS: LogisticsHub[] = [
  'Guangzhou/Yiwu Warehouse',
  'Mombasa Port / Nairobi ICD',
];

export function SignupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialType: SignupAccountType =
    searchParams.get('type') === 'logistics' ? 'LOGISTICS' : 'BUSINESS';

  const registerBusiness = useZawiraStore((s) => s.registerBusiness);
  const registerLogistics = useZawiraStore((s) => s.registerLogistics);

  const [accountType, setAccountType] = useState<SignupAccountType>(initialType);
  const [error, setError] = useState<string | null>(null);

  // Option A: Corporate Importer / Network Business state
  const [step, setStep] = useState<1 | 2>(1);
  const [legalName, setLegalName] = useState('');
  const [country, setCountry] = useState<SupportedBusinessCountry>('Kenya');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [taxId, setTaxId] = useState('');
  const [uboConfirmed, setUboConfirmed] = useState(true);
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passkeyBound, setPasskeyBound] = useState(false);
  const [passkeyId, setPasskeyId] = useState<string | null>(null);

  // Option B: Tier B Logistics Gatekeeper state
  const [logCompanyName, setLogCompanyName] = useState('');
  const [logHub, setLogHub] = useState<LogisticsHub>('Guangzhou/Yiwu Warehouse');
  const [logLicense, setLogLicense] = useState('');
  const [logPayoutBank, setLogPayoutBank] = useState('');
  const [logContactName, setLogContactName] = useState('');
  const [logEmail, setLogEmail] = useState('');
  const [logPassword, setLogPassword] = useState('');
  const [partnerAgreementSigned, setPartnerAgreementSigned] = useState(true);

  const meta = COUNTRY_PROVISIONING_META[country];
  const isOriginHub = logHub === 'Guangzhou/Yiwu Warehouse';

  const switchAccountType = (next: SignupAccountType) => {
    setAccountType(next);
    setError(null);
  };

  const handleBusinessNextStep = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!legalName.trim() || !registrationNumber.trim() || !taxId.trim()) {
      setError('Complete Legal Company Name, Registration / CR12 Number, and Tax ID / KRA PIN.');
      return;
    }
    if (!uboConfirmed) {
      setError('UBO (>= 20% shareholding) confirmation is mandatory under CBK VASP KYB rules.');
      return;
    }
    setStep(2);
  };

  const handleBindPasskey = () => {
    const id = `WEBAUTHN-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
    setPasskeyId(id);
    setPasskeyBound(true);
  };

  const handleBusinessSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || password.length < 6) {
      setError('Enter a valid work email and a password of at least 6 characters.');
      return;
    }
    const res = registerBusiness({
      legalName,
      country,
      registrationNumber,
      taxId,
      uboConfirmed,
      contactName,
      email,
      password,
      passkeyBound,
    });
    if (!res.ok) {
      setError(res.error ?? 'Unable to provision corporate account.');
      return;
    }
    navigate(res.redirectTo ?? '/app/dashboard', { replace: true });
  };

  const handleLogisticsSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!logCompanyName.trim() || !logLicense.trim() || !logPayoutBank.trim()) {
      setError('Complete Company Name, Warehouse/Clearing License No., and Corporate Payout Bank Details.');
      return;
    }
    if (!partnerAgreementSigned) {
      setError('Confirm the Tier B Partner Verification Agreement before registering.');
      return;
    }
    if (!logEmail.trim() || logPassword.length < 6) {
      setError('Enter a valid operations email and a password of at least 6 characters.');
      return;
    }
    const res = registerLogistics({
      companyName: logCompanyName,
      hub: logHub,
      licenseNumber: logLicense,
      payoutBankDetails: logPayoutBank,
      partnerAgreementSigned,
      contactName: logContactName,
      email: logEmail,
      password: logPassword,
    });
    if (!res.ok) {
      setError(res.error ?? 'Unable to provision Tier B Logistics Gatekeeper account.');
      return;
    }
    navigate(res.redirectTo ?? '/consolidator', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18181B]">
      {/* Top Bar */}
      <header className="border-b border-[#E5E1D8] bg-[#F7F5F0]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#18181B] text-white">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L20 6.5V17.5L12 22L4 17.5V6.5L12 2Z" />
                <path d="M8.5 9.5H15.5L8.5 14.5H15.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className="text-sm font-semibold tracking-tight text-[#18181B]">ZAWIRA</span>
          </Link>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64615B] transition-colors hover:text-[#18181B]"
          >
            Already registered? <span className="font-semibold text-[#18181B]">Sign In →</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10 space-y-6">
        {/* Account Type Selector (Tier A Corporate vs Tier B Logistics Gatekeeper) */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
            Select Zawira Network Account Tier
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => switchAccountType('BUSINESS')}
              className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                accountType === 'BUSINESS'
                  ? 'border-[#18181B] bg-white shadow-[0_2px_10px_rgba(24,24,27,0.08)]'
                  : 'border-[#E7E5DF] bg-[#FAF9F6] hover:border-[#18181B]'
              }`}
            >
              <div
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                  accountType === 'BUSINESS'
                    ? 'bg-[#18181B] text-white'
                    : 'bg-[#EFECE6] text-[#64615B]'
                }`}
              >
                <Building2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[#18181B]">
                    Corporate Importer / Network Business
                  </p>
                  <span className="rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-2 py-0.5 text-[10px] font-semibold text-[#64615B]">
                    Tier A
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#64615B]">
                  Get a 1st-name corporate vIBAN, fund at 0.00%, and settle overseas or closed-loop
                  B2B invoices.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => switchAccountType('LOGISTICS')}
              className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                accountType === 'LOGISTICS'
                  ? 'border-[#18181B] bg-white shadow-[0_2px_10px_rgba(24,24,27,0.08)]'
                  : 'border-[#E7E5DF] bg-[#FAF9F6] hover:border-[#18181B]'
              }`}
            >
              <div
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                  accountType === 'LOGISTICS'
                    ? 'bg-[#18181B] text-white'
                    : 'bg-[#EFECE6] text-[#64615B]'
                }`}
              >
                <Container className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[#18181B]">
                    Cargo Consolidator / Clearing Agent
                  </p>
                  <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                    Tier B Gatekeeper
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#64615B]">
                  Submit geotagged SHA-256 warehouse receipts, trigger +30d customs extensions, and
                  earn 0.25% rev-share.
                </p>
              </div>
            </button>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* LEFT: Form Card */}
          <section className="zawira-card rounded-2xl border border-[#E7E5DF] bg-white p-8 lg:col-span-7">
            {accountType === 'BUSINESS' ? (
              <>
                <div className="mb-6 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                      Step {step} of 2 · Tier A Corporate Onboarding
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#18181B]">
                      {step === 1 ? 'Corporate KYB & Entity Details' : 'Treasury Access & Passkey'}
                    </h1>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-8 rounded-full ${step >= 1 ? 'bg-[#18181B]' : 'bg-[#E5E1D8]'}`} />
                    <span className={`h-2 w-8 rounded-full ${step === 2 ? 'bg-[#18181B]' : 'bg-[#E5E1D8]'}`} />
                  </div>
                </div>

                {error && (
                  <div className="mb-5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
                    {error}
                  </div>
                )}

                {step === 1 ? (
                  <form onSubmit={handleBusinessNextStep} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                        Legal Company Name
                      </label>
                      <input
                        type="text"
                        value={legalName}
                        onChange={(e) => setLegalName(e.target.value)}
                        placeholder="e.g. Rift Valley Agri-Machinery Ltd"
                        required
                        className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                          Country of Incorporation
                        </label>
                        <select
                          value={country}
                          onChange={(e) => setCountry(e.target.value as SupportedBusinessCountry)}
                          className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                        >
                          {COUNTRIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                          Business Registration / CR12 No.
                        </label>
                        <input
                          type="text"
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value)}
                          placeholder={country === 'Kenya' ? 'PVT-KE-2024-552100' : 'REG-2024-99102'}
                          required
                          className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                        {country === 'Kenya' ? 'KRA PIN (for eTIMS / IDF)' : 'Corporate Tax ID / TRN'}
                      </label>
                      <input
                        type="text"
                        value={taxId}
                        onChange={(e) => setTaxId(e.target.value)}
                        placeholder={country === 'Kenya' ? 'P051998210M' : 'TRN-100992817'}
                        required
                        className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] p-3.5">
                      <input
                        type="checkbox"
                        checked={uboConfirmed}
                        onChange={(e) => setUboConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[#D4CFC4] accent-[#18181B]"
                      />
                      <span className="text-xs leading-relaxed text-[#64615B]">
                        <strong className="text-[#18181B]">UBO (&ge; 20% Ownership) Attestation:</strong>{' '}
                        I confirm all Ultimate Beneficial Owners holding &ge; 20% equity are disclosed
                        for SmileID / Prembly KYB verification (strictly B2B entity).
                      </span>
                    </label>

                    <button
                      type="submit"
                      className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#27272A]"
                    >
                      Continue to Step 2
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleBusinessSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                          Authorized Officer Name
                        </label>
                        <input
                          type="text"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="e.g. David Kamau (CFO)"
                          className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                          Corporate Work Email
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="treasury@company.co.ke"
                          required
                          className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                        Password
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        required
                        className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <Fingerprint className="mt-0.5 h-5 w-5 text-[#18181B]" />
                          <div>
                            <p className="text-xs font-semibold text-[#18181B]">
                              WebAuthn Hardware Passkey (Maker-Checker RBAC)
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#64615B]">
                              Required to co-sign corporate trades above $5,000.
                            </p>
                          </div>
                        </div>
                        {passkeyBound ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#0F5132]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Bound · {passkeyId}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleBindPasskey}
                            className="rounded-lg border border-[#18181B] bg-white px-3 py-1.5 text-xs font-semibold text-[#18181B] hover:bg-[#18181B] hover:text-white"
                          >
                            Bind Device Passkey
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E1D8] bg-white px-4 py-3 text-sm font-medium text-[#64615B] hover:border-[#18181B] hover:text-[#18181B]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                      </button>
                      <button
                        type="submit"
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 py-3 text-sm font-medium text-white hover:bg-[#27272A]"
                      >
                        Provision Corporate Account &amp; vIBAN
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              /* OPTION B: Tier B Logistics Gatekeeper Registration */
              <>
                <div className="mb-6">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                    Tier B Logistics Gatekeeper Onboarding
                  </p>
                  <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#18181B]">
                    Register as Consolidator or Clearing Agent
                  </h1>
                  <p className="mt-1 text-xs text-[#64615B]">
                    Authorized Tier B verifiers submit geotagged SHA-256 cargo attestations on
                    Surface 2 and earn automated 0.25% embedded revenue-share.
                  </p>
                </div>

                {error && (
                  <div className="mb-5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
                    {error}
                  </div>
                )}

                <form onSubmit={handleLogisticsSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                      Logistics / Warehouse Company Name
                    </label>
                    <input
                      type="text"
                      value={logCompanyName}
                      onChange={(e) => setLogCompanyName(e.target.value)}
                      placeholder="e.g. Pearl River Cargo Consolidation Ltd"
                      required
                      className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                        Operational Verification Hub
                      </label>
                      <select
                        value={logHub}
                        onChange={(e) => setLogHub(e.target.value as LogisticsHub)}
                        className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#18181B] focus:bg-white focus:outline-none"
                      >
                        {LOGISTICS_HUBS.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                        Warehouse / Customs Clearing License No.
                      </label>
                      <input
                        type="text"
                        value={logLicense}
                        onChange={(e) => setLogLicense(e.target.value)}
                        placeholder={isOriginHub ? 'GZ-CUSTOMS-WH-2026' : 'KRA-KIFWA-CA-2026'}
                        required
                        className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                      Corporate Payout Bank Details (for 0.25% Rev-Share Ledger)
                    </label>
                    <input
                      type="text"
                      value={logPayoutBank}
                      onChange={(e) => setLogPayoutBank(e.target.value)}
                      placeholder={
                        isOriginHub
                          ? 'Bank of China Guangzhou · Acct 4401-XXXX-XXXX'
                          : 'NCBA Bank Mombasa · Acct 0100-XXXX-XXXX'
                      }
                      required
                      className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                        Lead Verifier Name
                      </label>
                      <input
                        type="text"
                        value={logContactName}
                        onChange={(e) => setLogContactName(e.target.value)}
                        placeholder={isOriginHub ? 'e.g. Chen Wei' : 'e.g. Hassan Juma'}
                        className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                        Operations Work Email
                      </label>
                      <input
                        type="email"
                        value={logEmail}
                        onChange={(e) => setLogEmail(e.target.value)}
                        placeholder="ops@logistics-partner.com"
                        required
                        className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                      Password
                    </label>
                    <input
                      type="password"
                      value={logPassword}
                      onChange={(e) => setLogPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] p-3.5">
                    <input
                      type="checkbox"
                      checked={partnerAgreementSigned}
                      onChange={(e) => setPartnerAgreementSigned(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[#D4CFC4] accent-[#18181B]"
                    />
                    <span className="text-xs leading-relaxed text-[#64615B]">
                      <strong className="text-[#18181B]">
                        Tier B Partner Verification Agreement:
                      </strong>{' '}
                      I agree to enforce Zawira&apos;s <strong>100% Raw PDF Ban</strong>, submit
                      only geotagged SHA-256 photo/video &amp; digital Warehouse Receipts, and
                      maintain KIFWA / bonded-warehouse compliance.
                    </span>
                  </label>

                  <button
                    type="submit"
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 py-3 text-sm font-medium text-white hover:bg-[#27272A]"
                  >
                    Provision Gatekeeper ID &amp; Enter Surface 2
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </>
            )}
          </section>

          {/* RIGHT: Dynamic Provisioning Preview */}
          <aside className="space-y-4 lg:col-span-5">
            {accountType === 'BUSINESS' ? (
              <div className="rounded-2xl border border-[#E7E5DF] bg-white p-6">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                  <Landmark className="h-4 w-4 text-[#18181B]" />
                  Auto-Provisioned Tier A Credentials
                </div>
                <h2 className="mt-2 text-base font-semibold text-[#18181B]">
                  {legalName.trim() || 'Your Corporate Entity'}
                </h2>

                <dl className="mt-4 space-y-3 border-t border-[#EFECE6] pt-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64615B]">Zawira Network ID</dt>
                    <dd className="font-mono font-semibold text-[#18181B]">
                      ZWR-{meta.code}-XXXXXX
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64615B]">1st-Name Trust Bank</dt>
                    <dd className="font-medium text-[#18181B]">{meta.defaultBank}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64615B]">Segregated vIBAN Format</dt>
                    <dd className="font-mono font-semibold text-[#18181B]">
                      {meta.vibanPrefix}-ZWR-XXXXXX
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64615B]">Starting Wallet Balance</dt>
                    <dd className="font-mono-num font-semibold text-[#18181B]">$0.00</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E7E5DF] bg-white p-6">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                  <Container className="h-4 w-4 text-[#0F5132]" />
                  Auto-Provisioned Tier B Gatekeeper
                </div>
                <h2 className="mt-2 text-base font-semibold text-[#18181B]">
                  {logCompanyName.trim() || 'Your Logistics Hub'}
                </h2>

                <dl className="mt-4 space-y-3 border-t border-[#EFECE6] pt-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64615B]">Gatekeeper ID</dt>
                    <dd className="font-mono font-semibold text-[#18181B]">ZWR-LOG-XXXXXX</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64615B]">Assigned Role</dt>
                    <dd className="font-semibold text-[#18181B]">
                      {isOriginHub ? 'Origin Consolidator' : 'Mombasa Clearing Agent'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64615B]">Surface 2 Permissions</dt>
                    <dd className="text-right font-medium text-[#0F5132]">
                      {isOriginHub
                        ? 'SHA-256 Origin Receipts'
                        : 'Port Arrival & +30d Customs Hold'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#64615B]">Embedded Rev-Share</dt>
                    <dd className="font-mono-num font-semibold text-[#18181B]">
                      0.25% ($125 / $50k trade)
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <div className="rounded-2xl border border-[#E7E5DF] bg-[#EFECE6]/70 p-5 text-xs text-[#64615B]">
              <div className="flex items-center gap-2 font-semibold text-[#18181B]">
                <ShieldCheck className="h-4 w-4 text-[#0F5132]" />
                {accountType === 'BUSINESS'
                  ? 'Zero-Custody Compliant Concierge'
                  : 'Cryptographic Milestone Gatekeeping'}
              </div>
              <p className="mt-1.5 leading-relaxed">
                {accountType === 'BUSINESS'
                  ? 'Your company receives a dedicated 1st-name corporate trust reference. Deposits clear 1:1 at 0.00% fee with $0.00 client float yield under Kenya VASP Act No. 20 of 2025.'
                  : 'Only KYB-vetted Tier B Gatekeepers (ZWR-LOG-...) are authorized to anchor geotagged SHA-256 cargo proofs or trigger +30d Mombasa customs extensions on Arc Testnet.'}
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}