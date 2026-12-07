/**
 * The average shown on a product: one decimal place, or null when nobody has rated it yet.
 * Takes the total of all stars and the number of ratings, as the database adds them up.
 */
export function ratingSummary(totalStars: number, count: number): { average: number | null; count: number } {
  if (count === 0) return { average: null, count: 0 };
  return { average: Math.round((totalStars / count) * 10) / 10, count };
}
