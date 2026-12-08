import { EXPERIMENT_IDS, type ExperimentId } from "./experiments/ids"
import { SEARCH_ENGINES, type SearchEngine } from "./url"

export const SETTINGS_KEY = "tiles:settings:v1"

export type Theme = "system" | "light" | "dark"

export const GITHUB_OWNER_LIMIT = 10
export const DEFAULT_GITHUB_OWNERS = ["vercel-labs", "anomalyco"]

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/

/** Keeps the first ten valid, de-duplicated owners of an untrusted list. */
export function readOwners(value: unknown): string[] {
  if (value === undefined) return [...DEFAULT_GITHUB_OWNERS]
  if (!Array.isArray(value)) return [...DEFAULT_GITHUB_OWNERS]
  const owners: string[] = []
  for (const entry of value) {
    if (typeof entry !== "string") continue
    const owner = entry.trim()
    if (!OWNER_PATTERN.test(owner)) continue
    if (owners.some((known) => known.toLowerCase() === owner.toLowerCase())) {
      continue
    }
    owners.push(owner)
    if (owners.length === GITHUB_OWNER_LIMIT) break
  }
  return owners
}

/** Parses what the settings field holds: owners separated by commas or spaces. */
export function parseOwnerInput(text: string): string[] {
  return readOwners(
    text
      .split(/[\s,]+/)
      .map((owner) => owner.trim())
      .filter(Boolean),
  )
}

export interface AddGithubOwnersResult {
  owners: string[]
  added: string[]
  error: string | null
}

/** Validates and appends one or more comma/space-separated GitHub owners. */
export function addGithubOwners(
  current: string[],
  rawInput: string,
): AddGithubOwnersResult {
  const candidates = rawInput
    .split(/[\s,]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)

  if (candidates.length === 0) {
    return { owners: [...current], added: [], error: null }
  }

  const owners = [...current]
  const added: string[] = []
  const invalid: string[] = []
  const duplicates: string[] = []
  let capped = false

  for (const candidate of candidates) {
    if (!OWNER_PATTERN.test(candidate)) {
      invalid.push(candidate)
      continue
    }
    if (owners.some((known) => known.toLowerCase() === candidate.toLowerCase())) {
      duplicates.push(candidate)
      continue
    }
    if (owners.length >= GITHUB_OWNER_LIMIT) {
      capped = true
      break
    }
    owners.push(candidate)
    added.push(candidate)
  }

  let error: string | null = null
  if (invalid.length === 1) {
    error = `Invalid GitHub handle “${invalid[0]}”.`
  } else if (invalid.length > 1) {
    error = `Invalid GitHub handles: ${invalid.join(", ")}.`
  } else if (capped) {
    error = `Up to ${GITHUB_OWNER_LIMIT} GitHub owners can be followed.`
  } else if (duplicates.length === 1) {
    error = `“${duplicates[0]}” is already in the list.`
  } else if (duplicates.length > 1) {
    error = `Already in the list: ${duplicates.join(", ")}.`
  }

  return { owners, added, error }
}

/** Validates an http/https origin without trailing slash; "" when unconfigured. */
export function readOrbitHost(value: unknown): string {
  if (typeof value !== "string") return ""
  const trimmed = value.trim()
  if (!trimmed) return ""
  try {
    const url = new URL(trimmed)
    if (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin !== "null"
    ) {
      return url.origin
    }
  } catch {
    // Not a valid URL.
  }
  return ""
}

export function readTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

export interface Settings {
  searchEngine: SearchEngine
  theme: Theme
  openLinksInNewTab: boolean
  experiments: Partial<Record<ExperimentId, boolean>>
  /** GitHub users or organisations the tracker follows. */
  githubOwners: string[]
  /** Orbit instance origin (http/https without trailing slash). */
  orbitHost: string
  /** Scoped Orbit API key stored in localStorage. */
  orbitApiKey: string
  /** Optional Orbit workspace ID (auto-discovered when empty). */
  orbitWorkspaceId: string
  /** Side panel tab to reopen after a reload. */
  sidebarTab: ExperimentId | null
}

export const DEFAULT_SETTINGS: Settings = {
  searchEngine: "duckduckgo",
  theme: "system",
  openLinksInNewTab: false,
  experiments: {},
  githubOwners: [...DEFAULT_GITHUB_OWNERS],
  orbitHost: "",
  orbitApiKey: "",
  orbitWorkspaceId: "",
  sidebarTab: null,
}

