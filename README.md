# Zawira — Dual-Mode B2B Cross-Border Trade Settlement & Programmable Escrow

Interactive frontend prototype and live **Arc Testnet** integration showcasing **Zawira** — a B2B cross-border payment and programmable trade escrow platform built for African SME importers paying suppliers in China (RMB) and the UAE (AED) with zero crypto jargon ("Web 2.5" UX abstraction).

---

## Demo Architecture & Production Security Boundary

> **Important Note for CTOs, VCs, Banking Partners & Grant Reviewers:**  
> This repository is a **public, frontend-only Vite + React + TypeScript + Arc Testnet prototype** designed for zero-friction live product walkthroughs. It intentionally contains **no backend server, no production database, and no production private keys or customer PII**.

### 1. What Is Live on Arc Testnet (Chain ID 5042002)
- **Audited Prototype Smart Contracts** (194 Foundry tests passed, deployed on Arc Testnet with native USDC gas and <0.5s finality):
  - `ApexEscrow`: https://testnet.arcscan.app/address/0x55768C6ad3Dcc11eec00Ab0b7a6C40422BA85dA4
  - `ApexCompliance`: https://testnet.arcscan.app/address/0x682D9FF1a8b21a4bd72A96330d10B4Cf040c353F
  - `MockSettlementUSDC` (`zUSDC`, 6 decimals): https://testnet.arcscan.app/address/0x781e701fA64028fD38DE6DfB4339Bc7a2E8Cdcc3
- **Live Onchain Reads & Execution:** Real `viem` calls to Arc Testnet when a browser wallet (MetaMask / Rabby) or optional testnet-only burner key (`VITE_DEMO_RELAYER_KEY`) is configured, with automatic fallback to **Sim Mode** when absent.
- **Deterministic 12-State Escrow Machine:** State transitions (`CREATED` through `SETTLED_RELEASED`, `SETTLED_REFUNDED`, `SETTLED_SPLIT`, `QUARANTINED_COMPLIANCE`) are enforced both onchain and in `src/engine/stateMachine.ts`.

### 2. What Is Intentionally Client-Side / Simulated (For Frictionless Demos)
- **Browser Persistence (`localStorage`):** Corporate wallet balances, double-entry ledger journals (`$0.00` variance enforced client-side), FR-11 cash-out guardrails (T+14 idle-trust sweep, 24h bank whitelist cooling-off lock, 70% cross-border ratio gate, KEPSS after-hours queue), and Apex Trade Score telemetry persist locally per browser and reset in 1 click via **Demo Controls -> Reset Demo State**.
- **Demo Accounts & 1-Click Role Switching:** Pre-seeded corporate entities (Savannah Hardware, Al-Futtaim Industrial, Shenzhen SunPeak), Tier B Logistics Gatekeepers (Baiyun Consolidation Hub, Kilindini Maritime Clearing), and a clearly marked **throwaway testnet demo Admin login** (`ZawiraDemo2026!`) allow instant walkthroughs without backend provisioning or demo lockouts.
- **Simulated Off-Chain Integrations:** Tier-1 Kenyan bank webhooks (`NCBA`, `Equity`, `Family Bank`), Meta WhatsApp HMAC-SHA256 out-of-band 2FA, Multi-OTC RFQ quotes, SmileID KYB, TRM Labs 3-hop TOCTOU screening, Notabene FATF Travel Rule (IVMS 101), KRA eTIMS / IDF 2026 fiscalized tax invoices, and Circle USYC ATM / Morpho ERC-4626 vault flows are deterministically simulated in TypeScript.
- **Strictly Gated Phase 2/3 Previews:**
  - **Bucket B Client Escrow Float Yield (`Acct 4090`)** is hard-locked at **`$0.00`** in Phase 1 (Kenya VASP Act No. 20 of 2025 & Legal Notice No. 134 no-encumbrance compliance) and gated behind an explicit Admin preview toggle.
  - **Phase 3 20/80 eBL Smart LC** (`Apex Trade Score`) is badged **External Credit Decoupling** — Zawira never lends off its own balance sheet.

### 3. What Moves to Gate 2-3 Production Architecture (Before Mainnet Launch)
- **Server-Side Identity & RBAC:** Hardware FIDO2/WebAuthn assertion verification, short-lived server-issued sessions, Maker-Checker policy enforcement, and API rate limiting in a hardened backend service (zero client-side authentication).
- **Tier-1 Bank Settlement Security:** Mutual TLS (mTLS) + HMAC-verified ISO 20022 `camt.054` webhooks paired with **mandatory independent bank balance re-query** prior to minting or crediting any corporate trust balance.
- **Key Management & Custody Elimination:** **AWS Nitro Enclaves / KMS HSM** signing isolation, **Circle Modular Wallets & Gas Station** (completely eliminating any frontend relayer key), and hardware 2-of-3 multi-sig arbitration keys.
- **Immutable Compliance & Ledger Storage:** PostgreSQL serializable double-entry ledger + AWS S3 Object Lock (WORM Compliance Mode) 7-year audit retention under Kenya Legal Notice No. 134 Regulation 22.
- **Independent Security Audits:** Full smart-contract and protocol audits (**Trail of Bits / CertiK / OpenZeppelin**) + penetration testing prior to CBK/CMA production go-live.

---

## Local Development

    npm install
    Copy-Item .env.example .env
    npm run dev

### Environment Variables (`.env.example`)
Only public Arc Testnet contract addresses and optional testnet endpoints are referenced via `VITE_*`. Leave `VITE_DEMO_RELAYER_KEY` blank to use a connected browser wallet or zero-setup **Sim Mode**. Never commit `.env` or any real private keys.

## Production Build

    npx tsc --noEmit
    npm run build