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
  /** Release name or tag for releases; empty for repository items. */
  label: string
  age: string
}

export function hnRowMeta(story: HnStory): HnRowMeta {
  return {
    host: hostnameOf(story.url),
    points: `${story.points} points`,
    comments: story.comments === 0 ? "discuss" : `${story.comments} comments`,
  }
}

/**
 * Keeps only the newest release of each repository per UTC day; later
 * same-day releases are filtered out. Repository items are never filtered.
 * Input is newest-first, so the first occurrence per key wins.
 */
export function collapseSameDayReleases(items: GithubItem[]): GithubItem[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    if (item.kind !== "release") return true
    const key = `${item.owner}/${item.repo}@${item.createdAt.slice(0, 10)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function githubRowMeta(item: GithubItem, now = Date.now()): GithubRowMeta {
  return {
    repo: `${item.owner}/${item.repo}`,
    label: item.kind === "release" ? item.title : "",
    age: relativeTime(item.createdAt, now),
  }
}
