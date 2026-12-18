import type {
  CardBrand,
  PayoutRequest,
  SaleTransaction,
  UserWalletSummary,
} from '../types/studio.ts';
import type { ValidationResult } from './monetizationLogic.ts';

export function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function formatCardNumberInput(raw: string): string {
  const clean = digitsOnly(raw).slice(0, 19);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function detectCardBrand(cardNumber: string): CardBrand {
  const clean = digitsOnly(cardNumber);
  if (clean.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(clean)) {
    return 'Mastercard';
  }
  if (/^3[47]/.test(clean)) return 'Amex';
  return 'Card';
}

export function luhnCheck(cardNumber: string): boolean {
  const digits = digitsOnly(cardNumber);
  if (digits.length < 13 || digits.length > 19) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validateExpiry(
  expiryMonth: string,
  expiryYear: string,
  referenceDate = new Date(),
): ValidationResult {
  const mm = Number(expiryMonth.trim());
  const rawYy = expiryYear.trim();
  const yyNum = Number(rawYy.length === 2 ? `20${rawYy}` : rawYy);

  if (!Number.isInteger(mm) || mm < 1 || mm > 12) {
    return { valid: false, error: 'Enter a valid expiry month (01–12).' };
  }
  if (!Number.isInteger(yyNum) || yyNum < 2024 || yyNum > 2099) {
    return { valid: false, error: 'Enter a valid expiry year (e.g., 28 or 2028).' };
  }

  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth() + 1;
  if (yyNum < currentYear || (yyNum === currentYear && mm < currentMonth)) {
    return { valid: false, error: 'This card is expired. Use an active card.' };
  }

  return { valid: true };
}

export function validateCardInput(
  input: {
    userEmail: string;
    holderName: string;
    cardNumber: string;
    expiryMonth: string;
    expiryYear: string;
  },
  referenceDate = new Date(),
): ValidationResult {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.userEmail.trim())) {
    return { valid: false, error: 'Enter a valid wallet email address first.' };
  }
  if (input.holderName.trim().length < 2) {
    return { valid: false, error: 'Enter the cardholder name (at least 2 characters).' };
  }
  if (!luhnCheck(input.cardNumber)) {
    return { valid: false, error: 'Enter a valid 13–19 digit card number.' };
  }
  const expCheck = validateExpiry(input.expiryMonth, input.expiryYear, referenceDate);
  if (!expCheck.valid) {
    return expCheck;
  }
  return { valid: true };
}

export function maskCardNumber(cardNumber: string): {
  brand: CardBrand;
  last4: string;
  maskedNumber: string;
} {
  const clean = digitsOnly(cardNumber);
  const last4 = clean.slice(-4);
  return {
    brand: detectCardBrand(clean),
    last4,
    maskedNumber: `•••• •••• •••• ${last4}`,
  };
}

export function normalizeYearTwoDigits(rawYear: string): string {
  const clean = digitsOnly(rawYear);
  if (clean.length === 4) return clean.slice(2);
  return clean.padStart(2, '0').slice(-2);
}

export function normalizeMonthTwoDigits(rawMonth: string): string {
  const clean = digitsOnly(rawMonth);
  const num = Math.min(12, Math.max(1, Number(clean) || 1));
  return String(num).padStart(2, '0');
}

export function computeUserWalletSummary(params: {
  userEmail: string;
  ownerEmail: string;
  transactions: SaleTransaction[];
  payouts: PayoutRequest[];
}): UserWalletSummary {
  const normalized = params.userEmail.trim().toLowerCase();
  const normalizedOwner = params.ownerEmail.trim().toLowerCase();
  const isPlatformOwner = Boolean(normalized && normalized === normalizedOwner);

  let creatorEarnedCents = 0;
  let platformOwnerEarnedCents = 0;
  let matchedName = '';

  for (const tx of params.transactions) {
    if (tx.creatorEmail.toLowerCase() === normalized) {
      creatorEarnedCents += tx.creatorShareCents;
      if (!matchedName) matchedName = tx.creatorName;
    }
    if (isPlatformOwner) {
      platformOwnerEarnedCents += tx.platformFeeCents;
    }
  }

  const withdrawnCents = params.payouts
    .filter((p) => p.creatorEmail.toLowerCase() === normalized)
    .reduce((sum, p) => sum + p.amountCents, 0);

  const totalEarnedCents = creatorEarnedCents + platformOwnerEarnedCents;
  const availableCents = Math.max(0, totalEarnedCents - withdrawnCents);

  return {
    userEmail: params.userEmail.trim(),
    displayName:
      matchedName ||
      (isPlatformOwner ? 'Platform Owner' : params.userEmail.trim().split('@')[0] || 'User'),
    isPlatformOwner,
    creatorEarnedCents,
    platformOwnerEarnedCents,
    totalEarnedCents,
    withdrawnCents,
    availableCents,
  };
}
