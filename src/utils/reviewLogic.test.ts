import test from 'node:test';
import assert from 'node:assert/strict';
import type { MarketplaceReview, PublishedApp } from '../types/studio';
import { computeRatingStats, sortMarketplaceApps, validateReviewInput } from './reviewLogic';

test('validateReviewInput rejects invalid inputs and accepts valid reviews', () => {
  assert.equal(validateReviewInput({ reviewerName: 'A', rating: 5, comment: 'Great app!' }).valid, false);
  assert.equal(validateReviewInput({ reviewerName: 'Sara', rating: 6, comment: 'Great app!' }).valid, false);
  assert.equal(validateReviewInput({ reviewerName: 'Sara', rating: 5, comment: 'Ok' }).valid, false);
  assert.equal(validateReviewInput({ reviewerName: 'Sara', rating: 5, comment: 'Very fast and clean UI!' }).valid, true);
});

test('computeRatingStats averages correctly', () => {
  const reviews: MarketplaceReview[] = [
    { id: '1', slug: 'a', reviewerName: 'Ali', rating: 5, comment: 'Nice', createdAt: '' },
    { id: '2', slug: 'a', reviewerName: 'Mona', rating: 4, comment: 'Good', createdAt: '' },
  ];
  assert.deepEqual(computeRatingStats(reviews), { avgRating: 4.5, reviewsCount: 2 });
  assert.deepEqual(computeRatingStats([]), { avgRating: 0, reviewsCount: 0 });
});

test('sortMarketplaceApps orders by top_rated and bestselling', () => {
  const base = {
    projectId: 'p',
    target: 'web' as const,
    html: '',
    creatorName: 'C',
    creatorEmail: 'c@example.com',
    priceCents: 0,
    summary: '',
    grossRevenueCents: 0,
    creatorEarningsCents: 0,
    platformFeesCents: 0,
  };
  const apps: PublishedApp[] = [
    { ...base, slug: 'a', name: 'A', publishedAt: '2026-01-01T00:00:00Z', views: 5, salesCount: 1, avgRating: 4.0, reviewsCount: 2 },
    { ...base, slug: 'b', name: 'B', publishedAt: '2026-01-02T00:00:00Z', views: 50, salesCount: 10, avgRating: 3.5, reviewsCount: 1 },
    { ...base, slug: 'c', name: 'C', publishedAt: '2026-01-03T00:00:00Z', views: 20, salesCount: 3, avgRating: 5.0, reviewsCount: 4 },
  ];
  assert.deepEqual(sortMarketplaceApps(apps, 'bestselling').map((a) => a.slug), ['b', 'c', 'a']);
  assert.deepEqual(sortMarketplaceApps(apps, 'top_rated').map((a) => a.slug), ['c', 'a', 'b']);
  assert.deepEqual(sortMarketplaceApps(apps, 'most_viewed').map((a) => a.slug), ['b', 'c', 'a']);
});
