/** Formatting for the full-width activity feed. The TL;DR links live in ai.ts. */

import type { GithubError } from "./github"

export function formatStars(stars: number): string {
  if (stars >= 1000) {
    const value = stars / 1000
    const rounded = value >= 10 ? Math.round(value) : Number(value.toFixed(1))
    return `${rounded}k`
  }
  return String(stars)
}

function ownerList(owners: string[]): string {
  if (owners.length <= 2) return owners.join(" and ")
  return `${owners.slice(0, -1).join(", ")} and ${owners[owners.length - 1]}`
}

/**
 * One intelligible line for a failed GitHub refresh instead of the same
 * generic sentence repeated once per failing owner: identical messages are
 * merged and name every owner they hit, distinct messages stay distinct,
 * and a message that already names its owner is shown as-is.
 */
export function summarizeGithubErrors(errors: GithubError[]): string {
  const groups = new Map<string, string[]>()
  for (const error of errors) {
    const message = error.message.trim()
    const owners = groups.get(message) ?? []
    if (!owners.includes(error.owner)) owners.push(error.owner)
    groups.set(message, owners)
  }

  const phrases: string[] = []
  for (const [message, owners] of groups) {
    if (message && owners.some((owner) => message.includes(owner))) {
      phrases.push(message)
    } else {
      const base = (message || "Couldn’t load GitHub").replace(/\.+$/, "")
      phrases.push(`${base} for ${ownerList(owners)}.`)
    }
  }
  return phrases.join(" ")
}
