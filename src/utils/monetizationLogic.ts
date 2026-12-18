import type { PublishedApp, SaleTransaction } from '../types/studio.ts';

export interface RevenueSplit {
  grossCents: number;
  platformFeeCents: number;
  creatorShareCents: number;
  platformFeePercent: number;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function clampPlatformFeePercent(feePercent: number): number {
  if (!Number.isFinite(feePercent)) return 15;
  return Math.min(50, Math.max(1, Math.round(feePercent)));
}

export function calculateRevenueSplit(
  priceCents: number,
  platformFeePercent = 15,
): RevenueSplit {
  const safeGross = Math.max(0, Math.round(priceCents));
  const safeFeePct = clampPlatformFeePercent(platformFeePercent);
  const platformFeeCents = Math.round((safeGross * safeFeePct) / 100);
  const creatorShareCents = safeGross - platformFeeCents;
  return {
    grossCents: safeGross,
    platformFeeCents,
    creatorShareCents,
    platformFeePercent: safeFeePct,
  };
}

export function formatCents(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  return `$${(safe / 100).toFixed(2)}`;
}

export function parseUsdToCents(rawUsd: string | number): number {
  const num = typeof rawUsd === 'number' ? rawUsd : Number(String(rawUsd).trim());
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

export function validatePublishInput(input: {
  name: string;
  creatorName: string;
  creatorEmail: string;
  priceCents: number;
  html: string;
}): ValidationResult {
  if (input.name.trim().length < 2) {
    return { valid: false, error: 'Project name must be at least 2 characters.' };
  }
  if (!Number.isFinite(input.priceCents) || input.priceCents < 0 || input.priceCents > 99900) {
    return { valid: false, error: 'Price must be between $0 (free) and $999.' };
  }
  if (input.priceCents > 0) {
    if (input.creatorName.trim().length < 2) {
      return { valid: false, error: 'Enter your creator display name (at least 2 characters).' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.creatorEmail.trim())) {
      return { valid: false, error: 'Enter a valid creator email to receive earnings.' };
    }
    if (input.priceCents < 100) {
      return { valid: false, error: 'Paid apps must be at least $1.00, or set to $0 for free.' };
    }
  }
  if (input.html.trim().length < 20) {
    return { valid: false, error: 'Generate or write HTML code before publishing.' };
  }
  return { valid: true };
}

export function validateCheckoutInput(buyerName: string, buyerEmail: string): ValidationResult {
  if (buyerName.trim().length < 2) {
    return { valid: false, error: 'Enter your name (at least 2 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim())) {
    return { valid: false, error: 'Enter a valid email address for your receipt and access link.' };
  }
  return { valid: true };
}

export function validatePayoutInput(input: {
  creatorEmail: string;
  payoutMethod: string;
  amountCents: number;
  availableCents: number;
}): ValidationResult {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.creatorEmail.trim())) {
    return { valid: false, error: 'Enter the creator email associated with your published apps.' };
  }
  if (input.payoutMethod.trim().length < 4) {
    return { valid: false, error: 'Enter payout details (e.g., PayPal email, IBAN, or bank handle).' };
  }
  if (!Number.isFinite(input.amountCents) || input.amountCents < 100) {
    return { valid: false, error: 'Minimum payout request is $1.00.' };
  }
  if (input.amountCents > input.availableCents) {
    return {
      valid: false,
      error: `Requested payout exceeds available balance (${formatCents(input.availableCents)}).`,
    };
  }
  return { valid: true };
}

export function computeMarketplaceTotals(
  published: PublishedApp[],
  transactions: SaleTransaction[],
): {
  totalApps: number;
  paidApps: number;
  totalSales: number;
  grossVolumeCents: number;
  creatorEarningsCents: number;
  platformRevenueCents: number;
} {
  let grossVolumeCents = 0;
  let creatorEarningsCents = 0;
  let platformRevenueCents = 0;

  for (const tx of transactions) {
    grossVolumeCents += tx.grossCents;
    creatorEarningsCents += tx.creatorShareCents;
    platformRevenueCents += tx.platformFeeCents;
  }

  return {
    totalApps: published.length,
    paidApps: published.filter((p) => p.priceCents > 0).length,
    totalSales: transactions.length,
    grossVolumeCents,
    creatorEarningsCents,
    platformRevenueCents,
  };
}

export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
