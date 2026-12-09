import {
  createPublicClient,
  createWalletClient,
  custom,
  formatUnits,
  http,
  keccak256,
  parseUnits,
  stringToHex,
  type Address,
  type Hash,
  type WalletClient,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  APEX_COMPLIANCE_ABI,
  APEX_ESCROW_ABI,
  ARC_RPC_OVERRIDE,
  ARC_TESTNET_CHAIN,
  CONTRACT_ADDRESSES,
  DEMO_RELAYER_PRIVATE_KEY,
  MOCK_USDC_ABI,
  getExplorerTxUrl,
} from '@/config/contracts';
import type { DisputeOutcome, Incoterm, OnchainTxRecord, TradeMode } from '@/types/domain';

export type SignerMode = 'BROWSER_WALLET' | 'ENV_RELAYER' | 'SIMULATED_FALLBACK';

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

const rpcTransport = ARC_RPC_OVERRIDE ? http(ARC_RPC_OVERRIDE) : http();

export const arcPublicClient = createPublicClient({
  chain: ARC_TESTNET_CHAIN,
  transport: rpcTransport,
});

function buildSimTxHash(tag: string): Hash {
  return keccak256(stringToHex(`ZAWIRA-ARC-SIM-${tag}-${Date.now()}-${Math.random()}`));
}

const mapMode = (m: TradeMode) => (m === 'MODE_1_DIRECT' ? 0 : 1);
const mapIncoterm = (i: Incoterm) =>
  i === 'FOB_LOADING_PORT' ? 0 : i === 'DAP_BUYER_WAREHOUSE' ? 1 : 2;
const mapOutcome = (o: DisputeOutcome) =>
  o === 'FULL_RELEASE' ? 1 : o === 'FULL_REFUND' ? 2 : o === 'PROPORTIONAL_SPLIT' ? 3 : 0;

export class ArcEscrowService {
  private mode: SignerMode = 'SIMULATED_FALLBACK';
  private walletClient: WalletClient | null = null;
  private accountAddress: Address | null = null;

  constructor() {
    if (DEMO_RELAYER_PRIVATE_KEY && DEMO_RELAYER_PRIVATE_KEY.startsWith('0x')) {
      try {
        const account = privateKeyToAccount(DEMO_RELAYER_PRIVATE_KEY);
        this.accountAddress = account.address;
        this.walletClient = createWalletClient({
          account,
          chain: ARC_TESTNET_CHAIN,
          transport: rpcTransport,
        });
        this.mode = 'ENV_RELAYER';
      } catch {
        this.mode = 'SIMULATED_FALLBACK';
      }
    }
  }

  getStatus() {
    return {
      mode: this.mode,
      address: this.accountAddress ?? CONTRACT_ADDRESSES.DEPLOYER_ADMIN,
      chainName: ARC_TESTNET_CHAIN.name,
      chainId: ARC_TESTNET_CHAIN.id,
      hasBrowserWallet: typeof window !== 'undefined' && Boolean(window.ethereum),
      hasEnvRelayer: Boolean(DEMO_RELAYER_PRIVATE_KEY),
    };
  }

  setSimulatedMode() {
    this.mode = 'SIMULATED_FALLBACK';
    this.walletClient = null;
  }

