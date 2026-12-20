export type SupportedBusinessCountry = 'Kenya' | 'UAE' | 'China' | 'Uganda';

export type PartnerTrustBank =
  | 'NCBA Bank Kenya'
  | 'Equity Bank Kenya'
  | 'Family Bank Kenya'
  | 'KCB Bank Kenya'
  | 'Stanbic Bank Kenya'
  | 'Emirates NBD'
  | 'Bank of China HK';

export type WalletFundingRail = 'RTGS_PESALINK' | 'MPESA_DARAJA';

export type BusinessCorridorRole = 'IMPORTER' | 'PARTNER' | 'SUPPLIER';

export type LogisticsHub =
  | 'Guangzhou/Yiwu Warehouse'
  | 'Mombasa Port / Nairobi ICD';

export type LogisticsRoleKind = 'CONSOLIDATOR' | 'CLEARING_AGENT';

export interface BusinessAccount {
  id: string;
  zawiraId: string;
  handle: string;
  legalName: string;
  country: SupportedBusinessCountry;
  countryCode: 'KE' | 'AE' | 'CN' | 'UG';
  registrationNumber: string;
  taxId: string;
  email: string;
  /** Client-side demo password only (not a production secret or private key). */
  password: string;
  contactName: string;
  viban: string;
  bankName: PartnerTrustBank;
  kybTier: 1 | 2 | 3;
  walletBalanceUsd: number;
  uboConfirmed: boolean;
  passkeyBound: boolean;
  corridorRole: BusinessCorridorRole;
  /** Permanent commission attribution tag (never shipping handcuffs — Cap. 24 compliant). */
  originatingPartnerId?: string;
  originatingPartnerName?: string;
  partnerTagId?: string;
  createdAt: string;
}

export interface RegisterBusinessInput {
  legalName: string;
  country: SupportedBusinessCountry;
  registrationNumber: string;
  taxId: string;
  uboConfirmed: boolean;
  email: string;
  password: string;
  passkeyBound: boolean;
  contactName?: string;
  originatingPartnerId?: string;
  originatingPartnerName?: string;
  partnerTagId?: string;
  kybTierOverride?: 1 | 2 | 3;
}

export interface LogisticsAccount {
  id: string;
  gatekeeperId: string;
  companyName: string;
  hub: LogisticsHub;
  roleKind: LogisticsRoleKind;
  licenseNumber: string;
  payoutBankDetails: string;
  email: string;
  /** Client-side demo password only (not a production secret or private key). */
  password: string;
  contactName: string;
  kybTier: 2 | 3;
  revShareBps: number;
  partnerAgreementSigned: boolean;
  createdAt: string;
}

export interface RegisterLogisticsInput {
  companyName: string;
  hub: LogisticsHub;
  licenseNumber: string;
  payoutBankDetails: string;
  partnerAgreementSigned: boolean;
  email: string;
  password: string;
  contactName?: string;
}

export interface WalletTopUpRecord {
  id: string;
  businessId: string;
  zawiraId: string;
  amountUsd: number;
  amountKes: number;
  bankName: PartnerTrustBank;
  rail: WalletFundingRail;
  vibanReference: string;
  trmRiskScore: number;
  txHash: string | null;
  executionMode: 'ONCHAIN' | 'SIMULATED';
  status: 'CREDITED' | 'BLOCKED_TRM';
  note: string;
  createdAt: string;
}

export interface AdminAccountConfig {
  email: string;
  /** Client-side demo admin login credential only. */
  password: string;
  displayName: string;
  title: string;
}

export type AuthSession =
  | {
      kind: 'ADMIN';
      email: string;
      displayName: string;
      title: string;
      signedInAt: string;
    }
  | {
      kind: 'BUSINESS';
      businessId: string;
      email: string;
      displayName: string;
      signedInAt: string;
    }
  | {
      kind: 'LOGISTICS';
      logisticsId: string;
      gatekeeperId: string;
      roleKind: LogisticsRoleKind;
      hub: LogisticsHub;
      email: string;
      displayName: string;
      signedInAt: string;
    }
  | null;

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  redirectTo?: string;
  businessId?: string;
  logisticsId?: string;
  gatekeeperId?: string;
}

export const ADMIN_ACCOUNT: AdminAccountConfig = {
  email: 'orengewinstar254@gmail.com',
  password: 'ZawiraDemo2026!', // Throwaway Arc Testnet demo login only — NOT a production credential
  displayName: 'Winstar O.',
  title: 'Zawira Founder & Compliance Arbitrator (Key 3)',
};

export const COUNTRY_PROVISIONING_META: Record<
  SupportedBusinessCountry,
  {
    code: 'KE' | 'AE' | 'CN' | 'UG';
    defaultBank: PartnerTrustBank;
    vibanPrefix: string;
  }
