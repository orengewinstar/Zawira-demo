import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  PlusCircle,
  ShieldCheck,
  BookOpen,
  Award,
  Container,
  Gavel,
  PhoneCall,
  X,
  ChevronDown,
  LogOut,
  RefreshCw,
  Building2,
  Link2,
} from 'lucide-react';
import { REFERENCE_FX } from '@/config/constants';
import { BrandLogo } from '@/components/layout/BrandLogo';
import { WarRoomModal } from '@/components/shared/WarRoomModal';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type ActorRole } from '@/types/domain';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [warRoomOpen, setWarRoomOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const authSession = useZawiraStore((s) => s.authSession);
  const businessAccounts = useZawiraStore((s) => s.businessAccounts);
  const activeRole = useZawiraStore((s) => s.activeRole);
  const setActiveRole = useZawiraStore((s) => s.setActiveRole);
  const logout = useZawiraStore((s) => s.logout);
  const orders = useZawiraStore((s) => s.orders);
  const selectedOrderId = useZawiraStore((s) => s.selectedOrderId);
  const lastBannerMessage = useZawiraStore((s) => s.lastBannerMessage);
  const setBannerMessage = useZawiraStore((s) => s.setBannerMessage);

  const currentBusiness =
    authSession?.kind === 'BUSINESS'
      ? businessAccounts.find((b) => b.id === authSession.businessId) ?? null
      : null;

  const currentLogistics = authSession?.kind === 'LOGISTICS' ? authSession : null;
  const isAdmin = authSession?.kind === 'ADMIN';

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const activeOrder = orders.find((o) => o.id === selectedOrderId) ?? orders[0];
  const pendingApprovals = orders.filter(
    (o) =>
      o.state === TradeState.CREATED &&
      o.makerChecker.required &&
      (!o.makerChecker.passkeySigned || !o.makerChecker.whatsappConfirmed) &&
      (!currentBusiness ||
        o.buyerCompany.toLowerCase() === currentBusiness.legalName.toLowerCase())
  ).length;
  const quarantinedCount = orders.filter(
    (o) => o.state === TradeState.QUARANTINED_COMPLIANCE
  ).length;

  // Strict multi-tenant role separation:
  // - BUSINESS (Importers) never see Tier B Logistics Partner portals in their sidebar
  // - LOGISTICS (Tier B Partners) only see Surface 2 Partner tools & their Co-Branded Checkout
  // - ADMIN sees oversight navigation
  const navItems: {
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: string;
  }[] = currentLogistics
    ? [
        { to: '/consolidator', label: 'Partner Portal', icon: Container },
        {
          to: `/checkout/partner/${encodeURIComponent(currentLogistics.gatekeeperId)}`,
          label: 'Co-Branded Checkout',
          icon: Link2,
        },
      ]
    : [
        { to: '/app/dashboard', label: 'Command Center', icon: LayoutDashboard },
        { to: '/app/fund-wallet', label: 'Add Funds', icon: Wallet },
        { to: '/app/orders/new', label: 'Send / New Order', icon: PlusCircle },
        {
          to: '/app/approvals',
          label: 'Maker-Checker',
          icon: ShieldCheck,
          badge: pendingApprovals || undefined,
          badgeTone: 'bg-[#FEF3C7] text-[#B45309]',
        },
        { to: '/app/ledger', label: 'Statements & eTIMS', icon: BookOpen },
        { to: '/app/trade-score', label: 'Trade Score & Credit', icon: Award },
      ];

  // Strict role separation: Admin oversight links ONLY visible when authenticated as Zawira Admin
  if (isAdmin) {
    navItems.push(
      { to: '/consolidator', label: 'Tier B Partner Portal', icon: Container },
      {
        to: '/admin',
        label: 'Zawira Admin Console',
        icon: Gavel,
        badge: quarantinedCount || undefined,
        badgeTone: 'bg-[#FFF1F2] text-[#BE123C]',
      }
    );
  }

  const shortCompanyName = currentBusiness
    ? currentBusiness.legalName.split(' ').slice(0, 2).join(' ')
    : currentLogistics
      ? currentLogistics.displayName.split(' ').slice(0, 2).join(' ')
      : isAdmin
        ? 'Zawira Admin'
        : 'Guest Preview';

  const handleSignOut = () => {
    setAccountMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const handleInternalRole = (nextRole: ActorRole) => {
    setActiveRole(nextRole);
    setAccountMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18181B] flex">
      {/* Warm Linen Sidebar */}
      <aside className="w-64 shrink-0 bg-[#EFECE6] border-r border-[#E5E1D8] flex flex-col sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center border-b border-[#E5E1D8]">
          <Link to="/" className="hover:opacity-85 transition-opacity">
            <BrandLogo />
          </Link>
        </div>

        {/* Clean Spacious Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              location.pathname === item.to ||
              (item.to === '/app/dashboard' &&
                ((location.pathname.startsWith('/app/orders/') &&
                  location.pathname !== '/app/orders/new') ||
                  location.pathname.startsWith('/app/disputes/'))) ||
              (item.to.startsWith('/checkout/partner/') &&
                location.pathname.startsWith('/checkout/partner/'));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-white text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.06)] border border-[#E7E5DF]'
                    : 'text-[#57534E] hover:text-[#18181B] hover:bg-[#E7E3DB]/60 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#0F5132]' : 'text-[#57534E]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span
                    className={`font-sans tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-full ${item.badgeTone}`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}

          {currentLogistics && (
            <div className="mt-4 mx-1 rounded-xl border border-[#E5E1D8] bg-white/80 p-3 text-[11px] text-[#57534E] space-y-1">
              <p className="font-semibold text-[#0F5132]">Tier B Logistics Partner</p>
              <p className="font-mono text-[#18181B]">{currentLogistics.gatekeeperId}</p>
              <p>{currentLogistics.hub}</p>
            </div>
          )}
        </nav>

        {/* Quiet Footer Utility Links + Single Understated VASP Notice */}
        <div className="px-4 pt-3 pb-16 border-t border-[#E5E1D8] space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#57534E]">
            {!currentLogistics && (
              <Link to="/app/onboarding" className="hover:text-[#18181B] transition-colors">
                KYB &amp; Trust
              </Link>
            )}
            <Link
              to={`/verify/${activeOrder?.id ?? 'ord-0843'}`}
              className="hover:text-[#18181B] transition-colors"
            >
              Trust Link
            </Link>
            <Link to="/" className="hover:text-[#18181B] transition-colors">
              Website
            </Link>
          </div>
          <p className="text-[11px] text-[#57534E] leading-snug">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#0F5132] mr-1.5 align-middle" />
            Client Float Yield:{' '}
            <span className="font-sans tabular-nums text-[#18181B] font-medium">$0</span> &middot;
            VASP Ring-Fenced
          </p>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Strictly Single-Row 56px Top Bar */}
        <header className="h-14 sticky top-0 z-30 border-b border-[#E5E1D8] bg-[#F7F5F0]/95 backdrop-blur px-6 lg:px-8 flex items-center justify-between gap-4 whitespace-nowrap">
          {/* Left: Live Reference FX Strip */}
          <div className="flex items-center gap-3 text-xs font-sans tabular-nums text-[#57534E] overflow-hidden">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0F5132]" />
              USD/KES <strong className="text-[#18181B] font-semibold">{REFERENCE_FX.KES_PER_USD}</strong>
            </span>
            <span className="text-[#D6D2C9]">&middot;</span>
            <span>
              USD/RMB <strong className="text-[#18181B] font-semibold">{REFERENCE_FX.CNY_PER_USD}</strong>
            </span>
            <span className="hidden md:inline text-[#D6D2C9]">&middot;</span>
            <span className="hidden md:inline">
              USD/AED <strong className="text-[#18181B] font-semibold">{REFERENCE_FX.AED_PER_USD}</strong>
            </span>
          </div>

          {/* Right: War Room + Add Funds + Active Account Menu */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setWarRoomOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#BE123C] transition-colors"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              <span>15m War Room</span>
            </button>

            {currentBusiness && (
              <Link
                to="/app/fund-wallet"
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#18181B] text-white text-xs font-medium hover:bg-[#27272A] transition-colors"
              >
                + Add Funds
              </Link>
            )}

            {/* Account Dropdown */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 h-8 px-3 rounded-full bg-white border border-[#D6D3CB] text-xs font-medium text-[#18181B] hover:border-[#18181B] transition-colors"
              >
                {currentLogistics ? (
                  <Container className="h-3.5 w-3.5 text-[#0F5132]" />
                ) : (
                  <Building2 className="h-3.5 w-3.5 text-[#57534E]" />
                )}
                <span>{shortCompanyName}</span>
                {(currentBusiness || currentLogistics) && (
                  <span className="hidden lg:inline font-mono text-[11px] text-[#57534E]">
                    &middot;{' '}
                    {currentBusiness ? currentBusiness.zawiraId : currentLogistics?.gatekeeperId}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 text-[#57534E]" />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#E7E5DF] bg-white shadow-lg p-3 z-50 whitespace-normal">
                  {currentBusiness ? (
                    <>
                      <div className="pb-2.5 border-b border-[#EFECE6]">
                        <p className="text-xs font-semibold text-[#18181B] truncate">
                          {currentBusiness.legalName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#57534E]">
                          {currentBusiness.zawiraId} &middot; {currentBusiness.handle}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-xs bg-[#F7F5F0] rounded-lg px-2.5 py-1.5">
                          <span className="text-[#57534E]">Wallet Balance</span>
                          <span className="font-sans tabular-nums font-semibold text-[#18181B]">
                            $
                            {currentBusiness.walletBalanceUsd.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="py-2.5 border-b border-[#EFECE6]">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E] mb-1.5">
                          Active Officer Role (RBAC)
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleInternalRole('CFO')}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                              activeRole === 'CFO'
                                ? 'bg-[#18181B] text-white border-[#18181B]'
                                : 'bg-white text-[#57534E] border-[#E5E1D8] hover:text-[#18181B]'
                            }`}
                          >
                            CFO (Checker)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInternalRole('ACCOUNTANT')}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                              activeRole === 'ACCOUNTANT'
                                ? 'bg-[#18181B] text-white border-[#18181B]'
                                : 'bg-white text-[#57534E] border-[#E5E1D8] hover:text-[#18181B]'
                            }`}
                          >
                            Accountant (Maker)
                          </button>
                        </div>
                      </div>
                    </>
                  ) : currentLogistics ? (
                    <div className="pb-2.5 border-b border-[#EFECE6]">
                      <p className="text-xs font-semibold text-[#18181B] truncate">
                        {currentLogistics.displayName}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#0F5132]">
                        {currentLogistics.gatekeeperId} &middot; Tier B Gatekeeper
                      </p>
                      <p className="mt-1 text-[11px] text-[#57534E]">{currentLogistics.hub}</p>
                    </div>
                  ) : (
                    <div className="pb-2.5 border-b border-[#EFECE6]">
                      <p className="text-xs font-semibold text-[#18181B]">
                        {isAdmin ? authSession.displayName : 'Guest Preview'}
                      </p>
                      <p className="text-[11px] text-[#57534E]">
                        {isAdmin
                          ? authSession.email
                          : 'Sign in to access a corporate or logistics account'}
                      </p>
                    </div>
                  )}

                  <div className="pt-2 space-y-1">
                    <Link
                      to="/login"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 w-full px-2.5 py-2 rounded-lg text-xs font-medium text-[#18181B] hover:bg-[#F7F5F0]"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#57534E]" />
                      Switch Account
                    </Link>
                    {authSession && (
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex items-center gap-2 w-full px-2.5 py-2 rounded-lg text-xs font-medium text-[#BE123C] hover:bg-[#FFF1F2]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Quiet Single-Line Feedback Toast */}
        {lastBannerMessage && (
          <div className="bg-[#ECFDF5] border-b border-[#A7F3D0] px-8 py-2 flex items-center justify-between gap-3 text-xs text-[#0F5132]">
            <span className="font-medium truncate">{lastBannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="p-0.5 rounded hover:bg-[#0F5132]/10 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 px-6 lg:px-8 py-7 max-w-[1360px] w-full mx-auto">{children}</main>
      </div>

      <WarRoomModal
        open={warRoomOpen}
        onClose={() => setWarRoomOpen(false)}
        defaultOrderRef={activeOrder?.orderRef}
      />
    </div>
  );
};