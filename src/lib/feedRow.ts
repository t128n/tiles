/**
 * The one meta line under a stream row, in the shape the dashboard shows it.
 * Pure: no DOM, no clock, so the row text can be tested without rendering.
 */
import { type GithubItem, relativeTime } from "./github"
import type { HnStory } from "./hn"
import { hostnameOf } from "./url"

export interface HnRowMeta {
  host: string
  points: string
  comments: string
}

export interface GithubRowMeta {
  repo: string
  age: string
}

export function hnRowMeta(story: HnStory): HnRowMeta {
  return {
    host: hostnameOf(story.url),
    points: `${story.points} points`,
    comments: story.comments === 0 ? "discuss" : `${story.comments} comments`,
  }
}

export type GithubDisplayItem =
  | { kind: "item"; item: GithubItem }
  | { kind: "burst"; key: string; items: GithubItem[] }

/**
 * Collapses 2+ releases of one repository from one UTC day into a burst row
 * at the position of its newest release. Repository items never burst.
 */
function burstKey(item: GithubItem): string {
  return `${item.owner}/${item.repo}@${item.createdAt.slice(0, 10)}`
}

export function groupGithubItems(items: GithubItem[]): GithubDisplayItem[] {
  const bursts = new Map<string, GithubItem[]>()
  for (const item of items) {
    if (item.kind !== "release") continue
    const key = burstKey(item)
    const group = bursts.get(key)
    if (group) group.push(item)
    else bursts.set(key, [item])
  }

  const seen = new Set<string>()
  const rows: GithubDisplayItem[] = []
  for (const item of items) {
    if (item.kind !== "release") {
      rows.push({ kind: "item", item })
      continue
    }
    const key = burstKey(item)
    const group = bursts.get(key) ?? []
    if (group.length < 2) {
      rows.push({ kind: "item", item })
    } else if (!seen.has(key)) {
      seen.add(key)
      rows.push({ kind: "burst", key, items: group })
    }
  }
  return rows
}

export function githubRowMeta(item: GithubItem, now = Date.now()): GithubRowMeta {
  return {
    repo: `${item.owner}/${item.repo}`,
    age: relativeTime(item.createdAt, now),
  }
}
