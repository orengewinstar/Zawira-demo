import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Fingerprint,
  Landmark,
  ShieldCheck,
} from 'lucide-react';
import { useZawiraStore } from '@/store/useZawiraStore';
import {
  COUNTRY_PROVISIONING_META,
  type SupportedBusinessCountry,
} from '@/types/auth';

const COUNTRIES: SupportedBusinessCountry[] = ['Kenya', 'UAE', 'China', 'Uganda'];

export function SignupPage() {
  const navigate = useNavigate();
  const registerBusiness = useZawiraStore((s) => s.registerBusiness);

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
  const [error, setError] = useState<string | null>(null);

  const meta = COUNTRY_PROVISIONING_META[country];

  const handleNextStep = (e: FormEvent) => {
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

  const handleSubmit = (e: FormEvent) => {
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

      <main className="mx-auto grid max-w-5xl gap-8 px-6 py-12 lg:grid-cols-12 lg:items-start">
        {/* Left: 2-Step Corporate Wizard */}
        <section className="zawira-card rounded-2xl border border-[#E7E5DF] bg-white p-8 lg:col-span-7">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
                Step {step} of 2 · Corporate Onboarding
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#18181B]">
                {step === 1 ? 'Corporate KYB & Entity Details' : 'Treasury Access & Passkey'}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-8 rounded-full ${
                  step >= 1 ? 'bg-[#18181B]' : 'bg-[#E5E1D8]'
                }`}
              />
              <span
                className={`h-2 w-8 rounded-full ${
                  step === 2 ? 'bg-[#18181B]' : 'bg-[#E5E1D8]'
                }`}
              />
            </div>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
              {error}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleNextStep} className="space-y-4">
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
                  I confirm all Ultimate Beneficial Owners holding &ge; 20% equity are disclosed for
                  SmileID / Prembly KYB verification (strictly B2B entity — zero retail use).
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
            <form onSubmit={handleSubmit} className="space-y-4">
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

              {/* Simulated WebAuthn Passkey Binding */}
              <div className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Fingerprint className="mt-0.5 h-5 w-5 text-[#18181B]" />
                    <div>
                      <p className="text-xs font-semibold text-[#18181B]">
                        WebAuthn Hardware Passkey (Maker-Checker RBAC)
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64615B]">
                        Required to co-sign corporate trades above $5,000 against WhatsApp hijack.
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
                      className="rounded-lg border border-[#18181B] bg-white px-3 py-1.5 text-xs font-semibold text-[#18181B] transition-colors hover:bg-[#18181B] hover:text-white"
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
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#27272A]"
                >
                  Provision Corporate Account &amp; vIBAN
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Right: Live Provisioning Preview */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-[#E7E5DF] bg-white p-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#64615B]">
              <Landmark className="h-4 w-4 text-[#18181B]" />
              Auto-Provisioned Upon Onboarding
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
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#64615B]">Network Directory Status</dt>
                <dd className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                  Instant Closed-Loop Ready
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-[#E7E5DF] bg-[#EFECE6]/70 p-5 text-xs text-[#64615B]">
            <div className="flex items-center gap-2 font-semibold text-[#18181B]">
              <ShieldCheck className="h-4 w-4 text-[#0F5132]" />
              Zero-Custody Compliant Concierge
            </div>
            <p className="mt-1.5 leading-relaxed">
              Your company receives a dedicated 1st-name corporate trust reference. Deposits clear
              1:1 at 0.00% deposit fee and are ring-fenced with $0.00 client float yield under
              Kenya&apos;s VASP Act No. 20 of 2025.
            </p>
            <div className="mt-3 flex items-center gap-2 text-[11px] font-medium text-[#18181B]">
              <Building2 className="h-3.5 w-3.5 text-[#64615B]" />
              Receivable immediately by Business A, B &amp; C in Closed-Loop B2B mode.
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}