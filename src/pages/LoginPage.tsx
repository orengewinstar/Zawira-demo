import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useZawiraStore } from '@/store/useZawiraStore';
import { ADMIN_ACCOUNT } from '@/types/auth';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect') ?? '';
  const isAdminRedirect = redirectParam.startsWith('/admin');

  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const login = useZawiraStore((s) => s.login);
  const quickLoginBusiness = useZawiraStore((s) => s.quickLoginBusiness);
  const quickLoginAdmin = useZawiraStore((s) => s.quickLoginAdmin);
  const resetDemo = useZawiraStore((s) => s.resetDemo);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState(false);

  const resolveDestination = (defaultTarget: string) => {
    if (defaultTarget === '/admin') return '/admin';
    if (redirectParam && redirectParam.startsWith('/app/')) return redirectParam;
    return defaultTarget;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = login(email, password);
    if (!res.ok) {
      setError(res.error ?? 'Invalid credentials.');
      return;
    }
    navigate(resolveDestination(res.redirectTo ?? '/app/dashboard'), { replace: true });
  };

  const handleQuickBusiness = (businessId: string) => {
    setError(null);
    const res = quickLoginBusiness(businessId);
    if (!res.ok) {
      setError(res.error ?? 'Quick login failed.');
      return;
    }
    navigate(resolveDestination(res.redirectTo ?? '/app/dashboard'), { replace: true });
  };

  const handleQuickAdmin = () => {
    setError(null);
    const res = quickLoginAdmin();
    if (!res.ok) {
      setError(res.error ?? 'Admin quick login failed.');
      return;
    }
    navigate('/admin', { replace: true });
  };

  const handleResetDemo = () => {
    resetDemo();
    setResetNotice(true);
    setTimeout(() => setResetNotice(false), 3000);
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18181B]">
      {/* Minimal Institutional Header */}
      <header className="border-b border-[#E5E1D8] bg-[#F7F5F0]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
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
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64615B] transition-colors hover:text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Overview
          </Link>
        </div>
      </header>

      {/* Split-Screen Sign-In */}
      <main className="mx-auto grid max-w-6xl gap-8 px-6 py-12 lg:grid-cols-12 lg:items-start">
        {/* Left: Corporate Credential Form */}
        <section className="zawira-card rounded-2xl border border-[#E7E5DF] bg-white p-8 lg:col-span-5">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64615B]">
              B2B Corporate Access
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#18181B]">
              Sign in to Zawira
            </h1>
            <p className="mt-1.5 text-sm text-[#64615B]">
              Access your 1st-name corporate trust wallet, live trade escrows, and KRA eTIMS statements.
            </p>
          </div>

          {isAdminRedirect && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-3.5 text-xs text-[#92400E]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
              <div>
                <p className="font-semibold text-[#92400E]">
                  Authorized Zawira Ops &amp; Compliance Personnel Only
                </p>
                <p className="mt-0.5 text-[#B45309]">
                  Sign in with verified Zawira Admin credentials to access the executive console,
                  double-entry trial balance, and 2-of-3 arbitration workbench.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#BE123C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                Corporate Work Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cfo@company.co.ke"
                required
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#18181B]">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] py-2.5 pl-3.5 pr-10 text-sm text-[#18181B] placeholder:text-[#9A968E] focus:border-[#18181B] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64615B] hover:text-[#18181B]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#27272A]"
            >
              <Lock className="h-4 w-4" />
              Sign In
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 border-t border-[#EFECE6] pt-5 text-center">
            <p className="text-xs text-[#64615B]">
              New corporate entity?{' '}
              <Link
                to="/signup"
                className="font-semibold text-[#18181B] underline decoration-[#D4CFC4] underline-offset-4 hover:decoration-[#18181B]"
              >
                Open Corporate Account →
              </Link>
            </p>
          </div>

          <div className="mt-5 rounded-xl bg-[#F7F5F0] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#64615B]">
            Strictly B2B Trade Infrastructure · Kenya CBK VASP Act 2025 Applicant · Client Escrow
            Float Yield: $0.00 (Phase 1 Ring-Fenced).
          </div>
        </section>

        {/* Right: 1-Click Demo Quick-Login Directory */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#18181B]">
                1-Click Demo Quick-Login
              </h2>
              <p className="text-xs text-[#64615B]">
                Each corporate entity maintains its own live Zawira Wallet balance &amp; 1st-name vIBAN.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E1D8] bg-white px-3 py-1.5 text-xs font-medium text-[#64615B] transition-colors hover:border-[#18181B] hover:text-[#18181B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetNotice ? 'Demo Reset!' : 'Reset Demo Data'}
            </button>
          </div>

          {/* Registered Business Accounts */}
          <div className="grid gap-3">
            {businessAccounts.map((biz, idx) => {
              const badgeLabel =
                idx === 0
                  ? 'Business A · Kenya Importer'
                  : idx === 1
                    ? 'Business B · Dubai Partner'
                    : idx === 2
                      ? 'Business C · Guangzhou Supplier'
                      : `Registered Business · ${biz.country}`;
              return (
                <button
                  key={biz.id}
                  type="button"
                  onClick={() => handleQuickBusiness(biz.id)}
                  className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-[#E7E5DF] bg-white p-4 text-left transition-all hover:border-[#18181B] hover:shadow-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-2.5 py-0.5 text-[11px] font-medium text-[#64615B]">
                        <Building2 className="h-3 w-3" />
                        {badgeLabel}
                      </span>
                      <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F5132]">
                        KYB Tier {biz.kybTier}
                      </span>
                    </div>
                    <p className="mt-2 truncate text-sm font-semibold text-[#18181B]">
                      {biz.legalName}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#64615B]">
                      {biz.zawiraId} · {biz.handle} · {biz.email}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-[11px] text-[#64615B]">Wallet Balance</p>
                    <p className="font-mono-num text-base font-semibold text-[#18181B]">
                      ${biz.walletBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#64615B] group-hover:text-[#18181B]">
                      Enter Portal <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Dedicated Zawira Admin Console Card */}
          <div className="pt-2">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64615B]">
              Internal Zawira Operations (Restricted)
            </p>
            <button
              type="button"
              onClick={handleQuickAdmin}
              className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-[#18181B] bg-[#18181B] p-4 text-left text-white transition-colors hover:bg-[#27272A]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                    <ShieldCheck className="h-3 w-3" />
                    Zawira Admin · Key 3
                  </span>
                  <span className="text-[11px] text-white/60">Routes to /admin</span>
                </div>
                <p className="mt-2 text-sm font-semibold text-white">
                  {ADMIN_ACCOUNT.displayName} — {ADMIN_ACCOUNT.title}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-white/70">
                  {ADMIN_ACCOUNT.email} · Unit Economics, Global Trial Balance &amp; TOCTOU Console
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#18181B]">
                Admin Login
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}