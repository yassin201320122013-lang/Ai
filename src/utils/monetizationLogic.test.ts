import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRevenueSplit,
  clampPlatformFeePercent,
  computeMarketplaceTotals,
  escapeHtmlText,
  formatCents,
  parseUsdToCents,
  validateCheckoutInput,
  validatePayoutInput,
  validatePublishInput,
} from './monetizationLogic.ts';
import type { PublishedApp, SaleTransaction } from '../types/studio.ts';

test('calculateRevenueSplit divides gross cents cleanly into creator and platform shares', () => {
  const split = calculateRevenueSplit(2000, 15);
  assert.equal(split.grossCents, 2000);
  assert.equal(split.platformFeeCents, 300);
  assert.equal(split.creatorShareCents, 1700);
  assert.equal(split.platformFeeCents + split.creatorShareCents, split.grossCents);

  const oddSplit = calculateRevenueSplit(1999, 15);
  assert.equal(oddSplit.platformFeeCents + oddSplit.creatorShareCents, 1999);
});

test('clampPlatformFeePercent and formatCents handle boundaries', () => {
  assert.equal(clampPlatformFeePercent(0), 1);
  assert.equal(clampPlatformFeePercent(80), 50);
  assert.equal(clampPlatformFeePercent(15), 15);
  assert.equal(formatCents(1900), '$19.00');
  assert.equal(parseUsdToCents('19.99'), 1999);
  assert.equal(parseUsdToCents('0'), 0);
});

test('validatePublishInput enforces creator details and pricing bounds', () => {
  assert.equal(
    validatePublishInput({
      name: 'My App',
      creatorName: 'A',
      creatorEmail: 'creator@example.com',
      priceCents: 1900,
      html: '<html><body>Valid app HTML</body></html>',
    }).valid,
    false,
  );

  assert.equal(
    validatePublishInput({
      name: 'My App',
      creatorName: 'Yassin',
      creatorEmail: 'creator@example.com',
      priceCents: 50,
      html: '<html><body>Valid app HTML</body></html>',
    }).valid,
    false,
  );

  assert.equal(
    validatePublishInput({
      name: 'My App',
      creatorName: 'Yassin',
      creatorEmail: 'creator@example.com',
      priceCents: 1900,
      html: '<html><body>Valid app HTML</body></html>',
    }).valid,
    true,
  );

  assert.equal(
    validatePublishInput({
      name: 'Free Site',
      creatorName: '',
      creatorEmail: '',
      priceCents: 0,
      html: '<html><body>Valid free website HTML</body></html>',
    }).valid,
    true,
  );
});

test('validateCheckoutInput and validatePayoutInput enforce valid amounts', () => {
  assert.equal(validateCheckoutInput('Sara', 'bad-email').valid, false);
  assert.equal(validateCheckoutInput('Sara Ali', 'sara@example.com').valid, true);

  assert.equal(
    validatePayoutInput({
      creatorEmail: 'creator@example.com',
      payoutMethod: 'PayPal creator@example.com',
      amountCents: 2500,
      availableCents: 2000,
    }).valid,
    false,
  );

  assert.equal(
    validatePayoutInput({
      creatorEmail: 'creator@example.com',
      payoutMethod: 'PayPal creator@example.com',
      amountCents: 1500,
      availableCents: 2000,
    }).valid,
    true,
  );
});

test('computeMarketplaceTotals and escapeHtmlText behave deterministically', () => {
  const apps: PublishedApp[] = [
    {
      slug: 'app-1',
      projectId: 'p1',
      name: 'App 1',
      target: 'web',
      html: '<html></html>',
      publishedAt: '2026-12-18T10:00:00.000Z',
      views: 5,
      creatorName: 'Yassin',
      creatorEmail: 'yassin@example.com',
      priceCents: 2000,
      summary: 'Paid web app',
      salesCount: 1,
      grossRevenueCents: 2000,
      creatorEarningsCents: 1700,
      platformFeesCents: 300,
    },
  ];
  const txs: SaleTransaction[] = [
    {
      id: 'tx1',
      reference: 'PAY-1001',
      slug: 'app-1',
      appName: 'App 1',
      creatorName: 'Yassin',
      creatorEmail: 'yassin@example.com',
      buyerName: 'Buyer',
      buyerEmail: 'buyer@example.com',
      grossCents: 2000,
      creatorShareCents: 1700,
      platformFeeCents: 300,
      platformFeePercent: 15,
      mode: 'test',
      unlockToken: 'tok_123',
      createdAt: '2026-12-18T10:00:00.000Z',
    },
  ];

  const totals = computeMarketplaceTotals(apps, txs);
  assert.equal(totals.totalApps, 1);
  assert.equal(totals.paidApps, 1);
  assert.equal(totals.grossVolumeCents, 2000);
  assert.equal(totals.creatorEarningsCents, 1700);
  assert.equal(totals.platformRevenueCents, 300);

  assert.equal(escapeHtmlText('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
});
