import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterTicketsByStatus,
  isReservedSiteSlug,
  isValidTicketStatus,
  resolveUniqueSiteSlug,
  sanitizeSlug,
  validateSupportMessage,
  validateTicketInput,
} from './supportLogic.ts';
import type { SupportTicket } from '../types/studio.ts';

test('validateTicketInput validates required customer fields and email format', () => {
  assert.equal(
    validateTicketInput({
      customerName: 'A',
      customerEmail: 'sara@example.com',
      subject: 'Need help',
      message: 'This is a detailed support message.',
    }).valid,
    false,
  );

  assert.equal(
    validateTicketInput({
      customerName: 'Sara',
      customerEmail: 'not-an-email',
      subject: 'Need help',
      message: 'This is a detailed support message.',
    }).valid,
    false,
  );

  assert.equal(
    validateTicketInput({
      customerName: 'Sara Ali',
      customerEmail: 'sara@example.com',
      category: 'technical',
      priority: 'high',
      subject: 'Custom domain setup',
      message: 'How can I connect my published web app to a custom domain?',
    }).valid,
    true,
  );
});

test('sanitizeSlug normalizes English and Arabic site names and guards reserved routes', () => {
  assert.equal(sanitizeSlug('LedgerPulse Revenue!'), 'ledgerpulse-revenue');
  assert.equal(sanitizeSlug('   ---   '), 'forma-app');
  assert.equal(sanitizeSlug('My Mobile App 2026'), 'my-mobile-app-2026');
  assert.equal(sanitizeSlug('متجر العطور'), 'matjar-al-otour');
  assert.equal(sanitizeSlug('مقهى بغداد'), 'maqha-baghdad');
  assert.equal(sanitizeSlug('admin'), 'admin-site');
  assert.equal(sanitizeSlug('api'), 'api-site');
  assert.equal(isReservedSiteSlug('wallet'), true);
  assert.equal(isReservedSiteSlug('my-coffee-shop'), false);
});

test('resolveUniqueSiteSlug keeps same-project slug and disambiguates collisions', () => {
  const existing = [
    { slug: 'coffee-shop', projectId: 'proj_1' },
    { slug: 'coffee-shop-2', projectId: 'proj_2' },
  ];
  // Re-publishing same project preserves its live URL
  assert.equal(resolveUniqueSiteSlug('Coffee Shop', existing, 'proj_1'), 'coffee-shop');
  // Publishing a different project with the same name gets the next clean suffix
  assert.equal(resolveUniqueSiteSlug('Coffee Shop', existing, 'proj_3'), 'coffee-shop-3');
  // Unused name stays clean
  assert.equal(resolveUniqueSiteSlug('Baghdad Store', existing, 'proj_4'), 'baghdad-store');
});

test('validateSupportMessage rejects empty or oversized input', () => {
  assert.equal(validateSupportMessage('   ').valid, false);
  assert.equal(validateSupportMessage('How do I export my mobile app?').valid, true);
  assert.equal(validateSupportMessage('a'.repeat(2001)).valid, false);
});

test('isValidTicketStatus and filterTicketsByStatus work accurately', () => {
  assert.equal(isValidTicketStatus('open'), true);
  assert.equal(isValidTicketStatus('resolved'), true);
  assert.equal(isValidTicketStatus('archived'), false);

  const sample: SupportTicket[] = [
    {
      id: 't1',
      reference: 'SUP-101',
      customerName: 'Nadia',
      customerEmail: 'nadia@example.com',
      category: 'technical',
      priority: 'normal',
      subject: 'Preview question',
      message: 'Testing preview resizing',
      status: 'open',
      createdAt: '2026-12-18T10:00:00.000Z',
      updatedAt: '2026-12-18T10:00:00.000Z',
    },
    {
      id: 't2',
      reference: 'SUP-102',
      customerName: 'Omar',
      customerEmail: 'omar@example.com',
      category: 'publishing',
      priority: 'low',
      subject: 'Published URL',
      message: 'Published URL worked great',
      status: 'resolved',
      createdAt: '2026-12-18T11:00:00.000Z',
      updatedAt: '2026-12-18T11:00:00.000Z',
    },
  ];

  assert.equal(filterTicketsByStatus(sample, 'all').length, 2);
  assert.equal(filterTicketsByStatus(sample, 'open').length, 1);
  assert.equal(filterTicketsByStatus(sample, 'resolved').length, 1);
});
