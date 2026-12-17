export function attractionReviewKey(locationHint: string, slug: string) {
  return `attraction:${encodeURIComponent(locationHint.toLowerCase())}:${slug}`;
}