> = {
  Kenya: { code: 'KE', defaultBank: 'NCBA Bank Kenya', vibanPrefix: '0100' },
  UAE: { code: 'AE', defaultBank: 'Emirates NBD', vibanPrefix: 'AE44' },
  China: { code: 'CN', defaultBank: 'Bank of China HK', vibanPrefix: 'CN88' },
  Uganda: { code: 'UG', defaultBank: 'Stanbic Bank Kenya', vibanPrefix: 'UG22' },
};

export const SEED_BUSINESS_ACCOUNTS: BusinessAccount[] = [
  {
    id: 'biz-savannah',
    zawiraId: 'ZWR-KE-884120',
    handle: '@savannahhardware',
    legalName: 'Savannah Hardware & Solar Distributors Ltd',
    country: 'Kenya',
    countryCode: 'KE',
    registrationNumber: 'PVT-KE-2019-884120',
    taxId: 'P051884120K',
    email: 'cfo@savannahhardware.co.ke',
    password: 'Demo@2026',
    contactName: 'Grace Mwangi (CFO)',
    viban: '0100-ZWR-884120',
    bankName: 'NCBA Bank Kenya',
    kybTier: 2,
    walletBalanceUsd: 125000,
    uboConfirmed: true,
    passkeyBound: true,
    corridorRole: 'IMPORTER',
    originatingPartnerId: 'ZWR-LOG-771204',
    originatingPartnerName: 'Baiyun Consolidation Hub Ltd',
    partnerTagId: 'TAG-7712-01',
    createdAt: '2026-09-14T08:00:00.000Z',
  },
  {
    id: 'biz-alfuttaim',
    zawiraId: 'ZWR-AE-309184',
    handle: '@alfuttaim',
    legalName: 'Al-Futtaim Industrial Trading LLC',
    country: 'UAE',
    countryCode: 'AE',
    registrationNumber: 'DED-AE-309184',
    taxId: 'TRN-100309184000003',
    email: 'treasury@alfuttaim-ind.ae',
    password: 'Demo@2026',
    contactName: 'Tariq Al-Mansoor (Treasury)',
    viban: 'AE44-ZWR-309184',
    bankName: 'Emirates NBD',
    kybTier: 3,
    walletBalanceUsd: 40000,
    uboConfirmed: true,
    passkeyBound: true,
    corridorRole: 'PARTNER',
    createdAt: '2026-09-20T09:30:00.000Z',
  },
  {
    id: 'biz-sunpeak',
    zawiraId: 'ZWR-CN-441092',
    handle: '@sunpeak',
    legalName: 'Shenzhen SunPeak Power Technology Co., Ltd',
    country: 'China',
    countryCode: 'CN',
    registrationNumber: '91440300MA5D441092',
    taxId: 'CN-440300441092',
    email: 'finance@sunpeakpower.cn',
    password: 'Demo@2026',
    contactName: 'Lin Wei (Export Finance)',
    viban: 'CN88-ZWR-441092',
    bankName: 'Bank of China HK',
    kybTier: 2,
    walletBalanceUsd: 15000,
    uboConfirmed: true,
    passkeyBound: true,
    corridorRole: 'SUPPLIER',
    createdAt: '2026-10-02T07:15:00.000Z',
  },
];

export const SEED_LOGISTICS_ACCOUNTS: LogisticsAccount[] = [
  {
    id: 'log-baiyun',
    gatekeeperId: 'ZWR-LOG-771204',
    companyName: 'Baiyun Consolidation Hub Ltd',
    hub: 'Guangzhou/Yiwu Warehouse',
    roleKind: 'CONSOLIDATOR',
    licenseNumber: 'GZ-CUSTOMS-WH-771204',
    payoutBankDetails: 'Bank of China Guangzhou · 4401-8892-771204',
    email: 'ops@baiyunhub.cn',
    password: 'Demo@2026',
    contactName: 'Chen Wei (Origin Consolidator)',
    kybTier: 2,
    revShareBps: 25,
    partnerAgreementSigned: true,
    createdAt: '2026-09-10T06:00:00.000Z',
  },
  {
    id: 'log-kilindini',
    gatekeeperId: 'ZWR-LOG-882910',
    companyName: 'Kilindini Maritime Clearing Ltd',
    hub: 'Mombasa Port / Nairobi ICD',
    roleKind: 'CLEARING_AGENT',
    licenseNumber: 'KRA-KIFWA-CA-882910',
    payoutBankDetails: 'NCBA Bank Mombasa · 0100-4419-882910',
    email: 'clearing@kilindinimaritime.co.ke',
    password: 'Demo@2026',
    contactName: 'Hassan Juma (Mombasa Clearing Lead)',
    kybTier: 2,
    revShareBps: 25,
    partnerAgreementSigned: true,
    createdAt: '2026-09-12T07:30:00.000Z',
  },
];