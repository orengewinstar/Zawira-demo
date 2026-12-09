import { DEMO_ACTOR_ADDRESSES } from '@/config/constants';
import type { NetworkBusiness } from '@/types/domain';

export const ZAWIRA_NETWORK_DIRECTORY: NetworkBusiness[] = [
  {
    businessId: 'ZWR-AE-309184',
    handle: '@alfuttaim.dxb',
    legalName: 'Al-Futtaim Industrial Trading LLC',
    city: 'Dubai, UAE',
    country: 'United Arab Emirates',
    kybTier: 3,
    viban: 'AE48-ZWR-309184-01',
    corridor: 'KE_AE',
    isSameCurrencyKe: false,
    settlementCurrency: 'AED',
    walletAddress: DEMO_ACTOR_ADDRESSES.SUPPLIER_UAE,
  },
  {
    businessId: 'ZWR-KE-552910',
    handle: '@mombasaport.ke',
    legalName: 'Mombasa Port Logistics & Clearing Ltd',
    city: 'Mombasa, Kenya',
    country: 'Kenya',
    kybTier: 2,
    viban: '0100-ZWR-552910',
    corridor: 'KE_CN',
    isSameCurrencyKe: true,
    settlementCurrency: 'USD',
    walletAddress: DEMO_ACTOR_ADDRESSES.SUPPLIER_CHINA,
  },
  {
    businessId: 'ZWR-CN-882410',
    handle: '@bayviewsolar.sz',
    legalName: 'Shenzhen Bayview Solar Energy Co., Ltd',
    city: 'Shenzhen, China',
    country: 'China',
    kybTier: 3,
    viban: 'CN88-ZWR-882410-09',
    corridor: 'KE_CN',
    isSameCurrencyKe: false,
    settlementCurrency: 'RMB',
    walletAddress: DEMO_ACTOR_ADDRESSES.SUPPLIER_CHINA,
  },
];