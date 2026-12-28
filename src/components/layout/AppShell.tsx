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
  Menu,
  ChevronDown,
  LogOut,
  RefreshCw,
  Building2,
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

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

  const navItems: {
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: string;
  }[] = currentLogistics
    ? [{ to: '/consolidator', label: 'Partner Portal', icon: Container }]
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
    setMobileNavOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const handleInternalRole = (nextRole: ActorRole) => {
    setActiveRole(nextRole);
    setAccountMenuOpen(false);
  };

  const renderSidebarBody = (onCloseMobile?: () => void) => (
    <>
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#E5E1D8]">
        <Link to="/" onClick={onCloseMobile} className="hover:opacity-85 transition-opacity">
          <BrandLogo />
        </Link>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] hover:bg-[#E5E1D8] hover:text-[#18181B]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            location.pathname === item.to ||
            (item.to === '/app/dashboard' &&
              ((location.pathname.startsWith('/app/orders/') &&
                location.pathname !== '/app/orders/new') ||
                location.pathname.startsWith('/app/disputes/')));
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onCloseMobile}
              className={`flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-[#FFFFFF] text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.06)] border border-[#E5E1D8]'
                  : 'text-[#52525B] hover:text-[#18181B] hover:bg-[#E7E3DB]/60 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#0F5132]' : 'text-[#52525B]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge ? (
                <span
                  className={`font-sans tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-md ${item.badgeTone}`}
                >
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}

        {currentLogistics && (
          <div className="mt-4 rounded-lg bg-[#FFFFFF]/80 p-3 text-xs text-[#52525B] space-y-1">
            <p className="font-semibold text-[#0F5132]">Tier B Logistics Partner</p>
            <p className="font-mono text-[11px] text-[#18181B]">{currentLogistics.gatekeeperId}</p>
            <p className="text-[11px]">{currentLogistics.hub}</p>
          </div>
        )}
      </nav>

      <div className="px-4 py-4 border-t border-[#E5E1D8] space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-[#52525B]">
          {!currentLogistics && (
            <Link
              to="/app/onboarding"
              onClick={onCloseMobile}
              className="hover:text-[#18181B] transition-colors"
            >
              KYB &amp; Trust
            </Link>
          )}
          <Link
            to={`/verify/${activeOrder?.id ?? 'ord-0843'}`}
            onClick={onCloseMobile}
            className="hover:text-[#18181B] transition-colors"
          >
            Trust Link
          </Link>
          <Link to="/" onClick={onCloseMobile} className="hover:text-[#18181B] transition-colors">
            Website
          </Link>
        </div>
        <p className="text-[11px] text-[#52525B] leading-snug">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#0F5132] mr-1.5 align-middle" />
          Client Float Yield:{' '}
          <span className="font-sans tabular-nums text-[#18181B] font-semibold">$0</span> &middot;
          VASP Ring-Fenced
        </p>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#18181B] flex">
      {/* Desktop Persistent Sidebar (>= 1024px) */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-[#EFECE6] border-r border-[#E5E1D8] flex-col sticky top-0 h-screen">
        {renderSidebarBody()}
      </aside>

      {/* Mobile & Tablet Slide-Over Navigation Drawer (< 1024px) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#18181B]/40 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#EFECE6] border-r border-[#E5E1D8] shadow-xl">
            {renderSidebarBody(() => setMobileNavOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row 56px Top Bar (0px overflow on 390px, 768px, 1440px) */}
        <header className="h-14 sticky top-0 z-30 border-b border-[#E5E1D8] bg-[#F7F5F0]/95 backdrop-blur px-4 lg:px-8 flex items-center justify-between gap-3">
          {/* Left: Hamburger + Brand (< lg) & Live Reference FX Strip (>= md) */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex lg:hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D8D2C6] bg-[#FFFFFF] text-[#18181B] hover:bg-[#EFECE6]"
            >
              <Menu className="h-4 w-4" />
            </button>

            <Link to="/" className="lg:hidden shrink-0">
              <BrandLogo />
            </Link>

            <div className="hidden lg:flex items-center gap-3 text-xs font-sans tabular-nums text-[#52525B] whitespace-nowrap">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0F5132]" />
                USD/KES{' '}
                <strong className="text-[#18181B] font-semibold">{REFERENCE_FX.KES_PER_USD}</strong>
              </span>
              <span className="text-[#D6D2C9]">&middot;</span>
              <span>
                USD/RMB{' '}
                <strong className="text-[#18181B] font-semibold">{REFERENCE_FX.CNY_PER_USD}</strong>
              </span>
              <span className="hidden xl:inline text-[#D6D2C9]">&middot;</span>
              <span className="hidden xl:inline">
                USD/AED{' '}
                <strong className="text-[#18181B] font-semibold">{REFERENCE_FX.AED_PER_USD}</strong>
              </span>
            </div>
          </div>

          {/* Right: War Room + Add Funds + Active Account Menu */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setWarRoomOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#BE123C] transition-colors whitespace-nowrap"
            >
              <PhoneCall className="h-4 w-4" />
              <span>15m War Room</span>
            </button>

            {currentBusiness && (
              <Link
                to="/app/fund-wallet"
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-[#27272A] transition-colors whitespace-nowrap"
              >
                + Add Funds
              </Link>
            )}

            {/* Account Dropdown */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 h-8 px-2.5 sm:px-3 rounded-lg bg-[#FFFFFF] border border-[#D8D2C6] text-xs font-medium text-[#18181B] hover:border-[#18181B] transition-colors whitespace-nowrap"
              >
                {currentLogistics ? (
                  <Container className="h-4 w-4 text-[#0F5132] shrink-0" />
                ) : (
                  <Building2 className="h-4 w-4 text-[#52525B] shrink-0" />
                )}
                <span className="max-w-[96px] sm:max-w-none truncate">{shortCompanyName}</span>
                {(currentBusiness || currentLogistics) && (
                  <span className="hidden xl:inline font-mono text-[11px] text-[#52525B]">
                    &middot;{' '}
                    {currentBusiness ? currentBusiness.zawiraId : currentLogistics?.gatekeeperId}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 text-[#52525B] shrink-0" />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-[#E5E1D8] bg-[#FFFFFF] shadow-lg p-3 z-50 whitespace-normal">
                  {currentBusiness ? (
                    <>
                      <div className="pb-3 border-b border-[#EFECE6]">
                        <p className="text-xs font-semibold text-[#18181B] truncate">
                          {currentBusiness.legalName}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-[#52525B]">
                          {currentBusiness.zawiraId} &middot; {currentBusiness.handle}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-xs bg-[#F7F5F0] rounded-lg px-3 py-2">
                          <span className="text-[#52525B]">Available Balance</span>
                          <span className="font-sans tabular-nums font-semibold text-[#18181B]">
                            $
                            {currentBusiness.walletBalanceUsd.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="py-3 border-b border-[#EFECE6]">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] mb-2">
                          Active Officer Role (RBAC)
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleInternalRole('CFO')}
                            className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              activeRole === 'CFO'
                                ? 'bg-[#18181B] text-white border-[#18181B]'
                                : 'bg-[#FFFFFF] text-[#52525B] border-[#E5E1D8] hover:text-[#18181B]'
                            }`}
                          >
                            CFO (Checker)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInternalRole('ACCOUNTANT')}
                            className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              activeRole === 'ACCOUNTANT'
                                ? 'bg-[#18181B] text-white border-[#18181B]'
                                : 'bg-[#FFFFFF] text-[#52525B] border-[#E5E1D8] hover:text-[#18181B]'
                            }`}
                          >
                            Accountant (Maker)
                          </button>
                        </div>
                      </div>
                    </>
                  ) : currentLogistics ? (
                    <div className="pb-3 border-b border-[#EFECE6]">
                      <p className="text-xs font-semibold text-[#18181B] truncate">
                        {currentLogistics.displayName}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-[#0F5132]">
                        {currentLogistics.gatekeeperId} &middot; Tier B Gatekeeper
                      </p>
                      <p className="mt-1 text-xs text-[#52525B]">{currentLogistics.hub}</p>
                    </div>
                  ) : (
                    <div className="pb-3 border-b border-[#EFECE6]">
                      <p className="text-xs font-semibold text-[#18181B]">
                        {isAdmin ? authSession.displayName : 'Guest Preview'}
                      </p>
                      <p className="text-xs text-[#52525B]">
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
                      className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-medium text-[#18181B] hover:bg-[#F7F5F0]"
                    >
                      <RefreshCw className="h-4 w-4 text-[#52525B]" />
                      Switch Account
                    </Link>
                    {authSession && (
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-medium text-[#BE123C] hover:bg-[#FFF1F2]"
                      >
                        <LogOut className="h-4 w-4" />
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
          <div className="bg-[#ECFDF5] border-b border-[#A7F3D0] px-4 lg:px-8 py-2 flex items-center justify-between gap-3 text-xs text-[#0F5132]">
            <span className="font-medium truncate">{lastBannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="p-1 rounded-md hover:bg-[#0F5132]/10 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-6 pb-20 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>

      <WarRoomModal
        open={warRoomOpen}
        onClose={() => setWarRoomOpen(false)}
        defaultOrderRef={activeOrder?.orderRef}
      />
    </div>
  );
};