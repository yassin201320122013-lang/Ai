import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeUserWalletSummary,
  detectCardBrand,
  formatCardNumberInput,
  luhnCheck,
  maskCardNumber,
  validateCardInput,
} from './walletLogic.ts';
import type { PayoutRequest, SaleTransaction } from '../types/studio.ts';

test('luhnCheck and detectCardBrand validate and classify cards accurately', () => {
  assert.equal(luhnCheck('4111 1111 1111 1111'), true);
  assert.equal(luhnCheck('5500 0000 0000 0004'), true);
  assert.equal(luhnCheck('4111 1111 1111 1112'), false);
  assert.equal(luhnCheck('12345'), false);

  assert.equal(detectCardBrand('4111111111111111'), 'Visa');
  assert.equal(detectCardBrand('5500000000000004'), 'Mastercard');
  assert.equal(detectCardBrand('378282246310005'), 'Amex');
  assert.equal(formatCardNumberInput('4111111111111111'), '4111 1111 1111 1111');
});

test('maskCardNumber exposes only last 4 digits and brand', () => {
  const masked = maskCardNumber('4111 1111 1111 4242');
  assert.equal(masked.brand, 'Visa');
  assert.equal(masked.last4, '4242');
  assert.equal(masked.maskedNumber, '•••• •••• •••• 4242');
});

test('validateCardInput checks holder, Luhn number, email, and non-expired date', () => {
  const refDate = new Date('2026-12-18T00:00:00.000Z');
  assert.equal(
    validateCardInput(
      {
        userEmail: 'yassinhelal2001@gmail.com',
        holderName: 'Yassin Helal',
        cardNumber: '4111111111111111',
        expiryMonth: '12',
        expiryYear: '28',
      },
      refDate,
    ).valid,
    true,
  );

  assert.equal(
    validateCardInput(
      {
        userEmail: 'yassinhelal2001@gmail.com',
        holderName: 'Yassin Helal',
        cardNumber: '4111111111111111',
        expiryMonth: '05',
        expiryYear: '25',
      },
      refDate,
    ).valid,
    false,
  );
});

test('computeUserWalletSummary computes creator, platform owner, and general user balances', () => {
  const txs: SaleTransaction[] = [
    {
      id: 'tx1',
      reference: 'PAY-1001',
      slug: 'app-a',
      appName: 'App A',
      creatorName: 'Nadia',
      creatorEmail: 'nadia@example.com',
      buyerName: 'Buyer',
      buyerEmail: 'buyer@example.com',
      grossCents: 2000,
      creatorShareCents: 1700,
      platformFeeCents: 300,
      platformFeePercent: 15,
      mode: 'test',
      unlockToken: 'tok_1',
      createdAt: '2026-12-18T00:00:00.000Z',
    },
  ];
  const payouts: PayoutRequest[] = [
    {
      id: 'po1',
      reference: 'WD-2001',
      creatorEmail: 'nadia@example.com',
      creatorName: 'Nadia',
      amountCents: 500,
      payoutMethod: 'Visa •••• 1111',
      status: 'completed',
      createdAt: '2026-12-18T01:00:00.000Z',
    },
  ];

  const creatorWallet = computeUserWalletSummary({
    userEmail: 'nadia@example.com',
    ownerEmail: 'yassinhelal2001@gmail.com',
    transactions: txs,
    payouts,
  });
  assert.equal(creatorWallet.isPlatformOwner, false);
  assert.equal(creatorWallet.creatorEarnedCents, 1700);
  assert.equal(creatorWallet.withdrawnCents, 500);
  assert.equal(creatorWallet.availableCents, 1200);

  const ownerWallet = computeUserWalletSummary({
    userEmail: 'yassinhelal2001@gmail.com',
    ownerEmail: 'yassinhelal2001@gmail.com',
    transactions: txs,
    payouts,
  });
  assert.equal(ownerWallet.isPlatformOwner, true);
  assert.equal(ownerWallet.platformOwnerEarnedCents, 300);
  assert.equal(ownerWallet.availableCents, 300);

  const newUserWallet = computeUserWalletSummary({
    userEmail: 'ali@example.com',
    ownerEmail: 'yassinhelal2001@gmail.com',
    transactions: txs,
    payouts,
  });
  assert.equal(newUserWallet.availableCents, 0);
  assert.equal(newUserWallet.displayName, 'ali');
});
