import React, { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { DemoControlsDock } from '@/components/layout/DemoControlsDock';
import { useZawiraStore } from '@/store/useZawiraStore';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { SignupPage } from '@/pages/SignupPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { FundWalletPage } from '@/pages/FundWalletPage';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { CreateOrderPage } from '@/pages/CreateOrderPage';
import { ApprovalsPage } from '@/pages/ApprovalsPage';
import { OrderTrackerPage } from '@/pages/OrderTrackerPage';
import { DisputeRoomPage } from '@/pages/DisputeRoomPage';
import { LedgerTaxPage } from '@/pages/LedgerTaxPage';
import { TradeScorePage } from '@/pages/TradeScorePage';
import { ConsolidatorPage } from '@/pages/ConsolidatorPage';
import { SupplierTrustPage } from '@/pages/SupplierTrustPage';
import { AdminOpsPage } from '@/pages/AdminOpsPage';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const RequireBusiness: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const authSession = useZawiraStore((s) => s.authSession);
  const location = useLocation();

  if (!authSession) {
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  }
  if (authSession.kind === 'ADMIN') {
    return <Navigate to="/admin" replace />;
  }
  return <>{children}</>;
};

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const authSession = useZawiraStore((s) => s.authSession);

  if (authSession?.kind !== 'ADMIN') {
    return <Navigate to="/login?redirect=/admin" replace />;
  }
  return <>{children}</>;
};

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Surface 0: Public Institutional Frontpage & Auth */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />

        {/* Surface 3: No-Touch Overseas Supplier Trust Link (verify.zawira.com) */}
        <Route path="/verify/:orderId" element={<SupplierTrustPage />} />

        {/* Surface 1: Authenticated B2B Corporate Web Portal */}
        <Route
          path="/app/dashboard"
          element={
            <RequireBusiness>
              <AppShell>
                <DashboardPage />
              </AppShell>
            </RequireBusiness>
          }
        />
        <Route
          path="/app/fund-wallet"
          element={
            <RequireBusiness>
              <AppShell>
                <FundWalletPage />
              </AppShell>
            </RequireBusiness>
          }
        />
        <Route
          path="/app/onboarding"
          element={
            <RequireBusiness>
              <AppShell>
                <OnboardingPage />
              </AppShell>
            </RequireBusiness>
          }
        />
        <Route
          path="/app/orders/new"
          element={
            <RequireBusiness>
              <AppShell>
                <CreateOrderPage />
              </AppShell>
            </RequireBusiness>
          }
        />
        <Route
          path="/app/approvals"
          element={
            <RequireBusiness>
              <AppShell>
                <ApprovalsPage />
              </AppShell>
            </RequireBusiness>
          }
        />
        <Route
          path="/app/orders/:id"
          element={
            <RequireBusiness>
              <AppShell>
                <OrderTrackerPage />
              </AppShell>
            </RequireBusiness>
          }
        />
        <Route
          path="/app/disputes/:id"
          element={
            <RequireBusiness>
              <AppShell>
                <DisputeRoomPage />
              </AppShell>
            </RequireBusiness>
          }
        />
        <Route
          path="/app/ledger"
          element={
            <RequireBusiness>
              <AppShell>
                <LedgerTaxPage />
              </AppShell>
            </RequireBusiness>
          }
        />
        <Route
          path="/app/trade-score"
          element={
            <RequireBusiness>
              <AppShell>
                <TradeScorePage />
              </AppShell>
            </RequireBusiness>
          }
        />

        {/* Surface 2: Consolidator & Mombasa Clearing-Agent Portal */}
        <Route
          path="/consolidator"
          element={
            <AppShell>
              <ConsolidatorPage />
            </AppShell>
          }
        />

        {/* Co-Branded Partner Checkout Link (Proving the Partner Owns the Client) */}
        <Route
          path="/checkout/partner/:partnerId"
          element={
            <AppShell>
              <CreateOrderPage />
            </AppShell>
          }
        />

        {/* Dedicated Zawira Admin Console (orengewinstar254@gmail.com ONLY) */}
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminOpsPage />
            </RequireAdmin>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Persistent Floating Demo Controls HUD */}
      <DemoControlsDock />
    </>
  );
}