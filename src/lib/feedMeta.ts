/** Formatting for the full-width activity feed. The TL;DR links live in ai.ts. */

export function formatStars(stars: number): string {
  if (stars >= 1000) {
    const value = stars / 1000
    const rounded = value >= 10 ? Math.round(value) : Number(value.toFixed(1))
    return `${rounded}k`
  }
  return String(stars)
}
