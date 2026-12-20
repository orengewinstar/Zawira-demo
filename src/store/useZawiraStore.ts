import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { COMPLIANCE_LIMITS, DEMO_ACTOR_ADDRESSES } from '@/config/constants';
import {
  createDisputeSettlementJournal,
  createEscrowFundingJournal,
  createEscrowReleaseJournal,
  createMode1DirectSettlementJournal,
  createTimeoutRefundJournal,
  createWalletTopUpJournal,
} from '@/engine/ledger';
import {
  canTransition,
  validateCustomsExtension,
  validateFundingRail,
  validateInspectionRelease,
  validateKybGate,
  validateNoRawPdfUpload,
  validateOrderFunding,
  validateTimeoutRefund,
} from '@/engine/stateMachine';
import { calculateDisputeSplit, calculateTradePricing } from '@/engine/unitEconomics';
import { arcEscrowService, type SignerMode } from '@/services/arcEscrowService';
import {
  computeSha256Hex,
  generateMultiOtcRfq,
  generateRagLlmCopilotSummary,
} from '@/services/mockOffchainService';
import { createInitialSeedData, DEFAULT_KYB_PROFILE } from '@/services/seedData';
import {
  ADMIN_ACCOUNT,
  COUNTRY_PROVISIONING_META,
  SEED_BUSINESS_ACCOUNTS,
  SEED_LOGISTICS_ACCOUNTS,
  type AuthActionResult,
  type AuthSession,
  type BusinessAccount,
  type LogisticsAccount,
  type PartnerTrustBank,
  type RegisterBusinessInput,
  type RegisterLogisticsInput,
  type WalletFundingRail,
  type WalletTopUpRecord,
} from '@/types/auth';
import {
  TradeState,
  type AcquisitionChannel,
  type ActorRole,
  type CorporateKybProfile,
  type CorridorCode,
  type CounterpartyType,
  type DisputeOutcome,
  type FundingRail,
  type Incoterm,
  type NotificationItem,
  type SupplierLanguage,
  type TradeMode,
  type TradeOrder,
  type OriginationChannel,
  type PartnerKybReferral,
  type WarRoomTicket,
} from '@/types/domain';
import {
  computePartnerCommissionSplit,
  getPartnerById,
  SEED_PARTNER_KYB_REFERRALS,
} from '@/config/partnerDirectory';
import type { JournalEntry } from '@/types/ledger';
import { validateFinancialAmount } from '@/utils/sanitizeAmount';

const STORAGE_KEY = 'zawira-demo-state-v4';
const REF_KES_PER_USD = 130.08;
const DARAJA_SINGLE_TX_CAP_KES = 250_000;

const round2 = (n: number) => Math.round(n * 100) / 100;

const KE_TRUST_BANKS: CorporateKybProfile['trustBank'][] = [
  'NCBA Bank Kenya',
  'Equity Bank Kenya',
  'Family Bank Kenya',
  'KCB Bank Kenya',
  'Stanbic Bank Kenya',
];

function toCorporateKybProfile(biz: BusinessAccount, base: CorporateKybProfile): CorporateKybProfile {
  const trustBank: CorporateKybProfile['trustBank'] = KE_TRUST_BANKS.includes(
    biz.bankName as CorporateKybProfile['trustBank']
  )
    ? (biz.bankName as CorporateKybProfile['trustBank'])
    : 'NCBA Bank Kenya';

  return {
    ...base,
    companyName: biz.legalName,
    registrationNumber: biz.registrationNumber,
    kraPin: biz.taxId,
    uboVerified: biz.uboConfirmed,
    kybTier: Math.min(2, biz.kybTier) as 0 | 1 | 2,
    trustBank,
    trustAccountName: `${biz.legalName} — 1st-Name Trust`,
    trustAccountNumber: biz.viban,
    pesalinkAlias: biz.zawiraId,
  };
}

function adjustBusinessWallet(
  accounts: BusinessAccount[],
  matcher: { id?: string; zawiraId?: string; legalName?: string },
  deltaUsd: number
): BusinessAccount[] {
  if (!deltaUsd) return accounts;
  return accounts.map((acct) => {
    const matched =
      (matcher.id && acct.id === matcher.id) ||
      (matcher.zawiraId && acct.zawiraId === matcher.zawiraId) ||
      (matcher.legalName && acct.legalName.toLowerCase() === matcher.legalName.toLowerCase());
    if (!matched) return acct;
    return {
      ...acct,
      walletBalanceUsd: Math.max(0, round2(acct.walletBalanceUsd + deltaUsd)),
    };
  });
}

