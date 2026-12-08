import { experimentEnabled, type Settings } from "../settings.svelte"
import type { ExperimentId } from "./ids"
import { calculator } from "./calculator"

export type SearchResolution =
  | { kind: "navigate"; href: string; hint: string | null }
  | { kind: "copy"; value: string; hint: string }

export interface SearchContext {
  settings: Settings
}

/**
 * One switchable feature. It declares what the settings pane shows and may
 * implement the search capability the overlay hosts.
 */
export interface ExperimentDefinition {
  id: ExperimentId
  title: string
  description: string
  /** Extra words the settings search should match. */
  terms: string[]
  /** The experiment renders in the sidebar. */
  column?: boolean
  resolveSearch?: (
    query: string,
    context: SearchContext,
  ) => SearchResolution | null
}

const feed: ExperimentDefinition = {
  id: "feed",
  title: "Activity feed",
  description:
    "Hacker News front page stories and GitHub releases in one column, newest first.",
  terms: [
    "activity",
    "feed",
    "hacker news",
    "news",
    "github",
    "releases",
    "repositories",
    "owners",
    "column",
  ],
  column: true,
}

const pasteLinks: ExperimentDefinition = {
  id: "paste-links",
  title: "Paste links",
  description:
    "Add several links at once by pasting a list of URLs into Add link.",
  terms: ["paste", "bulk", "multiple", "clipboard", "links"],
}

const orbit: ExperimentDefinition = {
  id: "orbit",
  title: "Orbit",
  description: "Open tasks from your Orbit workspace in a side column.",
  terms: ["orbit", "tasks", "api"],
  column: true,
}

/** Registry order is also the order search experiments are tried. */
export const EXPERIMENTS: ExperimentDefinition[] = [
  feed,
  calculator,
  pasteLinks,
  orbit,
]

/** Enabled experiments that render in the sidebar, in registry order. */
export function activeColumns(settings: Settings): ExperimentDefinition[] {
  return EXPERIMENTS.filter(
    (experiment) => experiment.column && experimentEnabled(settings, experiment.id),
  )
}
