export const MIN_DEMO_TX_USD = 1;
export const MAX_DEMO_TX_USD = 10_000_000; // $10M sane corporate ceiling for demo ledger integrity
export const MAX_DEMO_TX_KES = 1_500_000_000; // ~KES 1.5B ceiling

export interface AmountValidationResult {
  ok: boolean;
  amount: number;
  message?: string;
}

/**
 * Strips negative signs, scientific notation (e/E), letters, and extra punctuation
 * while clamping formatted whole-number currency input cleanly to a safe ceiling.
 */
export function sanitizeCurrencyInput(
  raw: string,
  maxValue: number = MAX_DEMO_TX_USD
): string {
  // Reject scientific notation markers or signs by keeping digits only
  const digitsOnly = raw.replace(/[^0-9]/g, '');
  if (!digitsOnly) return '';

  // Prevent JS Number overflow before parsing (max 11 digits covers up to 99B)
  const trimmed = digitsOnly.slice(0, 11);
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed) || parsed < 0) {
    return '';
  }
  const clamped = Math.min(maxValue, Math.floor(parsed));
  return clamped.toLocaleString('en-US');
}

/**
 * Parses a formatted currency string into a finite, non-negative, bounded number.
 * Returns 0 for empty or malformed inputs.
 */
export function parseSafeAmount(
  raw: string,
  maxValue: number = MAX_DEMO_TX_USD
): number {
  const cleaned = raw.trim();
  if (!cleaned) return 0;
  // Explicitly reject negative signs or scientific notation
  if (/[-+eE]/.test(cleaned)) return 0;
  const normalized = cleaned.replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    const digitsOnly = normalized.replace(/[^0-9]/g, '').slice(0, 11);
    if (!digitsOnly) return 0;
    const fallback = Number(digitsOnly);
    return Number.isFinite(fallback) ? Math.min(maxValue, Math.max(0, fallback)) : 0;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || Number.isNaN(value) || value < 0) return 0;
  return Math.min(maxValue, Math.round(value * 100) / 100);
}

/**
 * Strict store-level financial guard run BEFORE any balance update or double-entry
 * journal entry is posted. Guarantees Trial Balance variance can never become NaN.
 */
export function validateFinancialAmount(
  amountUsd: number,
  options?: { minUsd?: number; maxUsd?: number; label?: string }
): AmountValidationResult {
  const minUsd = options?.minUsd ?? MIN_DEMO_TX_USD;
  const maxUsd = options?.maxUsd ?? MAX_DEMO_TX_USD;
  const label = options?.label ?? 'Transaction amount';

  if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd) || Number.isNaN(amountUsd)) {
    return {
      ok: false,
      amount: 0,
      message: `${label} is invalid (must be a finite numeric USD value).`,
    };
  }

  const rounded = Math.round(amountUsd * 100) / 100;

  if (rounded <= 0 || rounded < minUsd) {
    return {
      ok: false,
      amount: 0,
      message: `${label} must be at least $${minUsd.toLocaleString('en-US')}.00 USD (zero and negative amounts are rejected).`,
    };
  }

  if (rounded > maxUsd) {
    return {
      ok: false,
      amount: 0,
      message: `${label} exceeds the demo single-transaction ceiling of $${maxUsd.toLocaleString('en-US')}.00 USD.`,
    };
  }

  return { ok: true, amount: rounded };
}