function defaults(): Settings {
  return {
    ...DEFAULT_SETTINGS,
    experiments: {},
    githubOwners: [...DEFAULT_GITHUB_OWNERS],
  }
}

const THEMES: Theme[] = ["system", "light", "dark"]
const ENGINES = new Set(SEARCH_ENGINES.map((engine) => engine.value))

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface SettingsStoreOptions {
  storage?: StorageLike | null
}

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

type StoredSettings = Partial<Settings> & {
  experimentalHn?: unknown
  experimentalRss?: unknown
}

function readExperiments(
  candidate: StoredSettings,
): Partial<Record<ExperimentId, boolean>> {
  const experiments: Partial<Record<ExperimentId, boolean>> = {}
  if (candidate.experiments && typeof candidate.experiments === "object") {
    const stored = candidate.experiments as Record<string, unknown>
    for (const id of EXPERIMENT_IDS) {
      const value = stored[id]
      if (typeof value === "boolean") experiments[id] = value
    }
  }
  // The panel started as an RSS reader, then became the Hacker News column, and
  // the GitHub tracker had its own switch. Both now share the activity feed.
  if (experiments.feed === undefined) {
    const stored = candidate.experiments as Record<string, unknown> | undefined
    const hn = stored?.hn
    const github = stored?.github
    if (hn === true || github === true) {
      experiments.feed = true
    } else if (hn === false || github === false) {
      experiments.feed = false
    } else if (typeof candidate.experimentalHn === "boolean") {
      experiments.feed = candidate.experimentalHn
    } else if (candidate.experimentalRss === true) {
      experiments.feed = true
    }
  }
  return experiments
}

/** The Hacker News and GitHub columns are one feed now. */
function readSidebarTab(value: unknown): ExperimentId | null {
  if (value === "hn" || value === "github") return "feed"
  return EXPERIMENT_IDS.includes(value as ExperimentId)
    ? (value as ExperimentId)
    : null
}

function read(value: unknown): Settings {
  if (!value || typeof value !== "object") return defaults()
  const candidate = value as StoredSettings
  return {
    searchEngine: ENGINES.has(candidate.searchEngine as SearchEngine)
      ? (candidate.searchEngine as SearchEngine)
      : DEFAULT_SETTINGS.searchEngine,
    theme: THEMES.includes(candidate.theme as Theme)
      ? (candidate.theme as Theme)
      : DEFAULT_SETTINGS.theme,
    openLinksInNewTab:
      typeof candidate.openLinksInNewTab === "boolean"
        ? candidate.openLinksInNewTab
        : DEFAULT_SETTINGS.openLinksInNewTab,
    experiments: readExperiments(candidate),
    githubOwners: readOwners(candidate.githubOwners),
    orbitHost: readOrbitHost(candidate.orbitHost),
    orbitApiKey: readTrimmed(candidate.orbitApiKey),
    orbitWorkspaceId: readTrimmed(candidate.orbitWorkspaceId),
    sidebarTab: readSidebarTab(candidate.sidebarTab),
  }
}

export function experimentEnabled(
  settings: Settings,
  id: ExperimentId,
): boolean {
  return settings.experiments[id] === true
}

export class SettingsStore {
  value = $state.raw<Settings>(defaults())

  private storage: StorageLike | null

  constructor(options: SettingsStoreOptions = {}) {
    this.storage =
      options.storage === undefined ? browserStorage() : options.storage
    this.value = this.load()
    this.applyTheme()
  }

  private load(): Settings {
    if (!this.storage) return defaults()
    try {
      const raw = this.storage.getItem(SETTINGS_KEY)
      return raw ? read(JSON.parse(raw)) : defaults()
    } catch {
      return defaults()
    }
  }

  update(patch: Partial<Settings>): void {
    this.value = read({ ...this.value, ...patch })
    this.applyTheme()
    if (!this.storage) return
    try {
      this.storage.setItem(SETTINGS_KEY, JSON.stringify(this.value))
    } catch {
      // Settings stay in memory when storage is unavailable.
    }
  }

  reset(): void {
    this.update(DEFAULT_SETTINGS)
  }

  applyTheme(): void {
    if (typeof document === "undefined") return
    if (this.value.theme === "system") {
      delete document.documentElement.dataset.theme
    } else {
      document.documentElement.dataset.theme = this.value.theme
    }
  }
}

export function createSettingsStore(
  options: SettingsStoreOptions = {},
): SettingsStore {
  return new SettingsStore(options)
}