  async connectBrowserWallet(): Promise<{ ok: boolean; address?: Address; error?: string }> {
    if (typeof window === 'undefined' || !window.ethereum) {
      return {
        ok: false,
        error: 'No browser wallet detected. Running smoothly in Simulated Fallback Mode.',
      };
    }
    try {
      const accounts = (await window.ethereum.request({
        method: 'eth_requestAccounts',
      })) as Address[];
      if (!accounts?.length) return { ok: false, error: 'Wallet connection cancelled.' };

      const chainHex = `0x${ARC_TESTNET_CHAIN.id.toString(16)}`;
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: chainHex }],
        });
      } catch (err: unknown) {
        if ((err as { code?: number })?.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: chainHex,
                chainName: ARC_TESTNET_CHAIN.name,
                nativeCurrency: ARC_TESTNET_CHAIN.nativeCurrency,
                rpcUrls: [ARC_RPC_OVERRIDE || ARC_TESTNET_CHAIN.rpcUrls.default.http[0]],
                blockExplorerUrls: ['https://testnet.arcscan.app'],
              },
            ],
          });
        }
      }

      this.accountAddress = accounts[0];
      this.walletClient = createWalletClient({
        account: accounts[0],
        chain: ARC_TESTNET_CHAIN,
        transport: custom(window.ethereum),
      });
      this.mode = 'BROWSER_WALLET';
      return { ok: true, address: accounts[0] };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Wallet error.' };
    }
  }

  async fetchDemoUsdcBalance(address?: Address): Promise<number> {
    const target = address ?? this.accountAddress ?? CONTRACT_ADDRESSES.DEPLOYER_ADMIN;
    try {
      const raw = (await arcPublicClient.readContract({
        address: CONTRACT_ADDRESSES.MOCK_USDC,
        abi: MOCK_USDC_ABI,
        functionName: 'balanceOf',
        args: [target],
      })) as bigint;
      return Number(formatUnits(raw, 6));
    } catch {
      return 250_000;
    }
  }

  async fetchOnchainTradeCount(): Promise<number> {
    try {
      const count = (await arcPublicClient.readContract({
        address: CONTRACT_ADDRESSES.APEX_ESCROW,
        abi: APEX_ESCROW_ABI,
        functionName: 'tradeCount',
      })) as bigint;
      return Number(count);
    } catch {
      return 0;
    }
  }

  private async write(params: {
    actionLabel: string;
    address: Address;
    abi: typeof APEX_ESCROW_ABI;
    functionName: string;
    args: readonly unknown[];
    gas?: bigint;
  }): Promise<{ tx: OnchainTxRecord; liveSucceeded: boolean }> {
    const nowIso = new Date().toISOString();
    if (this.mode !== 'SIMULATED_FALLBACK' && this.walletClient && this.accountAddress) {
      try {
        const hash = await this.walletClient.writeContract({
          account: this.accountAddress,
          chain: ARC_TESTNET_CHAIN,
          address: params.address,
          abi: params.abi,
          functionName: params.functionName,
          args: params.args,
          ...(params.gas ? { gas: params.gas } : {}),
        });
        await arcPublicClient.waitForTransactionReceipt({ hash });
        return {
          liveSucceeded: true,
          tx: {
            id: `TX-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            action: params.actionLabel,
            txHash: hash,
            mode: 'LIVE_ARC_TESTNET',
            timestamp: nowIso,
            explorerUrl: getExplorerTxUrl(hash),
            gasToken: 'USDC (Native Arc Gas)',
          },
        };
      } catch (err) {
        const reason = err instanceof Error ? err.message.slice(0, 120) : 'Wallet/RPC error';
        const simHash = buildSimTxHash(params.functionName);
        return {
          liveSucceeded: false,
          tx: {
            id: `TX-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            action: params.actionLabel,
            txHash: simHash,
            mode: 'SIMULATED_FALLBACK',
            timestamp: nowIso,
            explorerUrl: getExplorerTxUrl(simHash),
            gasToken: 'USDC (Native Arc Gas)',
            note: `Simulated fallback (${reason})`,
          },
        };
      }
    }

    const simHash = buildSimTxHash(params.functionName);
    return {
      liveSucceeded: false,
      tx: {
        id: `TX-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        action: params.actionLabel,
        txHash: simHash,
        mode: 'SIMULATED_FALLBACK',
        timestamp: nowIso,
        explorerUrl: getExplorerTxUrl(simHash),
        gasToken: 'USDC (Native Arc Gas)',
        note: 'Simulated Ledger Mode — Connect Arc Testnet Wallet for live tx',
      },
    };
  }

  async mintDemoUsdc(amountUsd: number, recipient?: Address) {
    const target = recipient ?? this.accountAddress ?? CONTRACT_ADDRESSES.DEPLOYER_ADMIN;
    return this.write({
      actionLabel: `Mint $${amountUsd.toLocaleString()} Demo zUSDC (faucetMint)`,
      address: CONTRACT_ADDRESSES.MOCK_USDC,
      abi: MOCK_USDC_ABI,
      functionName: 'faucetMint',
      args: [target, parseUnits(amountUsd.toFixed(2), 6)],
    });
  }

  async createOrderOnchain(p: {
    mode: TradeMode;
    incoterm: Incoterm;
    seller: Address;
    consolidator: Address;
    clearingAgent: Address;
    arbitrator: Address;
    principalUsd: number;
    fxFeeUsd: number;
    escrowFeeUsd: number;
    inspectionWindowHours: number;
  }) {
    const res = await this.write({
      actionLabel: `ApexEscrow.createOrder ($${p.principalUsd.toLocaleString()})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'createOrder',
      args: [
        mapMode(p.mode),
        mapIncoterm(p.incoterm),
        p.seller,
        p.consolidator,
        p.clearingAgent,
        p.arbitrator,
        parseUnits(p.principalUsd.toFixed(2), 6),
        parseUnits(p.fxFeeUsd.toFixed(2), 6),
        parseUnits(p.escrowFeeUsd.toFixed(2), 6),
        BigInt(p.inspectionWindowHours * 3600),
      ],
    });
    const onchainTradeId = res.liveSucceeded ? await this.fetchOnchainTradeCount() : undefined;
    return { ...res, onchainTradeId };
  }

  async fundOrderOnchain(p: {
    tradeId: number;
    totalApprovalUsd: number;
    ivms101Hash: `0x${string}`;
    isPartialTopUp?: boolean;
  }) {
    if (this.mode !== 'SIMULATED_FALLBACK' && this.walletClient) {
      await this.write({
        actionLabel: `Approve $${p.totalApprovalUsd.toLocaleString()} zUSDC`,
        address: CONTRACT_ADDRESSES.MOCK_USDC,
        abi: MOCK_USDC_ABI,
        functionName: 'approve',
        args: [CONTRACT_ADDRESSES.APEX_ESCROW, parseUnits(p.totalApprovalUsd.toFixed(2), 6)],
      });
    }
    return this.write({
      actionLabel: `ApexEscrow.fundOrder (#${p.tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'fundOrder',
      args: [BigInt(p.tradeId), p.ivms101Hash],
      ...(p.isPartialTopUp ? { gas: 450_000n } : {}),
    });
  }

  async settleDirectOnchain(p: {
    seller: Address;
    principalUsd: number;
    fxFeeUsd: number;
    ivms101Hash: `0x${string}`;
  }) {
    if (this.mode !== 'SIMULATED_FALLBACK' && this.walletClient) {
      await this.write({
        actionLabel: `Approve $${(p.principalUsd + p.fxFeeUsd).toLocaleString()} zUSDC`,
        address: CONTRACT_ADDRESSES.MOCK_USDC,
        abi: MOCK_USDC_ABI,
        functionName: 'approve',
        args: [
          CONTRACT_ADDRESSES.APEX_ESCROW,
          parseUnits((p.principalUsd + p.fxFeeUsd).toFixed(2), 6),
        ],
      });
    }
    return this.write({
      actionLabel: `ApexEscrow.settleDirect ($${p.principalUsd.toLocaleString()} Mode 1 Atomic)`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'settleDirect',
      args: [
        p.seller,
        parseUnits(p.principalUsd.toFixed(2), 6),
        parseUnits(p.fxFeeUsd.toFixed(2), 6),
        p.ivms101Hash,
      ],
    });
  }

  submitOriginAttestationOnchain = (tradeId: number, hash: `0x${string}`) =>
    this.write({
      actionLabel: `ApexEscrow.submitOriginAttestation (#${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'submitOriginAttestation',
      args: [BigInt(tradeId), hash],
    });

  extendCustomsHoldOnchain = (tradeId: number, hash: `0x${string}`) =>
    this.write({
      actionLabel: `ApexEscrow.extendCustomsHold (+30d #${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'extendCustomsHold',
      args: [BigInt(tradeId), hash],
    });

  submitArrivalAttestationOnchain = (tradeId: number, hash: `0x${string}`) =>
    this.write({
      actionLabel: `ApexEscrow.submitArrivalAttestation (#${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'submitArrivalAttestation',
      args: [BigInt(tradeId), hash],
    });

  confirmDeliveryAndReleaseOnchain = (tradeId: number) =>
    this.write({
      actionLabel: `ApexEscrow.confirmDeliveryAndRelease (#${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'confirmDeliveryAndRelease',
      args: [BigInt(tradeId)],
    });

  claimTimeoutRefundOnchain = (tradeId: number) =>
    this.write({
      actionLabel: `ApexEscrow.claimTimeoutRefund (Option B #${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'claimTimeoutRefund',
      args: [BigInt(tradeId)],
    });

  raiseDisputeOnchain = (tradeId: number, hash: `0x${string}`) =>
    this.write({
      actionLabel: `ApexEscrow.raiseDispute (#${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'raiseDispute',
      args: [BigInt(tradeId), hash],
    });

  submitDisputeEvidenceOnchain = (tradeId: number, hash: `0x${string}`) =>
    this.write({
      actionLabel: `ApexEscrow.submitDisputeEvidence (#${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'submitDisputeEvidence',
      args: [BigInt(tradeId), hash],
    });

  signDisputeRulingOnchain = (tradeId: number, outcome: DisputeOutcome, sellerBps: number) =>
    this.write({
      actionLabel: `ApexEscrow.signDisputeRuling (${outcome} ${sellerBps / 100}% #${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'signDisputeRuling',
      args: [BigInt(tradeId), mapOutcome(outcome), sellerBps],
    });

  quarantineTradeOnchain = (tradeId: number, reason: string) =>
    this.write({
      actionLabel: `ApexEscrow.quarantineTrade (TOCTOU Freeze #${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'quarantineTrade',
      args: [BigInt(tradeId), reason],
    });

  resolveQuarantineOnchain = (tradeId: number, dest: Address, regHash: `0x${string}`) =>
    this.write({
      actionLabel: `ApexEscrow.resolveQuarantine (#${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'resolveQuarantine',
      args: [BigInt(tradeId), dest, regHash],
    });

  setComplianceSanctionOnchain = (actor: Address, sanctioned: boolean) =>
    this.write({
      actionLabel: `ApexCompliance.setSanctioned(${sanctioned})`,
      address: CONTRACT_ADDRESSES.APEX_COMPLIANCE,
      abi: APEX_COMPLIANCE_ABI,
      functionName: 'setSanctioned',
      args: [actor, sanctioned],
    });

  demoAdvanceTimeOnchain = (tradeId: number, seconds: number) =>
    this.write({
      actionLabel: `ApexEscrow.demoAdvanceTime (+${Math.round(seconds / 3600)}h #${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'demoAdvanceTime',
      args: [BigInt(tradeId), BigInt(seconds)],
    });

  cancelOrderOnchain = (tradeId: number) =>
    this.write({
      actionLabel: `ApexEscrow.cancelOrder (#${tradeId})`,
      address: CONTRACT_ADDRESSES.APEX_ESCROW,
      abi: APEX_ESCROW_ABI,
      functionName: 'cancelOrder',
      args: [BigInt(tradeId)],
    });
}

export const arcEscrowService = new ArcEscrowService();