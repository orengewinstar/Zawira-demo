import { arcTestnet as viemArcTestnet } from 'viem/chains';
import type { Abi, Chain } from 'viem';
import MockSettlementUSDCAbiJson from '@onchain/contracts/abi/MockSettlementUSDC.abi.json';
import ApexComplianceAbiJson from '@onchain/contracts/abi/ApexCompliance.abi.json';
import ApexEscrowAbiJson from '@onchain/contracts/abi/ApexEscrow.abi.json';

export const ARC_TESTNET_CHAIN: Chain = viemArcTestnet;

export const CONTRACT_ADDRESSES = {
  MOCK_USDC: (import.meta.env.VITE_MOCK_USDC_ADDRESS ||
    '0x781e701fA64028fD38DE6DfB4339Bc7a2E8Cdcc3') as `0x${string}`,
  APEX_COMPLIANCE: (import.meta.env.VITE_APEX_COMPLIANCE_ADDRESS ||
    '0x682D9FF1a8b21a4bd72A96330d10B4Cf040c353F') as `0x${string}`,
  APEX_ESCROW: (import.meta.env.VITE_APEX_ESCROW_ADDRESS ||
    '0x55768C6ad3Dcc11eec00Ab0b7a6C40422BA85dA4') as `0x${string}`,
  DEPLOYER_ADMIN: (import.meta.env.VITE_DEPLOYER_ADMIN_ADDRESS ||
    '0xdabab8caadd18f2d223007f994b6bdc8f09be2d7') as `0x${string}`,
} as const;

export const ARC_EXPLORER_BASE =
  import.meta.env.VITE_ARC_EXPLORER_URL || 'https://testnet.arcscan.app';

export const ARC_RPC_OVERRIDE = import.meta.env.VITE_ARC_RPC_URL || '';

export const DEMO_RELAYER_PRIVATE_KEY = (import.meta.env.VITE_DEMO_RELAYER_KEY ||
  '') as `0x${string}` | '';

export const MOCK_USDC_ABI = MockSettlementUSDCAbiJson as Abi;
export const APEX_COMPLIANCE_ABI = ApexComplianceAbiJson as Abi;
export const APEX_ESCROW_ABI = ApexEscrowAbiJson as Abi;

export function getExplorerTxUrl(txHash: string): string {
  return `${ARC_EXPLORER_BASE}/tx/${txHash}`;
}

export function getExplorerAddressUrl(address: string): string {
  return `${ARC_EXPLORER_BASE}/address/${address}`;
}