import type { GithubItem } from "./github"
import type { HnStory } from "./hn"

/**
 * One row of the activity feed. The sources stay apart so each row can render
 * its own links; the feed is only merged and ordered here.
 */
export type FeedEntry =
  | { source: "github"; id: string; createdAt: number; item: GithubItem }
  | { source: "hn"; id: string; createdAt: number; story: HnStory }

/** Undated entries sort behind everything that has a date. */
const UNDATED = 0

function githubTime(item: GithubItem): number {
  const time = Date.parse(item.createdAt)
  return Number.isFinite(time) ? time : UNDATED
}

/**
 * Merges GitHub releases and repositories with Hacker News stories, newest
 * first. Duplicates inside one source keep their first occurrence, which is the
 * newest because both sources arrive sorted by time.
 */
export function mergeFeed(
  github: GithubItem[],
  stories: HnStory[],
): FeedEntry[] {
  const entries: FeedEntry[] = []
  const seen = new Set<string>()

  for (const item of github) {
    const id = `github:${item.id}`
    if (seen.has(id)) continue
    seen.add(id)
    entries.push({
      source: "github",
      id,
      createdAt: githubTime(item),
      item,
    })
  }

  for (const story of stories) {
    const id = `hn:${story.id}`
    if (seen.has(id)) continue
    seen.add(id)
    entries.push({
      source: "hn",
      id,
      createdAt: story.createdAt ?? UNDATED,
      story,
    })
  }

  return entries.sort((a, b) => b.createdAt - a.createdAt)
}