async function invokeArcConnectWallet(): Promise<{ ok: boolean; message: string }> {
  const svc = arcEscrowService as unknown as Record<string, (() => Promise<unknown>) | undefined>;
  const fn = svc.connectBrowserWallet ?? svc.connectWallet;
  if (!fn) {
    return { ok: false, message: 'Wallet connector unavailable; staying in Simulated Fallback Mode.' };
  }
  try {
    const res = await fn.call(arcEscrowService);
    if (res && typeof res === 'object' && 'ok' in res) {
      const r = res as { ok: boolean; message?: string };
      return {
        ok: r.ok,
        message: r.message ?? (r.ok ? 'Connected to Arc Testnet.' : 'Wallet connection declined.'),
      };
    }
    return { ok: true, message: 'Connected to Arc Testnet wallet.' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Wallet connection failed.';
    return { ok: false, message: msg };
  }
}

export interface QuoteDraftFromLanding {
  principalUsd: number;
  corridor: CorridorCode;
  mode: TradeMode;
  channel: AcquisitionChannel;
}

export interface ActionFeedback {
  ok: boolean;
  message: string;
  orderId?: string;
}

export interface CreateOrderInput {
  invoiceNumber: string;
  cargoDescription: string;
  mode: TradeMode;
  incoterm: Incoterm;
  channel: AcquisitionChannel;
  corridor: CorridorCode;
  principalUsd: number;
  supplierCompany: string;
  supplierCity: string;
  supplierBankRef: string;
  consolidatorName: string;
  consolidatorHub: string;
  inspectionWindowHours: number;
  fundingRail: FundingRail;
  counterpartyType?: CounterpartyType;
  networkBusinessId?: string;
  networkHandle?: string;
  originationChannel?: OriginationChannel;
  originatingPartnerId?: string;
  originatingPartnerName?: string;
  verifyingPartnerId?: string;
  verifyingPartnerName?: string;
  partnerTagId?: string;
  hsCode?: string;
  cartonCount?: number;
}

export interface GatekeeperActionOptions {
  demoSimulation?: boolean;
}

interface ZawiraStoreState {
  // Auth, Multi-Business & Tier B Logistics Gatekeeper Registry
  authSession: AuthSession;
  businessAccounts: BusinessAccount[];
  logisticsAccounts: LogisticsAccount[];
  walletTopUps: WalletTopUpRecord[];
  partnerKybReferrals: PartnerKybReferral[];

  // Core Operational State
  activeRole: ActorRole;
  supplierLanguage: SupplierLanguage;
  virtualTimeOffsetMs: number;
  kybProfile: CorporateKybProfile;
  orders: TradeOrder[];
  selectedOrderId: string;
  journals: JournalEntry[];
  notifications: NotificationItem[];
  warRoomTickets: WarRoomTicket[];
  sanctionedOrderIds: Record<string, boolean>;
  quoteDraft: QuoteDraftFromLanding;

  // Onchain & UI Runtime
  signerMode: SignerMode;
  walletAddress: string;
  demoUsdcBalanceUsd: number;
  isOnchainBusy: boolean;
  lastBannerMessage: string | null;
  showArchitectureLabels: boolean;

  // Auth & Account Actions
  getCurrentBusiness: () => BusinessAccount | null;
  getCurrentLogistics: () => LogisticsAccount | null;
  login: (email: string, password: string) => AuthActionResult;
  quickLoginBusiness: (businessId: string) => AuthActionResult;
  quickLoginLogistics: (logisticsId: string) => AuthActionResult;
  quickLoginAdmin: () => AuthActionResult;
  logout: () => void;
  registerBusiness: (input: RegisterBusinessInput) => AuthActionResult;
  registerLogistics: (input: RegisterLogisticsInput) => AuthActionResult;
  topUpZawiraWallet: (params: {
    amountUsd: number;
    bankName: PartnerTrustBank;
    rail: WalletFundingRail;
    simulateFlaggedSender?: boolean;
  }) => Promise<ActionFeedback & { record?: WalletTopUpRecord }>;

  // General Store Actions
  getNowMs: () => number;
  setActiveRole: (role: ActorRole) => void;
  setSupplierLanguage: (lang: SupplierLanguage) => void;
  setSelectedOrderId: (id: string) => void;
  setQuoteDraft: (draft: QuoteDraftFromLanding) => void;
  updateKybProfile: (patch: Partial<CorporateKybProfile>) => void;
  setBannerMessage: (msg: string | null) => void;
  setShowArchitectureLabels: (show: boolean) => void;
  referPartnerImporterKyb: (input: {
    partnerId: string;
    companyName: string;
    kraPin: string;
    cr12Ref: string;
    directorContact: string;
  }) => ActionFeedback;
  simulatePartnerKybInstantClear: (referralId: string) => ActionFeedback;
  completeBusinessKybTier2: (
    businessId: string,
    details?: { registrationNumber?: string; taxId?: string }
  ) => ActionFeedback;

  connectWallet: () => Promise<ActionFeedback>;
  switchToSimulatedMode: () => void;
  refreshDemoUsdcBalance: () => Promise<void>;
  mintDemoUsdc: (amountUsd?: number) => Promise<ActionFeedback>;
  fastForwardTime: (deltaMs: number, label: string) => Promise<ActionFeedback>;
  resetDemo: () => void;
  toggleOrderSanctionFlag: (orderId: string, flagged: boolean) => void;

  createOrder: (input: CreateOrderInput) => Promise<ActionFeedback>;
  approveMakerChecker: (orderId: string, checkerName?: string) => ActionFeedback;
  setOrderFundingRail: (orderId: string, rail: FundingRail) => void;
  fundOrder: (orderId: string, opts?: { simulateBankFailure?: boolean }) => Promise<ActionFeedback>;
  cancelOrder: (orderId: string, reason?: string) => Promise<ActionFeedback>;

  submitOriginAttestation: (
    orderId: string,
    input: {
      fileName: string;
      mimeType: string;
      locationLabel: string;
      geoCoordinates: string;
      notes: string;
      checklistConfirmed: boolean;
    },
    opts?: GatekeeperActionOptions
  ) => Promise<ActionFeedback>;
  extendCustomsHold: (
    orderId: string,
    noticeRef: string,
    opts?: GatekeeperActionOptions
  ) => Promise<ActionFeedback>;
  submitArrivalAttestation: (
    orderId: string,
    input: {
      fileName: string;
      mimeType: string;
      locationLabel: string;
      geoCoordinates: string;
      notes: string;
    },
    opts?: GatekeeperActionOptions
  ) => Promise<ActionFeedback>;
  confirmDeliveryAndRelease: (orderId: string) => Promise<ActionFeedback>;
  claimTimeoutRefund: (orderId: string) => Promise<ActionFeedback>;

  raiseDispute: (
    orderId: string,
    reason: string,
    initialFileName: string,
    initialMimeType: string
  ) => Promise<ActionFeedback>;
  submitDisputeEvidence: (
    orderId: string,
    input: { fileName: string; mimeType: string; description: string }
  ) => Promise<ActionFeedback>;
  signDisputeRuling: (
    orderId: string,
    keyRole: 'BUYER' | 'SELLER' | 'ARBITRATOR',
    outcome: Exclude<DisputeOutcome, 'NONE'>,
    sellerBps: number
  ) => Promise<ActionFeedback>;
  quarantineOrder: (orderId: string, reason: string) => Promise<ActionFeedback>;
  resolveQuarantine: (
    orderId: string,
    destination: 'BUYER' | 'SELLER',
    regulatoryOrderRef: string
  ) => Promise<ActionFeedback>;
  raiseWarRoomTicket: (subject: string, orderRef?: string) => void;
}

const initialSeed = createInitialSeedData(Date.now());
const initialWallet = arcEscrowService.getStatus();

const roleLabel = (r: ActorRole) =>
  ({
    ACCOUNTANT: 'Grace Njeri (Accountant — Maker)',
    CFO: 'Wanjiku Mwangi (CFO — Checker)',
    CONSOLIDATOR: 'Chen Wei (Baiyun Consolidation Hub)',
    CLEARING_AGENT: 'Hassan Juma (Kilindini Maritime Clearing)',
    SUPPLIER: 'Li Ming (Overseas Supplier)',
    ARBITRATOR: 'Winstar O. (Zawira Compliance Arbitrator — Key 3)',
  })[r];

export const useZawiraStore = create<ZawiraStoreState>()(
  persist(
    (set, get) => ({
      authSession: null,
      businessAccounts: SEED_BUSINESS_ACCOUNTS,
      logisticsAccounts: SEED_LOGISTICS_ACCOUNTS,
      walletTopUps: [],
      partnerKybReferrals: SEED_PARTNER_KYB_REFERRALS,

      activeRole: 'CFO',
      supplierLanguage: 'zh',
      virtualTimeOffsetMs: 0,
      kybProfile: DEFAULT_KYB_PROFILE,
      orders: initialSeed.orders,
      selectedOrderId: initialSeed.orders[0].id,
      journals: initialSeed.journals,
      notifications: initialSeed.notifications,
      warRoomTickets: [],
      sanctionedOrderIds: {},
      showArchitectureLabels: false,
      quoteDraft: {
        principalUsd: 50_000,
        corridor: 'KE_CN',
        mode: 'MODE_2_ESCROW',
        channel: 'DIRECT',
      },

      signerMode: initialWallet.mode,
      walletAddress: initialWallet.address,
      demoUsdcBalanceUsd: 125_000,
      isOnchainBusy: false,
      lastBannerMessage: null,

      getCurrentBusiness: () => {
        const s = get();
        const session = s.authSession;
        if (session?.kind !== 'BUSINESS') return null;
        return s.businessAccounts.find((b) => b.id === session.businessId) ?? null;
      },

      getCurrentLogistics: () => {
        const s = get();
        const session = s.authSession;
        if (session?.kind !== 'LOGISTICS') return null;
        return s.logisticsAccounts.find((l) => l.id === session.logisticsId) ?? null;
      },

      login: (email, password) => {
        const normalized = email.trim().toLowerCase();
        if (!normalized || !password) {
          return { ok: false, error: 'Enter both your work email and password.' };
        }

        // 1. Check Zawira Admin
        if (normalized === ADMIN_ACCOUNT.email.toLowerCase()) {
          if (password !== ADMIN_ACCOUNT.password) {
            return { ok: false, error: 'Invalid Zawira Admin credentials.' };
          }
          set({
            authSession: {
              kind: 'ADMIN',
              email: ADMIN_ACCOUNT.email,
              displayName: ADMIN_ACCOUNT.displayName,
              title: ADMIN_ACCOUNT.title,
              signedInAt: new Date(get().getNowMs()).toISOString(),
            },
            activeRole: 'ARBITRATOR',
            lastBannerMessage: `Signed in as ${ADMIN_ACCOUNT.displayName} (Zawira Admin Console).`,
          });
          return { ok: true, redirectTo: '/admin' };
        }

        // 2. Check Tier A Corporate Business Accounts
        const biz = get().businessAccounts.find(
          (b) => b.email.toLowerCase() === normalized && b.password === password
        );
        if (biz) {
          set((st) => ({
            authSession: {
              kind: 'BUSINESS',
              businessId: biz.id,
              email: biz.email,
              displayName: biz.legalName,
              signedInAt: new Date(st.getNowMs()).toISOString(),
            },
            activeRole: 'CFO',
            kybProfile: toCorporateKybProfile(biz, st.kybProfile),
            lastBannerMessage: `Signed in as ${biz.legalName} (${biz.zawiraId}).`,
          }));
          return { ok: true, redirectTo: '/app/dashboard', businessId: biz.id };
        }

        // 3. Check Tier B Logistics Gatekeeper Accounts
        const log = get().logisticsAccounts.find(
          (l) => l.email.toLowerCase() === normalized && l.password === password
        );
        if (log) {
          set((st) => ({
            authSession: {
              kind: 'LOGISTICS',
              logisticsId: log.id,
              gatekeeperId: log.gatekeeperId,
              roleKind: log.roleKind,
              hub: log.hub,
              email: log.email,
              displayName: log.companyName,
              signedInAt: new Date(st.getNowMs()).toISOString(),
            },
            activeRole: log.roleKind,
            lastBannerMessage: `Signed in as Tier B Gatekeeper: ${log.companyName} (${log.gatekeeperId}).`,
          }));
          return {
            ok: true,
            redirectTo: '/consolidator',
            logisticsId: log.id,
            gatekeeperId: log.gatekeeperId,
          };
        }

        return {
          ok: false,
          error: 'Invalid credentials. Use a demo quick-login card or register a new corporate/logistics account.',
        };
      },

      quickLoginBusiness: (businessId) => {
        const biz = get().businessAccounts.find((b) => b.id === businessId);
        if (!biz) return { ok: false, error: 'Demo business account not found.' };
        return get().login(biz.email, biz.password);
      },

      quickLoginLogistics: (logisticsId) => {
        const log = get().logisticsAccounts.find((l) => l.id === logisticsId);
        if (!log) return { ok: false, error: 'Demo logistics gatekeeper account not found.' };
        return get().login(log.email, log.password);
      },

      quickLoginAdmin: () => get().login(ADMIN_ACCOUNT.email, ADMIN_ACCOUNT.password),

      logout: () => {
        set({
          authSession: null,
          lastBannerMessage: 'Signed out cleanly.',
        });
      },

      registerBusiness: (input) => {
        const legalName = input.legalName.trim();
        const email = input.email.trim().toLowerCase();
        const registrationNumber = input.registrationNumber.trim();
        const taxId = input.taxId.trim();

        if (!legalName || !registrationNumber || !taxId || !email || !input.password) {
          return { ok: false, error: 'Complete all corporate KYB and login fields.' };
        }
        if (!input.uboConfirmed) {
          return {
            ok: false,
            error: 'You must confirm UBO (>= 20% shareholding) verification to open a B2B account.',
          };
        }
        const exists =
          email === ADMIN_ACCOUNT.email.toLowerCase() ||
          get().businessAccounts.some((b) => b.email.toLowerCase() === email) ||
          get().logisticsAccounts.some((l) => l.email.toLowerCase() === email);
        if (exists) {
          return { ok: false, error: 'An account with that work email already exists. Please sign in.' };
        }

        const meta = COUNTRY_PROVISIONING_META[input.country];
        const digits = String(Math.floor(100_000 + Math.random() * 899_999));
        const baseSlug =
          legalName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '')
            .slice(0, 14) || 'business';
        const slugTaken = get().businessAccounts.some((b) => b.handle === `@${baseSlug}`);
        const handle = slugTaken ? `@${baseSlug}${digits.slice(0, 2)}` : `@${baseSlug}`;

        const nowIso = new Date(get().getNowMs()).toISOString();
        const originPartner = getPartnerById(input.originatingPartnerId);
        const preClearedReferral = get().partnerKybReferrals.find(
          (r) =>
            r.status === 'KYB_TIER_2_CLEARED' &&
            (r.kraPin.toUpperCase() === taxId.toUpperCase() ||
              r.companyName.toLowerCase() === legalName.toLowerCase())
        );
        const resolvedKybTier: 1 | 2 | 3 =
          preClearedReferral
            ? 2
            : input.kybTierOverride ?? (input.uboConfirmed ? 2 : 1);
        const effectiveOriginPartnerId =
          preClearedReferral?.partnerId ?? originPartner?.partnerId ?? input.originatingPartnerId;
        const effectiveOriginPartnerName =
          preClearedReferral?.partnerName ??
          originPartner?.legalName ??
          input.originatingPartnerName;
        const effectiveTagId =
          preClearedReferral?.importerTagId ??
          input.partnerTagId ??
          (effectiveOriginPartnerId
            ? `TAG-${effectiveOriginPartnerId.replace(/[^0-9]/g, '').slice(0, 4)}-${digits.slice(-2)}`
            : undefined);

        const newBiz: BusinessAccount = {
          id: `biz-${digits}`,
          zawiraId: `ZWR-${meta.code}-${digits}`,
          handle,
          legalName,
          country: input.country,
          countryCode: meta.code,
          registrationNumber,
          taxId,
          email,
          password: input.password,
          contactName: input.contactName?.trim() || 'Corporate Treasury Admin',
          viban: `${meta.vibanPrefix}-ZWR-${digits}`,
          bankName: meta.defaultBank,
          kybTier: resolvedKybTier,
          walletBalanceUsd: 0,
          uboConfirmed: resolvedKybTier >= 2,
          passkeyBound: input.passkeyBound,
          corridorRole:
            input.country === 'Kenya' || input.country === 'Uganda' ? 'IMPORTER' : 'PARTNER',
          originatingPartnerId: effectiveOriginPartnerId,
          originatingPartnerName: effectiveOriginPartnerName,
          partnerTagId: effectiveTagId,
          createdAt: nowIso,
        };

        set((st) => ({
          businessAccounts: [...st.businessAccounts, newBiz],
          authSession: {
            kind: 'BUSINESS',
            businessId: newBiz.id,
            email: newBiz.email,
            displayName: newBiz.legalName,
            signedInAt: nowIso,
          },
          activeRole: 'CFO',
          kybProfile: toCorporateKybProfile(newBiz, st.kybProfile),
          lastBannerMessage: `Corporate account provisioned: ${newBiz.zawiraId} (${newBiz.viban}). Ready to fund.`,
          notifications: [
            {
              id: `n-${Date.now()}`,
              title: 'Corporate Account & 1st-Name vIBAN Provisioned',
              message: `${newBiz.legalName} assigned ${newBiz.zawiraId} and vIBAN ${newBiz.viban} (${newBiz.bankName}). Live in Zawira Network directory.`,
              severity: 'success',
              timestamp: nowIso,
            },
            ...st.notifications,
          ],
        }));

        return { ok: true, redirectTo: '/app/dashboard', businessId: newBiz.id };
      },

      registerLogistics: (input) => {
        const companyName = input.companyName.trim();
        const licenseNumber = input.licenseNumber.trim();
        const payoutBankDetails = input.payoutBankDetails.trim();
        const email = input.email.trim().toLowerCase();

        if (!companyName || !licenseNumber || !payoutBankDetails || !email || !input.password) {
          return { ok: false, error: 'Complete all logistics license, bank payout, and login fields.' };
        }
        if (!input.partnerAgreementSigned) {
          return {
            ok: false,
            error:
              'You must sign the Tier B Partner Verification Agreement (100% Raw PDF Ban & SHA-256 Attestation SLA).',
          };
        }
        const exists =
          email === ADMIN_ACCOUNT.email.toLowerCase() ||
          get().businessAccounts.some((b) => b.email.toLowerCase() === email) ||
          get().logisticsAccounts.some((l) => l.email.toLowerCase() === email);
        if (exists) {
          return { ok: false, error: 'An account with that work email already exists. Please sign in.' };
        }

        const digits = String(Math.floor(100_000 + Math.random() * 899_999));
        const gatekeeperId = `ZWR-LOG-${digits}`;
        const roleKind =
          input.hub === 'Guangzhou/Yiwu Warehouse' ? 'CONSOLIDATOR' : 'CLEARING_AGENT';
        const nowIso = new Date(get().getNowMs()).toISOString();

        const newLog: LogisticsAccount = {
          id: `log-${digits}`,
          gatekeeperId,
          companyName,
          hub: input.hub,
          roleKind,
          licenseNumber,
          payoutBankDetails,
          email,
          password: input.password,
          contactName:
            input.contactName?.trim() ||
            (roleKind === 'CONSOLIDATOR' ? 'Origin Verification Lead' : 'Port Clearing Officer'),
          kybTier: 2,
          revShareBps: 25,
          partnerAgreementSigned: true,
          createdAt: nowIso,
        };

        set((st) => ({
          logisticsAccounts: [...st.logisticsAccounts, newLog],
          authSession: {
            kind: 'LOGISTICS',
            logisticsId: newLog.id,
            gatekeeperId: newLog.gatekeeperId,
            roleKind: newLog.roleKind,
            hub: newLog.hub,
            email: newLog.email,
            displayName: newLog.companyName,
            signedInAt: nowIso,
          },
          activeRole: newLog.roleKind,
          lastBannerMessage: `Tier B Logistics Gatekeeper provisioned: ${newLog.companyName} (${newLog.gatekeeperId}).`,
          notifications: [
            {
              id: `n-${Date.now()}`,
              title: 'Tier B Logistics Gatekeeper Verified',
              message: `${newLog.companyName} issued Gatekeeper ID ${newLog.gatekeeperId} (${newLog.hub}) with 0.25% embedded revenue-share enabled.`,
              severity: 'success',
              timestamp: nowIso,
            },
            ...st.notifications,
          ],
        }));

        return {
          ok: true,
          redirectTo: '/consolidator',
          logisticsId: newLog.id,
          gatekeeperId: newLog.gatekeeperId,
        };
      },

      topUpZawiraWallet: async ({ amountUsd, bankName, rail, simulateFlaggedSender }) => {
        const s = get();
        const activeBiz =
          s.getCurrentBusiness() ??
          s.businessAccounts.find((b) => b.id === 'biz-savannah') ??
          s.businessAccounts[0];

        if (!activeBiz) {
          return { ok: false, message: 'Sign in to a corporate business account to add funds.' };
        }
        const amtCheck = validateFinancialAmount(amountUsd, { label: 'Deposit amount' });
        if (!amtCheck.ok) {
          return { ok: false, message: amtCheck.message! };
        }
        amountUsd = amtCheck.amount;

        const amountKes = round2(amountUsd * REF_KES_PER_USD);
        if (rail === 'MPESA_DARAJA' && amountKes > DARAJA_SINGLE_TX_CAP_KES) {
          return {
            ok: false,
            message: `M-Pesa Daraja 3.0 cap exceeded: KES ${amountKes.toLocaleString()} > KES ${DARAJA_SINGLE_TX_CAP_KES.toLocaleString()}/tx limit. Use Corporate RTGS / PesaLink for trade principal.`,
          };
        }

        const nowIso = new Date(s.getNowMs()).toISOString();
        const topUpId = `TOP-${Math.floor(100_000 + Math.random() * 899_999)}`;

        if (simulateFlaggedSender) {
          const blockedRecord: WalletTopUpRecord = {
            id: topUpId,
            businessId: activeBiz.id,
            zawiraId: activeBiz.zawiraId,
            amountUsd: round2(amountUsd),
            amountKes,
            bankName,
            rail,
            vibanReference: activeBiz.viban,
            trmRiskScore: 94,
            txHash: null,
            executionMode: 'SIMULATED',
            status: 'BLOCKED_TRM',
            note: 'TRM Labs Sanctions / High-Risk Counterparty Block (Risk Score 94/100). $0.00 credited.',
            createdAt: nowIso,
          };

          set((st) => ({
            walletTopUps: [blockedRecord, ...st.walletTopUps],
            lastBannerMessage: `TRM Labs Compliance Block (${topUpId}): High-risk sender blocked (Risk 94/100). $0.00 credited.`,
            notifications: [
              {
                id: `n-${Date.now()}`,
                title: 'Inbound Wire Blocked by TRM Labs',
                message: `${topUpId}: Deposit of $${amountUsd.toLocaleString()} flagged (Risk Score 94/100). Funds held at ${bankName}; $0.00 credited.`,
                severity: 'error',
                timestamp: nowIso,
              },
              ...st.notifications,
            ],
          }));

          return {
            ok: false,
            message: `TRM Labs Compliance Block (Risk Score 94/100): Flagged sender rejected before minting. $0.00 credited.`,
            record: blockedRecord,
          };
        }

        set({ isOnchainBusy: true });
        const mintRes = await arcEscrowService.mintDemoUsdc(round2(amountUsd));
        const txHash =
          mintRes.tx?.txHash ??
          `0x${Array.from({ length: 64 }, (_, i) => ((i * 7 + Date.now()) % 16).toString(16)).join('')}`;
        const executionMode: 'ONCHAIN' | 'SIMULATED' = mintRes.liveSucceeded ? 'ONCHAIN' : 'SIMULATED';

        const journal = createWalletTopUpJournal({
          topUpId,
          bankName,
          vibanRef: activeBiz.viban,
          amountUsd: round2(amountUsd),
          txHash,
          timestamp: nowIso,
        });

        const record: WalletTopUpRecord = {
          id: topUpId,
          businessId: activeBiz.id,
          zawiraId: activeBiz.zawiraId,
          amountUsd: round2(amountUsd),
          amountKes,
          bankName,
          rail,
          vibanReference: activeBiz.viban,
          trmRiskScore: 2,
          txHash,
          executionMode,
          status: 'CREDITED',
          note:
            executionMode === 'ONCHAIN'
              ? '1:1 MockSettlementUSDC (zUSDC) minted live on Arc Testnet (0.00% deposit fee).'
              : '1:1 Digital Dollar credited via Simulated Arc Testnet Mint (0.00% deposit fee).',
          createdAt: nowIso,
        };

        set((st) => ({
          isOnchainBusy: false,
          businessAccounts: adjustBusinessWallet(
            st.businessAccounts,
            { id: activeBiz.id },
            round2(amountUsd)
          ),
          demoUsdcBalanceUsd: round2(st.demoUsdcBalanceUsd + amountUsd),
          walletTopUps: [record, ...st.walletTopUps],
          journals: [journal, ...st.journals],
          lastBannerMessage: `Credited $${round2(amountUsd).toLocaleString()} to ${activeBiz.legalName} Zawira Wallet (${topUpId}).`,
          notifications: [
            {
              id: `n-${Date.now()}`,
              title: 'Zawira Wallet Credited 1:1',
              message: `${topUpId}: $${round2(amountUsd).toLocaleString()} (KES ${amountKes.toLocaleString()}) cleared via ${bankName} -> TRM Clean (2/100) -> 0.00% deposit fee.`,
              severity: 'success',
              timestamp: nowIso,
            },
            ...st.notifications,
          ],
        }));

        return {
          ok: true,
          message: `Credited $${round2(amountUsd).toLocaleString()} to your Zawira Wallet (1:1 USDC, 0.00% deposit fee).`,
          record,
        };
      },

      getNowMs: () => Date.now() + get().virtualTimeOffsetMs,
      setActiveRole: (activeRole) => set({ activeRole }),
      setSupplierLanguage: (supplierLanguage) => set({ supplierLanguage }),
      setSelectedOrderId: (selectedOrderId) => set({ selectedOrderId }),
      setQuoteDraft: (quoteDraft) => set({ quoteDraft }),
      updateKybProfile: (patch) =>
        set((s) => ({ kybProfile: { ...s.kybProfile, ...patch } })),
      setBannerMessage: (lastBannerMessage) => set({ lastBannerMessage }),

      connectWallet: async () => {
        set({ isOnchainBusy: true });
        const res = await invokeArcConnectWallet();
        const st = arcEscrowService.getStatus();
        const bal = res.ok ? await arcEscrowService.fetchDemoUsdcBalance() : get().demoUsdcBalanceUsd;
        set({
          signerMode: st.mode,
          walletAddress: st.address,
          demoUsdcBalanceUsd: bal,
          isOnchainBusy: false,
          lastBannerMessage: res.message,
        });
        return { ok: res.ok, message: res.message };
      },

      switchToSimulatedMode: () => {
        arcEscrowService.setSimulatedMode();
        const st = arcEscrowService.getStatus();
        set({
          signerMode: st.mode,
          walletAddress: st.address,
          lastBannerMessage: 'Switched to Simulated Fallback Mode (zero MetaMask prompts).',
        });
      },

      refreshDemoUsdcBalance: async () => {
        const bal = await arcEscrowService.fetchDemoUsdcBalance();
        set({ demoUsdcBalanceUsd: bal });
      },

      mintDemoUsdc: async (amountUsd = 100_000) => {
        set({ isOnchainBusy: true });
        const res = await arcEscrowService.mintDemoUsdc(amountUsd);
        const bal = res.liveSucceeded
          ? await arcEscrowService.fetchDemoUsdcBalance()
          : get().demoUsdcBalanceUsd + amountUsd;
        const msg = res.liveSucceeded
          ? `Minted $${amountUsd.toLocaleString()} MockSettlementUSDC (zUSDC) live on Arc Testnet!`
          : `Minted $${amountUsd.toLocaleString()} Demo zUSDC (Simulated Mode — Arc Testnet contract ready).`;
        set((s) => ({
          demoUsdcBalanceUsd: bal,
          isOnchainBusy: false,
          lastBannerMessage: msg,
          notifications: [
            {
              id: `n-${Date.now()}`,
              title: 'Demo zUSDC Minted',
              message: msg,
              severity: 'success',
              timestamp: new Date(s.getNowMs()).toISOString(),
            },
            ...s.notifications,
          ],
        }));
        return { ok: true, message: msg };
      },

      fastForwardTime: async (deltaMs, label) => {
        const nextOffset = get().virtualTimeOffsetMs + deltaMs;
        const active = get().orders.find((o) => o.id === get().selectedOrderId);
        if (active?.onchainTradeId && get().signerMode !== 'SIMULATED_FALLBACK') {
          await arcEscrowService.demoAdvanceTimeOnchain(
            active.onchainTradeId,
            Math.round(deltaMs / 1000)
          );
        }

        const newNowMs = Date.now() + nextOffset;
        set((s) => ({
          virtualTimeOffsetMs: nextOffset,
          lastBannerMessage: `Demo clock fast-forwarded ${label}.`,
          notifications: [
            {
              id: `n-${Date.now()}`,
              title: `Time Fast-Forward (${label})`,
              message: `Virtual clock advanced by ${label}. Deadlines updated immediately.`,
              severity: 'info',
              timestamp: new Date(newNowMs).toISOString(),
            },
            ...s.notifications,
          ],
        }));

        // Automatically release uncontested INSPECTION_WINDOW orders whose 48-72h timer just expired
        // (DISPUTED_MULTISIG orders have timersFrozen = true and are never touched)
        const expiredInspectionOrders = get().orders.filter(
          (o) =>
            o.state === TradeState.INSPECTION_WINDOW &&
            !o.timersFrozen &&
            Boolean(o.inspectionDeadlineMs) &&
            newNowMs >= (o.inspectionDeadlineMs as number)
        );

        const autoReleasedRefs: string[] = [];
        for (const expOrder of expiredInspectionOrders) {
          const res = await get().confirmDeliveryAndRelease(expOrder.id);
          if (res.ok) {
            autoReleasedRefs.push(expOrder.orderRef);
          }
        }

        if (autoReleasedRefs.length > 0) {
          const summary = `Fast-forwarded ${label} — auto-released uncontested inspection window: ${autoReleasedRefs.join(', ')} -> SETTLED_RELEASED ($0.00 variance).`;
          set({ lastBannerMessage: summary });
          return { ok: true, message: summary };
        }

        return { ok: true, message: `Fast-forwarded ${label}.` };
      },

      resetDemo: () => {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(STORAGE_KEY);
        }
        const fresh = createInitialSeedData(Date.now());
        const current = get().authSession;
        const keepSession =
          current?.kind === 'ADMIN' ||
          (current?.kind === 'BUSINESS' &&
            SEED_BUSINESS_ACCOUNTS.some((b) => b.id === current.businessId)) ||
          (current?.kind === 'LOGISTICS' &&
            SEED_LOGISTICS_ACCOUNTS.some((l) => l.id === current.logisticsId))
            ? current
            : null;
        const activeSeedBiz =
          keepSession?.kind === 'BUSINESS'
            ? SEED_BUSINESS_ACCOUNTS.find((b) => b.id === keepSession.businessId)
            : null;

        set({
          authSession: keepSession,
          businessAccounts: SEED_BUSINESS_ACCOUNTS,
          logisticsAccounts: SEED_LOGISTICS_ACCOUNTS,
          walletTopUps: [],
      partnerKybReferrals: SEED_PARTNER_KYB_REFERRALS,
          virtualTimeOffsetMs: 0,
          kybProfile: activeSeedBiz
            ? toCorporateKybProfile(activeSeedBiz, DEFAULT_KYB_PROFILE)
            : DEFAULT_KYB_PROFILE,
          orders: fresh.orders,
          selectedOrderId: fresh.orders[0].id,
          journals: fresh.journals,
          notifications: fresh.notifications,
          warRoomTickets: [],
          sanctionedOrderIds: {},
          demoUsdcBalanceUsd: 125_000,
          showArchitectureLabels: false,
          lastBannerMessage: 'Demo reset to clean Phase 1 baseline ($0.00 ledger variance).',
        });
      },

      toggleOrderSanctionFlag: (orderId, flagged) =>
        set((s) => ({
          sanctionedOrderIds: { ...s.sanctionedOrderIds, [orderId]: flagged },
          lastBannerMessage: flagged
            ? 'TOCTOU TRM Labs Alert Armed: Next release/refund on this order triggers QUARANTINED_COMPLIANCE.'
            : 'TOCTOU alert cleared for order.',
        })),

      createOrder: async (input) => {
        const s = get();
        const currentBiz = s.getCurrentBusiness();
        const effectiveKybTier = currentBiz ? Math.min(2, currentBiz.kybTier) : s.kybProfile.kybTier;
        const kyb = validateKybGate(effectiveKybTier);
        if (!kyb.ok) return { ok: false, message: kyb.message! };

        const principalCheck = validateFinancialAmount(input.principalUsd, {
          label: 'Order principal',
        });
        if (!principalCheck.ok) {
          return { ok: false, message: principalCheck.message! };
        }
        input = { ...input, principalUsd: principalCheck.amount };

        const basePricing = calculateTradePricing({
          principalUsd: input.principalUsd,
          mode: input.mode,
          channel: input.channel,
          corridor: input.corridor,
        });

        const isClosedLoop = input.counterpartyType === 'ZAWIRA_NETWORK';
        const fxFeeUsd = isClosedLoop ? 0 : basePricing.fxFeeUsd;
        const escrowFeeUsd = isClosedLoop
          ? input.mode === 'MODE_2_ESCROW'
            ? round2(input.principalUsd * 0.005)
            : 0
          : basePricing.escrowFeeUsd;
        const blendedFeeUsd = round2(fxFeeUsd + escrowFeeUsd);
        const kraExciseUsd = isClosedLoop ? round2(blendedFeeUsd * 0.1) : basePricing.kraExciseUsd;
        const kraVatUsd = isClosedLoop
          ? round2((blendedFeeUsd + kraExciseUsd) * 0.16)
          : basePricing.kraVatUsd;
        const totalTaxUsd = round2(kraExciseUsd + kraVatUsd);
        const consolidatorRevShareBps = isClosedLoop ? 0 : basePricing.consolidatorRevShareBps;
        const consolidatorRevShareUsd = isClosedLoop ? 0 : basePricing.consolidatorRevShareUsd;
        const totalBuyerKesExclTax = round2(
          (input.principalUsd + blendedFeeUsd) * basePricing.fxRateKesPerUsd
        );
        const totalBuyerKesInclTax = round2(
          (input.principalUsd + blendedFeeUsd + totalTaxUsd) * basePricing.fxRateKesPerUsd
        );

        const rail = validateFundingRail(input.fundingRail, totalBuyerKesInclTax);
        if (!rail.ok) return { ok: false, message: rail.message! };

        const nowMs = s.getNowMs();
        const rfq = generateMultiOtcRfq(input.corridor, nowMs);
        const seq = 846 + s.orders.length;
        const orderId = `ord-${seq}-${Date.now().toString().slice(-3)}`;
        const orderRef = `ZWR-2026-0${seq}`;
        const sellerAddr =
          input.corridor === 'KE_CN'
            ? DEMO_ACTOR_ADDRESSES.SUPPLIER_CHINA
            : DEMO_ACTOR_ADDRESSES.SUPPLIER_UAE;

        set({ isOnchainBusy: true });
        const onchain =
          input.mode === 'MODE_2_ESCROW'
            ? await arcEscrowService.createOrderOnchain({
                mode: input.mode,
                incoterm: input.incoterm,
                seller: sellerAddr,
                consolidator: DEMO_ACTOR_ADDRESSES.CONSOLIDATOR_GZ,
                clearingAgent: DEMO_ACTOR_ADDRESSES.CLEARING_AGENT_MBA,
                arbitrator: DEMO_ACTOR_ADDRESSES.ARBITRATOR_KEY3,
                principalUsd: basePricing.principalUsd,
                fxFeeUsd,
                escrowFeeUsd,
                inspectionWindowHours: input.inspectionWindowHours,
              })
            : null;

        const reqMC = basePricing.principalUsd > COMPLIANCE_LIMITS.MAKER_CHECKER_THRESHOLD_USD;
        const buyerCompanyName = currentBiz?.legalName ?? s.kybProfile.companyName;

        // Non-Circumvention Guardrail: NEVER overwrite an importer's permanent originatingPartnerId
        const permanentOriginPartnerId =
          currentBiz?.originatingPartnerId ?? input.originatingPartnerId;
        const permanentOriginPartner = getPartnerById(permanentOriginPartnerId);
        const verifyingPartner = getPartnerById(
          input.verifyingPartnerId ??
            (input.mode === 'MODE_2_ESCROW' ? input.originatingPartnerId : undefined)
        );
        const effectiveOriginPartnerId =
          permanentOriginPartner?.partnerId ?? permanentOriginPartnerId;
        const effectiveOriginPartnerName =
          permanentOriginPartner?.legalName ??
          currentBiz?.originatingPartnerName ??
          input.originatingPartnerName;

        const splitResult = computePartnerCommissionSplit({
          principalUsd: basePricing.principalUsd,
          mode: input.mode,
          originatingPartnerId: effectiveOriginPartnerId,
          verifyingPartnerId: verifyingPartner?.partnerId,
        });

        const hasPartnerAttribution = splitResult.payouts.length > 0;
        const effectiveChannel = isClosedLoop
          ? 'DIRECT'
          : hasPartnerAttribution && input.mode === 'MODE_2_ESCROW'
            ? 'EMBEDDED_CONSOLIDATOR'
            : input.channel;
        const effectiveRevShareBps =
          input.mode === 'MODE_2_ESCROW' && splitResult.totalBps > 0
            ? splitResult.totalBps
            : consolidatorRevShareBps;
        const effectiveRevShareUsd =
          input.mode === 'MODE_2_ESCROW' && splitResult.totalUsd > 0
            ? splitResult.totalUsd
            : consolidatorRevShareUsd;

        const newOrder: TradeOrder = {
          id: orderId,
          orderRef,
          onchainTradeId: onchain?.onchainTradeId ?? seq,
          invoiceNumber: input.invoiceNumber,
          cargoDescription: input.cargoDescription,
          mode: input.mode,
          incoterm: input.incoterm,
          channel: effectiveChannel,
          originationChannel:
            effectiveOriginPartnerId || verifyingPartner
              ? 'PARTNER_REFERRAL'
              : input.originationChannel ?? 'DIRECT',
          originatingPartnerId: effectiveOriginPartnerId,
          originatingPartnerName: effectiveOriginPartnerName,
          verifyingPartnerId: verifyingPartner?.partnerId,
          verifyingPartnerName: verifyingPartner?.legalName,
          partnerTagId:
            currentBiz?.partnerTagId ??
            input.partnerTagId ??
            (effectiveOriginPartnerId
              ? `TAG-${effectiveOriginPartnerId.replace(/[^0-9]/g, '').slice(0, 4)}-${String(seq).slice(-2)}`
              : undefined),
          partnerCommissionBps:
            splitResult.totalBps > 0 ? splitResult.totalBps : effectiveRevShareBps,
          partnerCommissionUsd:
            splitResult.totalUsd > 0 ? splitResult.totalUsd : effectiveRevShareUsd,
          partnerCommissionPayouts: splitResult.payouts,
          commissionSplitNote: splitResult.splitNote,
          hsCode: input.hsCode,
          cartonCount: input.cartonCount,
          idfUcrRef: `IDF-KE-2026-${String(seq).slice(-4)} / UCR-MBA-${String(seq).slice(-4)}`,
          buyerKraPin: currentBiz?.taxId ?? s.kybProfile.kraPin,
          corridor: input.corridor,
          payoutCurrency: basePricing.payoutCurrency,
          counterpartyType: input.counterpartyType ?? 'EXTERNAL_TRUST_LINK',
          networkBusinessId: input.networkBusinessId,
          networkHandle: input.networkHandle,
          state: TradeState.CREATED,
          createdAtMs: nowMs,
          inspectionWindowHours: input.inspectionWindowHours,
          customsExtensionsUsed: 0,
          timersFrozen: false,
          buyerCompany: buyerCompanyName,
          buyerAddress: s.kybProfile.walletAddress,
          supplierCompany: input.supplierCompany,
          supplierCity: input.supplierCity,
          supplierBankRef: input.supplierBankRef,
          supplierAddress: sellerAddr,
          consolidatorName:
            input.mode === 'MODE_2_ESCROW'
              ? input.consolidatorName
              : isClosedLoop
                ? 'Zawira Closed-Loop Network'
                : 'Not Required (Mode 1 Direct)',
          consolidatorHub:
            input.mode === 'MODE_2_ESCROW'
              ? input.consolidatorHub
              : isClosedLoop
                ? 'Instant Network Ledger'
                : 'Direct Settlement',
          consolidatorAddress: DEMO_ACTOR_ADDRESSES.CONSOLIDATOR_GZ,
          clearingAgentName: 'Kilindini Maritime Clearing Ltd',
          clearingAgentAddress: DEMO_ACTOR_ADDRESSES.CLEARING_AGENT_MBA,
          arbitratorAddress: DEMO_ACTOR_ADDRESSES.ARBITRATOR_KEY3,
          principalUsd: basePricing.principalUsd,
          fundedPrincipalUsd: 0,
          fxFeeUsd,
          escrowFeeUsd,
          blendedFeeUsd,
          kraExciseUsd,
          kraVatUsd,
          totalTaxUsd,
          consolidatorRevShareBps: effectiveRevShareBps,
          consolidatorRevShareUsd: effectiveRevShareUsd,
          fxRateKesPerUsd: basePricing.fxRateKesPerUsd,
          payoutRatePerUsd: basePricing.payoutRatePerUsd,
          totalBuyerKesExclTax,
          totalBuyerKesInclTax,
          supplierPayoutFiat: basePricing.supplierPayoutFiat,
          rfq,
          makerChecker: {
            required: reqMC,
            makerName: currentBiz ? `${currentBiz.contactName}` : roleLabel(s.activeRole),
            makerSubmittedAt: new Date(nowMs).toISOString(),
            passkeySigned: !reqMC,
            whatsappConfirmed: !reqMC,
            approvedAt: !reqMC ? new Date(nowMs).toISOString() : undefined,
          },
          fundingRail: input.fundingRail,
          compliance: {
            kybTierPassed: true,
            trmFundingStatus: 'PENDING',
            ivms101Required: basePricing.principalUsd >= COMPLIANCE_LIMITS.TRAVEL_RULE_THRESHOLD_USD,
            trmPreReleaseStatus: 'PENDING',
          },
          attestations: [],
          onchainTxs: onchain ? [onchain.tx] : [],
          history: [
            {
              id: `h-${Date.now()}`,
              from: null,
              to: TradeState.CREATED,
              actorRole: s.activeRole,
              actorName: roleLabel(s.activeRole),
              timestamp: new Date(nowMs).toISOString(),
              summary: isClosedLoop
                ? `Created Closed-Loop Zawira Network ${input.mode === 'MODE_2_ESCROW' ? 'Mode 2 Escrow (0.50%)' : 'Mode 1 Instant (0.00%)'} order (${orderRef}) -> ${input.supplierCompany} (${input.networkBusinessId}).`
                : `Created ${input.mode === 'MODE_2_ESCROW' ? 'Mode 2 Escrow' : 'Mode 1 Direct'} order (${orderRef}) with 15-min RFQ lock.`,
              txHash: onchain?.tx.txHash,
            },
          ],
        };

        set((st) => ({
          orders: [newOrder, ...st.orders],
          selectedOrderId: newOrder.id,
          isOnchainBusy: false,
          lastBannerMessage: `Order ${orderRef} created${isClosedLoop ? ' (Zawira Network Closed-Loop)' : ' with 15-min Multi-OTC RFQ lock'}.`,
        }));
        return { ok: true, message: `Order ${orderRef} created.`, orderId: newOrder.id };
      },

      approveMakerChecker: (orderId, checkerName) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };
        if (s.activeRole !== 'CFO') {
          return {
            ok: false,
            message: 'RBAC Guard: Only Importer CFO (Checker) can co-sign >$5,000 orders.',
          };
        }
        const currentBiz = s.getCurrentBusiness();
        const resolvedChecker = checkerName ?? currentBiz?.contactName ?? 'Wanjiku Mwangi (CFO)';
        const nowIso = new Date(s.getNowMs()).toISOString();
        set((st) => ({
          orders: st.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  makerChecker: {
                    ...o.makerChecker,
                    checkerName: resolvedChecker,
                    passkeySigned: true,
                    passkeyAssertionId: `WEBAUTHN-PK-${Math.floor(10000 + Math.random() * 89999)}`,
                    whatsappConfirmed: true,
                    whatsappHmacRef: `META-HMAC-SHA256-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
                    approvedAt: nowIso,
                  },
                }
              : o
          ),
          lastBannerMessage: `${order.orderRef} approved via CFO WebAuthn Passkey + WhatsApp HMAC-SHA256.`,
        }));
        return { ok: true, message: 'Maker-Checker 2-of-3 approval confirmed.' };
      },

      setOrderFundingRail: (orderId, fundingRail) =>
        set((s) => ({
          orders: s.orders.map((o) => (o.id === orderId ? { ...o, fundingRail } : o)),
        })),

      fundOrder: async (orderId, opts) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };

        const nowMs = s.getNowMs();
        const target =
          order.mode === 'MODE_1_DIRECT'
            ? TradeState.SETTLED_RELEASED
            : TradeState.FUNDED_IN_TRANSIT;
        const tGuard = canTransition(order.state, target, {
          mode: order.mode,
          incoterm: order.incoterm,
        });
        if (!tGuard.ok) return { ok: false, message: tGuard.message! };

        const currentBiz = s.getCurrentBusiness();
        const effectiveKybTier = currentBiz ? Math.min(2, currentBiz.kybTier) : s.kybProfile.kybTier;
        const fGuard = validateOrderFunding(order, nowMs, effectiveKybTier);
        if (!fGuard.ok) return { ok: false, message: fGuard.message! };

        const totalWalletDebitUsd = round2(
          order.principalUsd + order.blendedFeeUsd + order.totalTaxUsd
        );
        const payerBiz =
          s.businessAccounts.find(
            (b) => b.legalName.toLowerCase() === order.buyerCompany.toLowerCase()
          ) ?? currentBiz;

        if (order.fundingRail === 'ZAWIRA_BALANCE' && payerBiz) {
          if (payerBiz.walletBalanceUsd < totalWalletDebitUsd) {
            return {
              ok: false,
              message: `Insufficient Zawira Wallet balance ($${payerBiz.walletBalanceUsd.toLocaleString()} available vs $${totalWalletDebitUsd.toLocaleString()} required). Add funds first.`,
            };
          }
        }

        if (opts?.simulateBankFailure) {
          const msg =
            'NCBA RTGS Bank Webhook Rejected (RTGS-402 Invalid Reference). Order stays retryable in CREATED with $0.00 ledger movement.';
          set((st) => ({
            orders: st.orders.map((o) => (o.id === orderId ? { ...o, lastPaymentError: msg } : o)),
            lastBannerMessage: msg,
          }));
          return { ok: false, message: msg };
        }

        set({ isOnchainBusy: true });
        const ivms = await computeSha256Hex(`IVMS101|${order.orderRef}|${order.principalUsd}`);
        const onchain =
          order.mode === 'MODE_1_DIRECT'
            ? await arcEscrowService.settleDirectOnchain({
                seller: order.supplierAddress,
                principalUsd: order.principalUsd,
                fxFeeUsd: order.fxFeeUsd,
                ivms101Hash: ivms,
              })
            : await arcEscrowService.fundOrderOnchain({
                tradeId: order.onchainTradeId ?? 1,
                totalApprovalUsd: order.principalUsd + order.blendedFeeUsd,
                ivms101Hash: ivms,
                isPartialTopUp: order.state === TradeState.PARTIALLY_FUNDED,
              });

        const nowIso = new Date(nowMs).toISOString();
        const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';
        const updated: TradeOrder = {
          ...order,
          state: target,
          fundedAtMs: nowMs,
          fundedPrincipalUsd: order.principalUsd,
          lockExpirationMs:
            order.mode === 'MODE_2_ESCROW'
              ? nowMs + COMPLIANCE_LIMITS.DEFAULT_ESCROW_LOCK_DAYS * 86_400_000
              : undefined,
          bankReference:
            order.fundingRail === 'ZAWIRA_BALANCE'
              ? `ZWR-WALLET-${Math.floor(100000 + Math.random() * 899999)}`
              : `NCBA-${order.fundingRail}-${Math.floor(100000 + Math.random() * 899999)}`,
          lastPaymentError: undefined,
          compliance: {
            ...order.compliance,
            trmFundingStatus: 'CLEAR',
            trmFundingRiskScore: 3,
            ivms101Hash: ivms,
            notabeneTransferId: `NB-IVMS101-${Math.floor(100000 + Math.random() * 899999)}`,
            trmPreReleaseStatus: order.mode === 'MODE_1_DIRECT' ? 'CLEAR' : 'PENDING',
          },
          supplierPayoutSettledAt: order.mode === 'MODE_1_DIRECT' ? nowIso : undefined,
          onchainTxs: [...order.onchainTxs, onchain.tx],
          history: [
            ...order.history,
            {
              id: `h-${Date.now()}`,
              from: order.state,
              to: target,
              actorRole: s.activeRole,
              actorName: roleLabel(s.activeRole),
              timestamp: nowIso,
              summary:
                order.mode === 'MODE_1_DIRECT'
                  ? isClosedLoop
                    ? `Closed-Loop Mode 1 Instant Settlement -> credited $${order.principalUsd.toLocaleString()} directly to ${order.supplierCompany} (${order.networkBusinessId}) Zawira Wallet.`
                    : `Mode 1 atomic settleDirect() completed -> ${order.supplierPayoutFiat.toLocaleString()} ${order.payoutCurrency} settled.`
                  : `Funded via ${order.fundingRail}, TRM #1 + IVMS 101 clear, $${order.principalUsd.toLocaleString()} locked on Arc Testnet ($0 Client Yield).`,
              txHash: onchain.tx.txHash,
            },
          ],
        };

        const journal =
          order.mode === 'MODE_1_DIRECT'
            ? createMode1DirectSettlementJournal(updated, onchain.tx.txHash, nowIso)
            : createEscrowFundingJournal(updated, onchain.tx.txHash, nowIso);

        set((st) => {
          let nextAccounts = st.businessAccounts;
          if (order.fundingRail === 'ZAWIRA_BALANCE' && payerBiz) {
            nextAccounts = adjustBusinessWallet(
              nextAccounts,
              { id: payerBiz.id },
              -totalWalletDebitUsd
            );
          }
          if (order.mode === 'MODE_1_DIRECT' && isClosedLoop) {
            nextAccounts = adjustBusinessWallet(
              nextAccounts,
              { zawiraId: order.networkBusinessId, legalName: order.supplierCompany },
              order.principalUsd
            );
          }
          return {
            businessAccounts: nextAccounts,
            orders: st.orders.map((o) => (o.id === orderId ? updated : o)),
            journals: [journal, ...st.journals],
            isOnchainBusy: false,
            demoUsdcBalanceUsd: Math.max(0, st.demoUsdcBalanceUsd - order.principalUsd),
            lastBannerMessage:
              order.mode === 'MODE_1_DIRECT'
                ? isClosedLoop
                  ? `${order.orderRef} settled! Credited $${order.principalUsd.toLocaleString()} directly to ${order.supplierCompany} Zawira Wallet.`
                  : `${order.orderRef} settled via Mode 1 Direct!`
                : `${order.orderRef} locked on Arc Testnet ($0 Client Yield VASP Ring-Fenced).`,
          };
        });
        return { ok: true, message: 'Funding completed cleanly.' };
      },

      cancelOrder: async (orderId, reason = 'Cancelled prior to funding ($0 ledger movement).') => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };
        const guard = canTransition(order.state, TradeState.CANCELLED);
        if (!guard.ok) return { ok: false, message: guard.message! };

        set({ isOnchainBusy: true });
        const tx = await arcEscrowService.cancelOrderOnchain(order.onchainTradeId ?? 1);
        const nowIso = new Date(s.getNowMs()).toISOString();
        set((st) => ({
          isOnchainBusy: false,
          orders: st.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  state: TradeState.CANCELLED,
                  onchainTxs: [...o.onchainTxs, tx.tx],
                  history: [
                    ...o.history,
                    {
                      id: `h-${Date.now()}`,
                      from: o.state,
                      to: TradeState.CANCELLED,
                      actorRole: st.activeRole,
                      actorName: roleLabel(st.activeRole),
                      timestamp: nowIso,
                      summary: reason,
                      txHash: tx.tx.txHash,
                    },
                  ],
                }
              : o
          ),
          lastBannerMessage: `${order.orderRef} cancelled ($0.00 ledger movement).`,
        }));
        return { ok: true, message: 'Order cancelled.' };
      },

      submitOriginAttestation: async (orderId, input, opts) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };

        const gatekeeper = s.getCurrentLogistics();
        if (!opts?.demoSimulation && (!gatekeeper || gatekeeper.roleKind !== 'CONSOLIDATOR')) {
          return {
            ok: false,
            message:
              'Tier B Gatekeeper Guard: Sign in as a registered Origin Cargo Consolidator (e.g. Baiyun Consolidation Hub · ZWR-LOG-771204) to submit geotagged SHA-256 Warehouse Receipts.',
          };
        }

        const pdf = validateNoRawPdfUpload(input.fileName, input.mimeType);
        if (!pdf.ok) return { ok: false, message: pdf.message! };
        if (!input.checklistConfirmed) {
          return { ok: false, message: 'Confirm packing-list checklist first.' };
        }
        if (
          order.state !== TradeState.FUNDED_IN_TRANSIT &&
          order.state !== TradeState.CUSTOMS_HOLD_EXTENDED
        ) {
          return {
            ok: false,
            message: 'Origin attestation only allowed in FUNDED_IN_TRANSIT or CUSTOMS_HOLD_EXTENDED.',
          };
        }

        set({ isOnchainBusy: true });
        const hash = await computeSha256Hex(
          `ORIGIN|${order.orderRef}|${input.fileName}|${input.geoCoordinates}`
        );
        const nowIso = new Date(s.getNowMs()).toISOString();
        const verifierLabel = gatekeeper
          ? `${gatekeeper.companyName} (${gatekeeper.gatekeeperId})`
          : order.consolidatorName;

        const att = {
          id: `att-${Date.now()}`,
          type: 'ORIGIN_WAREHOUSE_RECEIPT' as const,
          submittedByRole: 'CONSOLIDATOR' as const,
          submittedByName: verifierLabel,
          ...input,
          sha256Hash: hash,
          submittedAt: nowIso,
        };

        if (s.sanctionedOrderIds[orderId]) {
          const q = await arcEscrowService.quarantineTradeOnchain(
            order.onchainTradeId ?? 1,
            'TOCTOU Sanctions Hit'
          );
          set((st) => ({
            isOnchainBusy: false,
            orders: st.orders.map((o) =>
              o.id === orderId
                ? {
                    ...o,
                    state: TradeState.QUARANTINED_COMPLIANCE,
                    timersFrozen: true,
                    attestations: [...o.attestations, att],
                    compliance: {
                      ...o.compliance,
                      trmPreReleaseStatus: 'FLAGGED',
                      quarantineReason:
                        'Mid-transit TRM Labs TOCTOU sanctions hit — release deterministically blocked.',
                      quarantinedAt: nowIso,
                    },
                    onchainTxs: [...o.onchainTxs, q.tx],
                  }
                : o
            ),
            lastBannerMessage: `TOCTOU SANCTIONS HIT on ${order.orderRef} -> Frozen in QUARANTINED_COMPLIANCE!`,
          }));
          return { ok: false, message: 'TOCTOU sanctions hit — quarantined.' };
        }

        const tx = await arcEscrowService.submitOriginAttestationOnchain(
          order.onchainTradeId ?? 1,
          hash
        );
        const isFob = order.incoterm === 'FOB_LOADING_PORT';
        const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';
        const nextState = isFob ? TradeState.SETTLED_RELEASED : order.state;
        const updated: TradeOrder = {
          ...order,
          state: nextState,
          attestations: [...order.attestations, att],
          compliance: { ...order.compliance, trmPreReleaseStatus: isFob ? 'CLEAR' : 'PENDING' },
          supplierPayoutSettledAt: isFob ? nowIso : undefined,
          onchainTxs: [...order.onchainTxs, tx.tx],
          history: [
            ...order.history,
            {
              id: `h-${Date.now()}`,
              from: order.state,
              to: nextState,
              actorRole: 'CONSOLIDATOR',
              actorName: verifierLabel,
              timestamp: nowIso,
              summary: isFob
                ? isClosedLoop
                  ? `FOB SHA-256 Receipt verified by ${verifierLabel} -> TOCTOU clean -> credited $${order.principalUsd.toLocaleString()} to ${order.supplierCompany} (${order.networkBusinessId}) Zawira Wallet.`
                  : `FOB SHA-256 Warehouse Receipt attested by ${verifierLabel} -> TOCTOU clean -> released ${order.supplierPayoutFiat.toLocaleString()} ${order.payoutCurrency}.`
                : `Origin SHA-256 Warehouse Receipt anchored by ${verifierLabel}; awaiting Mombasa DAP/CIF arrival.`,
              txHash: tx.tx.txHash,
            },
          ],
        };

        const jrn = isFob ? createEscrowReleaseJournal(updated, tx.tx.txHash, nowIso) : null;
        set((st) => ({
          isOnchainBusy: false,
          businessAccounts:
            isFob && isClosedLoop
              ? adjustBusinessWallet(
                  st.businessAccounts,
                  { zawiraId: order.networkBusinessId, legalName: order.supplierCompany },
                  order.principalUsd
                )
              : st.businessAccounts,
          orders: st.orders.map((o) => (o.id === orderId ? updated : o)),
          journals: jrn ? [jrn, ...st.journals] : st.journals,
          lastBannerMessage: isFob
            ? `${order.orderRef} FOB released & settled!`
            : `${order.orderRef} origin attested!`,
        }));
        return { ok: true, message: isFob ? 'FOB released.' : 'Origin attested.' };
      },

      extendCustomsHold: async (orderId, noticeRef, opts) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };

        const gatekeeper = s.getCurrentLogistics();
        if (!opts?.demoSimulation && (!gatekeeper || gatekeeper.roleKind !== 'CLEARING_AGENT')) {
          return {
            ok: false,
            message:
              'Tier B Clearing Agent Guard: Sign in as a registered Mombasa Clearing Agent (e.g. Kilindini Maritime Clearing · ZWR-LOG-882910) to trigger +30d customs hold extensions.',
          };
        }

        const effectiveRole: ActorRole = opts?.demoSimulation ? 'CLEARING_AGENT' : s.activeRole;
        const guard = validateCustomsExtension(order, effectiveRole);
        if (!guard.ok) return { ok: false, message: guard.message! };

        set({ isOnchainBusy: true });
        const hash = await computeSha256Hex(`CUSTOMS|${order.orderRef}|${noticeRef}`);
        const tx = await arcEscrowService.extendCustomsHoldOnchain(
          order.onchainTradeId ?? 1,
          hash
        );
        const nowIso = new Date(s.getNowMs()).toISOString();
        const ext = order.customsExtensionsUsed + 1;
        const agentLabel = gatekeeper
          ? `${gatekeeper.companyName} (${gatekeeper.gatekeeperId})`
          : roleLabel('CLEARING_AGENT');

        set((st) => ({
          isOnchainBusy: false,
          orders: st.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  state: TradeState.CUSTOMS_HOLD_EXTENDED,
                  customsExtensionsUsed: ext,
                  lockExpirationMs: (o.lockExpirationMs ?? s.getNowMs()) + 30 * 86_400_000,
                  onchainTxs: [...o.onchainTxs, tx.tx],
                  history: [
                    ...o.history,
                    {
                      id: `h-${Date.now()}`,
                      from: o.state,
                      to: TradeState.CUSTOMS_HOLD_EXTENDED,
                      actorRole: 'CLEARING_AGENT',
                      actorName: agentLabel,
                      timestamp: nowIso,
                      summary: `${agentLabel} extended customs lock +30d (${ext}/2): ${noticeRef}`,
                      txHash: tx.tx.txHash,
                    },
                  ],
                }
              : o
          ),
          lastBannerMessage: `${order.orderRef} extended +30d (Customs Hold ${ext}/2).`,
        }));
        return { ok: true, message: `Customs hold extended +30d (${ext}/2).` };
      },

      submitArrivalAttestation: async (orderId, input, opts) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };

        const gatekeeper = s.getCurrentLogistics();
        if (!opts?.demoSimulation && (!gatekeeper || gatekeeper.roleKind !== 'CLEARING_AGENT')) {
          return {
            ok: false,
            message:
              'Tier B Clearing Agent Guard: Sign in as a registered Mombasa Clearing Agent (e.g. Kilindini Maritime Clearing · ZWR-LOG-882910) to submit port arrival attestations.',
          };
        }

        const pdf = validateNoRawPdfUpload(input.fileName, input.mimeType);
        if (!pdf.ok) return { ok: false, message: pdf.message! };
        const guard = canTransition(order.state, TradeState.INSPECTION_WINDOW, {
          mode: order.mode,
          incoterm: order.incoterm,
        });
        if (!guard.ok) return { ok: false, message: guard.message! };

        set({ isOnchainBusy: true });
        const hash = await computeSha256Hex(`ARRIVAL|${order.orderRef}|${input.fileName}`);
        const tx = await arcEscrowService.submitArrivalAttestationOnchain(
          order.onchainTradeId ?? 1,
          hash
        );
        const nowMs = s.getNowMs();
        const nowIso = new Date(nowMs).toISOString();
        const agentLabel = gatekeeper
          ? `${gatekeeper.companyName} (${gatekeeper.gatekeeperId})`
          : order.clearingAgentName;

        set((st) => ({
          isOnchainBusy: false,
          orders: st.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  state: TradeState.INSPECTION_WINDOW,
                  inspectionDeadlineMs: nowMs + o.inspectionWindowHours * 3_600_000,
                  attestations: [
                    ...o.attestations,
                    {
                      id: `att-${Date.now()}`,
                      type: 'PORT_ARRIVAL_PROOF',
                      submittedByRole: 'CLEARING_AGENT',
                      submittedByName: agentLabel,
                      ...input,
                      sha256Hash: hash,
                      checklistConfirmed: true,
                      submittedAt: nowIso,
                    },
                  ],
                  onchainTxs: [...o.onchainTxs, tx.tx],
                  history: [
                    ...o.history,
                    {
                      id: `h-${Date.now()}`,
                      from: o.state,
                      to: TradeState.INSPECTION_WINDOW,
                      actorRole: 'CLEARING_AGENT',
                      actorName: agentLabel,
                      timestamp: nowIso,
                      summary: `Mombasa arrival verified by ${agentLabel} -> routed into ${o.inspectionWindowHours}h INSPECTION_WINDOW.`,
                      txHash: tx.tx.txHash,
                    },
                  ],
                }
              : o
          ),
          lastBannerMessage: `${order.orderRef} entered ${order.inspectionWindowHours}h INSPECTION_WINDOW.`,
        }));
        return { ok: true, message: 'Inspection window started.' };
      },

      confirmDeliveryAndRelease: async (orderId) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };
        const nowMs = s.getNowMs();
        const guard = validateInspectionRelease(order, s.activeRole, nowMs);
        if (!guard.ok) return { ok: false, message: guard.message! };

        set({ isOnchainBusy: true });
        const nowIso = new Date(nowMs).toISOString();
        if (s.sanctionedOrderIds[orderId]) {
          const q = await arcEscrowService.quarantineTradeOnchain(
            order.onchainTradeId ?? 1,
            'TOCTOU Hit'
          );
          set((st) => ({
            isOnchainBusy: false,
            orders: st.orders.map((o) =>
              o.id === orderId
                ? {
                    ...o,
                    state: TradeState.QUARANTINED_COMPLIANCE,
                    timersFrozen: true,
                    onchainTxs: [...o.onchainTxs, q.tx],
                  }
                : o
            ),
            lastBannerMessage: `${order.orderRef} quarantined by TOCTOU firewall!`,
          }));
          return { ok: false, message: 'TOCTOU hit — quarantined.' };
        }

        const tx = await arcEscrowService.confirmDeliveryAndReleaseOnchain(
          order.onchainTradeId ?? 1
        );
        const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';
        const updated: TradeOrder = {
          ...order,
          state: TradeState.SETTLED_RELEASED,
          compliance: { ...order.compliance, trmPreReleaseStatus: 'CLEAR' },
          supplierPayoutSettledAt: nowIso,
          onchainTxs: [...order.onchainTxs, tx.tx],
          history: [
            ...order.history,
            {
              id: `h-${Date.now()}`,
              from: order.state,
              to: TradeState.SETTLED_RELEASED,
              actorRole: s.activeRole,
              actorName: roleLabel(s.activeRole),
              timestamp: nowIso,
              summary: isClosedLoop
                ? `Inspection release executed -> credited $${order.principalUsd.toLocaleString()} to ${order.supplierCompany} (${order.networkBusinessId}) Zawira Wallet.`
                : `Inspection release executed; ${order.supplierPayoutFiat.toLocaleString()} ${order.payoutCurrency} settled.`,
              txHash: tx.tx.txHash,
            },
          ],
        };
        const jrn = createEscrowReleaseJournal(updated, tx.tx.txHash, nowIso);
        set((st) => ({
          isOnchainBusy: false,
          businessAccounts: isClosedLoop
            ? adjustBusinessWallet(
                st.businessAccounts,
                { zawiraId: order.networkBusinessId, legalName: order.supplierCompany },
                order.principalUsd
              )
            : st.businessAccounts,
          orders: st.orders.map((o) => (o.id === orderId ? updated : o)),
          journals: [jrn, ...st.journals],
          lastBannerMessage: `${order.orderRef} released & settled!`,
        }));
        return { ok: true, message: 'Released cleanly.' };
      },

      claimTimeoutRefund: async (orderId) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };
        const nowMs = s.getNowMs();
        const guard = validateTimeoutRefund(order, nowMs);
        if (!guard.ok) return { ok: false, message: guard.message! };

        set({ isOnchainBusy: true });
        const nowIso = new Date(nowMs).toISOString();
        const tx = await arcEscrowService.claimTimeoutRefundOnchain(order.onchainTradeId ?? 1);
        const updated: TradeOrder = {
          ...order,
          state: TradeState.SETTLED_REFUNDED,
          onchainTxs: [...order.onchainTxs, tx.tx],
          history: [
            ...order.history,
            {
              id: `h-${Date.now()}`,
              from: order.state,
              to: TradeState.SETTLED_REFUNDED,
              actorRole: s.activeRole,
              actorName: roleLabel(s.activeRole),
              timestamp: nowIso,
              summary: `Option B Timeout Refund: $${order.principalUsd.toLocaleString()} + $${order.fxFeeUsd.toFixed(2)} FX spread returned; $${order.escrowFeeUsd.toFixed(2)} escrow fee retained.`,
              txHash: tx.tx.txHash,
            },
          ],
        };
        const jrn = createTimeoutRefundJournal(updated, tx.tx.txHash, nowIso);
        const refundToWallet =
          order.fundingRail === 'ZAWIRA_BALANCE' ? round2(order.principalUsd + order.fxFeeUsd) : 0;

        set((st) => ({
          isOnchainBusy: false,
          businessAccounts: refundToWallet
            ? adjustBusinessWallet(
                st.businessAccounts,
                { legalName: order.buyerCompany },
                refundToWallet
              )
            : st.businessAccounts,
          orders: st.orders.map((o) => (o.id === orderId ? updated : o)),
          journals: [jrn, ...st.journals],
          lastBannerMessage: `${order.orderRef} refunded via Option B!`,
        }));
        return { ok: true, message: 'Option B Timeout Refund completed.' };
      },

      raiseDispute: async (orderId, reason, fileName, mimeType) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };
        const pdf = validateNoRawPdfUpload(fileName, mimeType);
        if (!pdf.ok) return { ok: false, message: pdf.message! };
        const guard = canTransition(order.state, TradeState.DISPUTED_MULTISIG);
        if (!guard.ok) return { ok: false, message: guard.message! };

        set({ isOnchainBusy: true });
        const nowMs = s.getNowMs();
        const nowIso = new Date(nowMs).toISOString();
        const hash = await computeSha256Hex(`DISPUTE|${order.orderRef}|${fileName}|${reason}`);
        const tx = await arcEscrowService.raiseDisputeOnchain(order.onchainTradeId ?? 1, hash);
        const copilot = generateRagLlmCopilotSummary(order);

        set((st) => ({
          isOnchainBusy: false,
          orders: st.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  state: TradeState.DISPUTED_MULTISIG,
                  timersFrozen: true,
                  dispute: {
                    openedAtMs: nowMs,
                    evidenceDeadlineMs: nowMs + 7 * 86_400_000,
                    raisedBy: st.activeRole === 'SUPPLIER' ? 'SELLER' : 'BUYER',
                    reason,
                    evidence: [
                      {
                        id: `ev-${Date.now()}`,
                        submittedByRole: st.activeRole,
                        submittedByName: roleLabel(st.activeRole),
                        fileName,
                        mimeType,
                        description: reason,
                        sha256Hash: hash,
                        submittedAt: nowIso,
                      },
                    ],
                    copilotSummary: copilot.summary,
                    copilotRecommendedSplitSellerBps: copilot.recommendedSellerBps,
                    copilotConfidence: copilot.confidence,
                    signatures: [],
                    resolvedOutcome: 'NONE',
                  },
                  onchainTxs: [...o.onchainTxs, tx.tx],
                  history: [
                    ...o.history,
                    {
                      id: `h-${Date.now()}`,
                      from: o.state,
                      to: TradeState.DISPUTED_MULTISIG,
                      actorRole: st.activeRole,
                      actorName: roleLabel(st.activeRole),
                      timestamp: nowIso,
                      summary:
                        'Dispute opened; all timers FROZEN; 7-day SHA-256 evidence window active.',
                      txHash: tx.tx.txHash,
                    },
                  ],
                }
              : o
          ),
          lastBannerMessage: `${order.orderRef} moved to DISPUTED_MULTISIG (timers frozen).`,
        }));
        return { ok: true, message: 'Dispute opened.' };
      },

      submitDisputeEvidence: async (orderId, input) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order?.dispute || order.state !== TradeState.DISPUTED_MULTISIG) {
          return { ok: false, message: 'Order not in dispute.' };
        }
        const pdf = validateNoRawPdfUpload(input.fileName, input.mimeType);
        if (!pdf.ok) return { ok: false, message: pdf.message! };

        set({ isOnchainBusy: true });
        const nowMs = s.getNowMs();
        const hash = await computeSha256Hex(`EV|${order.orderRef}|${input.fileName}|${nowMs}`);
        const tx = await arcEscrowService.submitDisputeEvidenceOnchain(
          order.onchainTradeId ?? 1,
          hash
        );
        set((st) => ({
          isOnchainBusy: false,
          orders: st.orders.map((o) =>
            o.id === orderId && o.dispute
              ? {
                  ...o,
                  dispute: {
                    ...o.dispute,
                    evidence: [
                      ...o.dispute.evidence,
                      {
                        id: `ev-${Date.now()}`,
                        submittedByRole: st.activeRole,
                        submittedByName: roleLabel(st.activeRole),
                        ...input,
                        sha256Hash: hash,
                        submittedAt: new Date(nowMs).toISOString(),
                      },
                    ],
                  },
                  onchainTxs: [...o.onchainTxs, tx.tx],
                }
              : o
          ),
          lastBannerMessage: `SHA-256 evidence anchored onchain for ${order.orderRef}.`,
        }));
        return { ok: true, message: 'Evidence anchored.' };
      },

      signDisputeRuling: async (orderId, keyRole, outcome, sellerBps) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order?.dispute || order.state !== TradeState.DISPUTED_MULTISIG) {
          return { ok: false, message: 'Order not in dispute.' };
        }
        const bps =
          outcome === 'FULL_RELEASE' ? 10_000 : outcome === 'FULL_REFUND' ? 0 : sellerBps;
        set({ isOnchainBusy: true });
        const nowIso = new Date(s.getNowMs()).toISOString();
        const tx = await arcEscrowService.signDisputeRulingOnchain(
          order.onchainTradeId ?? 1,
          outcome,
          bps
        );

        const sigs = [
          ...order.dispute.signatures.filter((x) => x.keyRole !== keyRole),
          {
            keyRole,
            signerName:
              keyRole === 'ARBITRATOR'
                ? 'Winstar O. (Key 3 — Arbitrator)'
                : keyRole === 'BUYER'
                  ? `${order.buyerCompany} (Key 1 — Buyer CFO)`
                  : `${order.supplierCompany} (Key 2 — Seller)`,
            outcome,
            sellerBps: bps,
            signedAt: nowIso,
            txHash: tx.tx.txHash,
          },
        ];

        const matches = sigs.filter((x) => x.outcome === outcome && x.sellerBps === bps).length;
        if (matches < 2) {
          set((st) => ({
            isOnchainBusy: false,
            orders: st.orders.map((o) =>
              o.id === orderId && o.dispute
                ? {
                    ...o,
                    dispute: { ...o.dispute, signatures: sigs },
                    onchainTxs: [...o.onchainTxs, tx.tx],
                  }
                : o
            ),
            lastBannerMessage: `1-of-3 signature recorded (${keyRole}). Needs 1 more matching key to settle.`,
          }));
          return { ok: true, message: '1-of-3 signature recorded.' };
        }

        const split = calculateDisputeSplit(order.principalUsd, bps);
        const terminal =
          outcome === 'FULL_RELEASE'
            ? TradeState.SETTLED_RELEASED
            : outcome === 'FULL_REFUND'
              ? TradeState.SETTLED_REFUNDED
              : TradeState.SETTLED_SPLIT;

        const updated: TradeOrder = {
          ...order,
          state: terminal,
          compliance: { ...order.compliance, trmPreReleaseStatus: 'CLEAR' },
          supplierPayoutSettledAt: outcome !== 'FULL_REFUND' ? nowIso : undefined,
          dispute: {
            ...order.dispute,
            signatures: sigs,
            resolvedOutcome: outcome,
            resolvedSellerBps: bps,
            arbitrationFeeUsd: split.arbitrationFeeUsd,
            sellerPayoutUsd: split.sellerPayoutUsd,
            buyerRefundUsd: split.buyerRefundUsd,
          },
          onchainTxs: [...order.onchainTxs, tx.tx],
          history: [
            ...order.history,
            {
              id: `h-${Date.now()}`,
              from: TradeState.DISPUTED_MULTISIG,
              to: terminal,
              actorRole: 'ARBITRATOR',
              actorName: '2-of-3 Multi-Sig Quorum',
              timestamp: nowIso,
              summary: `2-of-3 Ruling (${outcome} ${bps / 100}/${(10_000 - bps) / 100}): $${split.arbitrationFeeUsd} Arb Fee -> $${split.sellerPayoutUsd.toLocaleString()} Seller / $${split.buyerRefundUsd.toLocaleString()} Buyer.`,
              txHash: tx.tx.txHash,
            },
          ],
        };

        const jrn = createDisputeSettlementJournal(updated, outcome, bps, tx.tx.txHash, nowIso);
        const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';

        set((st) => {
          let nextAccounts = st.businessAccounts;
          if (isClosedLoop && split.sellerPayoutUsd > 0) {
            nextAccounts = adjustBusinessWallet(
              nextAccounts,
              { zawiraId: order.networkBusinessId, legalName: order.supplierCompany },
              split.sellerPayoutUsd
            );
          }
          if (order.fundingRail === 'ZAWIRA_BALANCE' && split.buyerRefundUsd > 0) {
            nextAccounts = adjustBusinessWallet(
              nextAccounts,
              { legalName: order.buyerCompany },
              split.buyerRefundUsd
            );
          }
          return {
            isOnchainBusy: false,
            businessAccounts: nextAccounts,
            orders: st.orders.map((o) => (o.id === orderId ? updated : o)),
            journals: [jrn, ...st.journals],
            lastBannerMessage: `2-of-3 Quorum Executed! $${split.arbitrationFeeUsd} Arb Fee -> $${split.sellerPayoutUsd.toLocaleString()} Seller / $${split.buyerRefundUsd.toLocaleString()} Buyer.`,
          };
        });
        return { ok: true, message: '2-of-3 ruling executed!' };
      },

      quarantineOrder: async (orderId, reason) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, message: 'Order not found.' };
        const guard = canTransition(order.state, TradeState.QUARANTINED_COMPLIANCE);
        if (!guard.ok) return { ok: false, message: guard.message! };

        set({ isOnchainBusy: true });
        const tx = await arcEscrowService.quarantineTradeOnchain(
          order.onchainTradeId ?? 1,
          reason
        );
        const nowIso = new Date(s.getNowMs()).toISOString();
        set((st) => ({
          isOnchainBusy: false,
          sanctionedOrderIds: { ...st.sanctionedOrderIds, [orderId]: true },
          orders: st.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  state: TradeState.QUARANTINED_COMPLIANCE,
                  timersFrozen: true,
                  compliance: {
                    ...o.compliance,
                    trmPreReleaseStatus: 'FLAGGED',
                    quarantineReason: reason,
                    quarantinedAt: nowIso,
                  },
                  onchainTxs: [...o.onchainTxs, tx.tx],
                }
              : o
          ),
          lastBannerMessage: `${order.orderRef} frozen in QUARANTINED_COMPLIANCE.`,
        }));
        return { ok: true, message: 'Order quarantined.' };
      },

      resolveQuarantine: async (orderId, destination, regRef) => {
        const s = get();
        const order = s.orders.find((o) => o.id === orderId);
        if (!order || order.state !== TradeState.QUARANTINED_COMPLIANCE) {
          return { ok: false, message: 'Order is not quarantined.' };
        }
        set({ isOnchainBusy: true });
        const hash = await computeSha256Hex(`REG|${order.orderRef}|${regRef}`);
        const dest = destination === 'SELLER' ? order.supplierAddress : order.buyerAddress;
        const tx = await arcEscrowService.resolveQuarantineOnchain(
          order.onchainTradeId ?? 1,
          dest,
          hash
        );
        const nowIso = new Date(s.getNowMs()).toISOString();
        const nextState =
          destination === 'SELLER' ? TradeState.SETTLED_RELEASED : TradeState.SETTLED_REFUNDED;
        const updated: TradeOrder = {
          ...order,
          state: nextState,
          compliance: { ...order.compliance, trmPreReleaseStatus: 'CLEAR', regulatoryOrderHash: hash },
          onchainTxs: [...order.onchainTxs, tx.tx],
        };
        const jrn =
          destination === 'SELLER'
            ? createEscrowReleaseJournal(updated, tx.tx.txHash, nowIso)
            : createTimeoutRefundJournal(updated, tx.tx.txHash, nowIso);
        const isClosedLoop = order.counterpartyType === 'ZAWIRA_NETWORK';

        set((st) => {
          let nextAccounts = st.businessAccounts;
          if (destination === 'SELLER' && isClosedLoop) {
            nextAccounts = adjustBusinessWallet(
              nextAccounts,
              { zawiraId: order.networkBusinessId, legalName: order.supplierCompany },
              order.principalUsd
            );
          } else if (destination === 'BUYER' && order.fundingRail === 'ZAWIRA_BALANCE') {
            nextAccounts = adjustBusinessWallet(
              nextAccounts,
              { legalName: order.buyerCompany },
              round2(order.principalUsd + order.fxFeeUsd)
            );
          }
          return {
            isOnchainBusy: false,
            businessAccounts: nextAccounts,
            sanctionedOrderIds: { ...st.sanctionedOrderIds, [orderId]: false },
            orders: st.orders.map((o) => (o.id === orderId ? updated : o)),
            journals: [jrn, ...st.journals],
            lastBannerMessage: `Quarantine resolved for ${order.orderRef} (${regRef}).`,
          };
        });
        return { ok: true, message: 'Quarantine resolved.' };
      },

      setShowArchitectureLabels: (show) => set({ showArchitectureLabels: show }),

      referPartnerImporterKyb: ({ partnerId, companyName, kraPin, cr12Ref, directorContact }) => {
        const cleanName = companyName.trim();
        const cleanPin = kraPin.trim().toUpperCase();
        const cleanCr12 = cr12Ref.trim().toUpperCase();
        const cleanContact = directorContact.trim();
        if (!cleanName || !cleanPin || !cleanCr12 || !cleanContact) {
          return {
            ok: false,
            message: 'Please complete Company Name, KRA PIN, Form CR12 Ref, and Director Contact.',
          };
        }
        const partner = getPartnerById(partnerId);
        const resolvedPartnerId = partner?.partnerId ?? partnerId;
        const resolvedPartnerName = partner?.legalName ?? 'Tier B Logistics Partner';
        const nowIso = new Date(get().getNowMs()).toISOString();
        const existingCount = get().partnerKybReferrals.filter(
          (r) => r.partnerId === resolvedPartnerId
        ).length;
        const tagPrefix = resolvedPartnerId.replace(/[^0-9]/g, '').slice(0, 4) || '7712';
        const importerTagId = `TAG-${tagPrefix}-${String(existingCount + 1).padStart(2, '0')}`;

        const record: PartnerKybReferral = {
          id: `kyb-ref-${Date.now().toString().slice(-5)}`,
          partnerId: resolvedPartnerId,
          partnerName: resolvedPartnerName,
          importerTagId,
          companyName: cleanName,
          kraPin: cleanPin,
          cr12Ref: cleanCr12,
          directorContact: cleanContact,
          submittedAtIso: nowIso,
          elapsedMinutes: 1,
          slaTargetHours: 24,
          stages: {
            cr12Kra: 'CLEARED',
            smileIdUbo: 'IN_PROGRESS',
            trmAml: 'PENDING',
          },
          status: 'PENDING_REVIEW',
        };

        set((st) => ({
          partnerKybReferrals: [record, ...st.partnerKybReferrals],
          notifications: [
            {
              id: `notif-kyb-${Date.now()}`,
              title: 'Priority Partner KYB Submitted (<24h SLA)',
              message: `${cleanName} tagged as ${importerTagId} under ${resolvedPartnerName}. CR12 & KRA PIN matched; SmileID UBO check running.`,
              severity: 'info',
              timestamp: nowIso,
            },
            ...st.notifications,
          ],
          lastBannerMessage: `Priority KYB submitted for ${cleanName} (${importerTagId}) \u2014 24h Fast-Track SLA active.`,
        }));

        return {
          ok: true,
          message: `${cleanName} queued in Priority Fast-Track KYB (${importerTagId}).`,
        };
      },

      simulatePartnerKybInstantClear: (referralId) => {
        const target = get().partnerKybReferrals.find((r) => r.id === referralId);
        if (!target) {
          return { ok: false, message: 'Referral record not found.' };
        }
        const nowIso = new Date(get().getNowMs()).toISOString();
        const hrs = Math.floor(target.elapsedMinutes / 60);
        const mins = target.elapsedMinutes % 60;
        const durationLabel =
          hrs > 0
            ? `Cleared in ${hrs}h ${String(mins).padStart(2, '0')}m`
            : `Cleared in 0h ${Math.max(12, mins)}m`;

        set((st) => ({
          partnerKybReferrals: st.partnerKybReferrals.map((r) =>
            r.id === referralId
              ? {
                  ...r,
                  stages: {
                    cr12Kra: 'CLEARED',
                    smileIdUbo: 'CLEARED',
                    trmAml: 'CLEARED',
                  },
                  status: 'KYB_TIER_2_CLEARED',
                  clearedAtIso: nowIso,
                  clearedDurationLabel: durationLabel,
                }
              : r
          ),
          notifications: [
            {
              id: `notif-kyb-clear-${Date.now()}`,
              title: 'KYB Tier 2 Cleared \u2014 Ready to Wire',
              message: `${target.companyName} (${target.importerTagId}) passed SmileID UBO & TRM AML screening (${durationLabel}). Co-branded checkout link ready.`,
              severity: 'success',
              timestamp: nowIso,
            },
            ...st.notifications,
          ],
          lastBannerMessage: `${target.companyName} (${target.importerTagId}) is now KYB Tier 2 Cleared \u2014 Ready to Wire.`,
        }));

        return {
          ok: true,
          message: `${target.companyName} cleared KYB Tier 2 (${durationLabel}).`,
        };
      },

      completeBusinessKybTier2: (businessId, details) => {
        const biz = get().businessAccounts.find((b) => b.id === businessId);
        if (!biz) {
          return { ok: false, message: 'Corporate account not found.' };
        }
        const nowIso = new Date(get().getNowMs()).toISOString();
        const updatedBiz: BusinessAccount = {
          ...biz,
          registrationNumber: details?.registrationNumber?.trim() || biz.registrationNumber,
          taxId: details?.taxId?.trim().toUpperCase() || biz.taxId,
          kybTier: 2,
          uboConfirmed: true,
        };
        set((st) => ({
          businessAccounts: st.businessAccounts.map((b) =>
            b.id === businessId ? updatedBiz : b
          ),
          kybProfile: toCorporateKybProfile(updatedBiz, st.kybProfile),
          notifications: [
            {
              id: `notif-kyb-t2-${Date.now()}`,
              title: 'KYB Tier 2 Cleared \u2014 1st-Name Bank Trust Unlocked',
              message: `${updatedBiz.legalName} passed CR12, KRA PIN, SmileID UBO & TRM AML verification. Dedicated vIBAN ${updatedBiz.viban} (${updatedBiz.bankName}) active.`,
              severity: 'success',
              timestamp: nowIso,
            },
            ...st.notifications,
          ],
          lastBannerMessage: `KYB Tier 2 Cleared for ${updatedBiz.legalName} \u2014 1st-Name Trust vIBAN ${updatedBiz.viban} unlocked.`,
        }));
        return {
          ok: true,
          message: `KYB Tier 2 Cleared! Dedicated 1st-name bank trust vIBAN ${updatedBiz.viban} unlocked.`,
        };
      },

      raiseWarRoomTicket: (subject, orderRef) => {
        const nowIso = new Date(get().getNowMs()).toISOString();
        const ticket: WarRoomTicket = {
          id: `WR-${Math.floor(1000 + Math.random() * 9000)}`,
          orderRef,
          raisedByRole: get().activeRole,
          subject,
          slaTargetMinutes: COMPLIANCE_LIMITS.WAR_ROOM_SLA_MINUTES,
          createdAt: nowIso,
          status: 'DISPATCHED',
          assignedLead: 'Nairobi 24/7 B2B Treasury Desk (15-min SLA)',
        };
        set((s) => ({
          warRoomTickets: [ticket, ...s.warRoomTickets],
          lastBannerMessage: `24/7 B2B War Room Dispatched (${ticket.id}) — 15-min SLA active.`,
        }));
      },
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({
        authSession: state.authSession,
        businessAccounts: state.businessAccounts,
        logisticsAccounts: state.logisticsAccounts,
        walletTopUps: state.walletTopUps,
        partnerKybReferrals: state.partnerKybReferrals,
        activeRole: state.activeRole,
        supplierLanguage: state.supplierLanguage,
        virtualTimeOffsetMs: state.virtualTimeOffsetMs,
        kybProfile: state.kybProfile,
        orders: state.orders,
        selectedOrderId: state.selectedOrderId,
        journals: state.journals,
        notifications: state.notifications,
        warRoomTickets: state.warRoomTickets,
        sanctionedOrderIds: state.sanctionedOrderIds,
        quoteDraft: state.quoteDraft,
        showArchitectureLabels: state.showArchitectureLabels,
        demoUsdcBalanceUsd: state.demoUsdcBalanceUsd,
      }),
    }
  )
);