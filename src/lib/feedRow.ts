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

export function githubRowMeta(item: GithubItem, now = Date.now()): GithubRowMeta {
  return {
    repo: `${item.owner}/${item.repo}`,
    age: relativeTime(item.createdAt, now),
  }
}
