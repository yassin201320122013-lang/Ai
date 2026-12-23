import type { MarketplaceReview, PublishedApp } from '../types/studio';

export type MarketplaceSortBy = 'newest' | 'bestselling' | 'top_rated' | 'most_viewed';

export function validateReviewInput(input: {
  reviewerName: string;
  rating: number;
  comment: string;
}): { valid: boolean; error?: string } {
  const name = input.reviewerName.trim();
  const comment = input.comment.trim();
  const rating = Math.round(Number(input.rating));

  if (name.length < 2 || name.length > 60) {
    return { valid: false, error: 'Enter your name (2–60 characters).' };
  }
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return { valid: false, error: 'Select a star rating between 1 and 5.' };
  }
  if (comment.length < 4 || comment.length > 400) {
    return { valid: false, error: 'Write a short review comment (4–400 characters).' };
  }
  return { valid: true };
}

export function computeRatingStats(reviews: MarketplaceReview[]): {
  avgRating: number;
  reviewsCount: number;
} {
  if (reviews.length === 0) {
    return { avgRating: 0, reviewsCount: 0 };
  }
  const total = reviews.reduce((sum, r) => sum + Math.min(5, Math.max(1, r.rating)), 0);
  return {
    avgRating: Number((total / reviews.length).toFixed(1)),
    reviewsCount: reviews.length,
  };
}

export function sortMarketplaceApps(
  apps: PublishedApp[],
  sortBy: MarketplaceSortBy,
): PublishedApp[] {
  const copy = [...apps];
  if (sortBy === 'bestselling') {
    return copy.sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0) || (b.views || 0) - (a.views || 0));
  }
  if (sortBy === 'top_rated') {
    return copy.sort(
      (a, b) =>
        (b.avgRating || 0) - (a.avgRating || 0) ||
        (b.reviewsCount || 0) - (a.reviewsCount || 0) ||
        (b.salesCount || 0) - (a.salesCount || 0),
    );
  }
  if (sortBy === 'most_viewed') {
    return copy.sort((a, b) => (b.views || 0) - (a.views || 0));
  }
  return copy.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
}
