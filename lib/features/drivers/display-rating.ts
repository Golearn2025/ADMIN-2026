export const STARTING_DISPLAY_RATING = 5;

export function driverReviewCount(ratingCount?: number | null): number {
  return Number(ratingCount || 0);
}

export function driverDisplayRating(
  ratingAverage?: number | null,
  ratingCount?: number | null
): number {
  return driverReviewCount(ratingCount) > 0
    ? Number(ratingAverage || 0)
    : STARTING_DISPLAY_RATING;
}

export function formatDriverDisplayRating(
  ratingAverage?: number | null,
  ratingCount?: number | null
): string {
  return driverDisplayRating(ratingAverage, ratingCount).toFixed(2);
}

export function isStartingDisplayRating(ratingCount?: number | null): boolean {
  return driverReviewCount(ratingCount) === 0;
}
