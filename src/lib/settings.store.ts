import { Observable } from "./observable"
import { SEARCH_ENGINES, type SearchEngine } from "./url"
import {
  AI_PROVIDERS,
  DEFAULT_AI_PROMPTS,
  DEFAULT_AI_PROVIDER,
  type AiPrompts,
} from "./ai"
import {
  PALETTE_VAR_NAMES,
  paletteVariables,
  readPalette,
  schemeOf,
  type Palette,
} from "./theme-palette"

export const SETTINGS_KEY = "tiles:settings:v1"

export type Theme = "system" | "light" | "dark"

export const GITHUB_OWNER_LIMIT = 10
export const DEFAULT_GITHUB_OWNERS = [
  "vercel-labs",
  "anomalyco",
  "coollabsio",
  "anthropics",
  "openai",
  "pithings",
  "prime-radiant-inc",
  "R44VC0RP",
  "kitlangton",
]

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
  const overCap: string[] = []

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
      overCap.push(candidate)
      continue
    }
    owners.push(candidate)
    added.push(candidate)
  }

  const parts: string[] = []
  if (invalid.length === 1) {
    parts.push(`Invalid GitHub handle “${invalid[0]}”`)
  } else if (invalid.length > 1) {
    parts.push(`Invalid GitHub handles: ${invalid.join(", ")}`)
  }
  if (duplicates.length === 1) {
    parts.push(`“${duplicates[0]}” is already in the list`)
  } else if (duplicates.length > 1) {
    parts.push(`Already in the list: ${duplicates.join(", ")}`)
  }
  if (overCap.length > 0) {
    parts.push(
      parts.length === 0
        ? `Up to ${GITHUB_OWNER_LIMIT} GitHub owners can be followed`
        : `Over the ${GITHUB_OWNER_LIMIT}-owner cap: ${overCap.join(", ")}`,
    )
  }

  const error = parts.length > 0 ? `${parts.join(". ")}.` : null

  return { owners, added, error }
}

export interface Settings {
  searchEngine: SearchEngine
  theme: Theme
  /** Custom palette replacing the theme, or `null` for the built-in paper themes. */
  palette: Palette | null
  openLinksInNewTab: boolean
  /** GitHub users or organisations the feed follows. */
  githubOwners: string[]
  /** Which chat provider the feed's TL;DR links open. */
  aiProvider: string
  /** Deep link for the custom provider; ignored by the presets. */
  aiCustomUrl: string
  /** knap templates for the three feed prompts. */
  aiPrompts: AiPrompts
}

export const DEFAULT_SETTINGS: Settings = {
  searchEngine: "duckduckgo",
  theme: "system",
  palette: null,
  openLinksInNewTab: false,
  githubOwners: [...DEFAULT_GITHUB_OWNERS],
  aiProvider: DEFAULT_AI_PROVIDER,
  aiCustomUrl: "",
  aiPrompts: { ...DEFAULT_AI_PROMPTS },
}

function defaults(): Settings {
  return {
    ...DEFAULT_SETTINGS,
    githubOwners: [...DEFAULT_GITHUB_OWNERS],
    aiPrompts: { ...DEFAULT_AI_PROMPTS },
  }
}

function cloneSettings(settings: Settings): Settings {
  return {
    ...settings,
    githubOwners: [...settings.githubOwners],
    aiPrompts: { ...settings.aiPrompts },
  }
}

const THEMES: Theme[] = ["system", "light", "dark"]
const ENGINES = new Set(SEARCH_ENGINES.map((engine) => engine.value))
const PROVIDERS = new Set(AI_PROVIDERS.map((provider) => provider.id))

/**
 * Keeps a stored template verbatim, including an explicit "" or a
 * whitespace-only string: clearing a prompt in Settings → AI is user
 * intent and must stay cleared (#43). Only a missing or non-string
 * (corrupt) value falls back to the default. An empty or
 * whitespace-only template renders to an empty prompt downstream,
 * which `buildAiLink` already surfaces as an empty-template error.
 */
function readTemplate(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback
}

function readPrompts(value: unknown): AiPrompts {
  const stored = (value ?? {}) as Partial<AiPrompts>
  return {
    hn: readTemplate(stored.hn, DEFAULT_AI_PROMPTS.hn),
    repo: readTemplate(stored.repo, DEFAULT_AI_PROMPTS.repo),
    release: readTemplate(stored.release, DEFAULT_AI_PROMPTS.release),
  }
}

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

type StoredSettings = Partial<Settings>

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
    palette: readPalette(candidate.palette),
    openLinksInNewTab:
      typeof candidate.openLinksInNewTab === "boolean"
        ? candidate.openLinksInNewTab
        : DEFAULT_SETTINGS.openLinksInNewTab,
    githubOwners: readOwners(candidate.githubOwners),
    aiProvider: PROVIDERS.has(candidate.aiProvider ?? "")
      ? (candidate.aiProvider as string)
      : DEFAULT_SETTINGS.aiProvider,
    aiCustomUrl:
      typeof candidate.aiCustomUrl === "string"
        ? candidate.aiCustomUrl
        : DEFAULT_SETTINGS.aiCustomUrl,
    aiPrompts: readPrompts(candidate.aiPrompts),
  }
}

export class SettingsStore extends Observable {
  private _value: Settings = defaults()
  private _undoEntry: { label: string } | null = null

  private storage: StorageLike | null
  private undoSettings: Settings | null = null
  private appliedThemeKey = ""
  private systemWatch: MediaQueryList | null = null

  get value(): Settings {
    return this._value
  }
  set value(value: Settings) {
    this._value = value
    this.changed()
  }

  get undoEntry(): { label: string } | null {
    return this._undoEntry
  }
  set undoEntry(value: { label: string } | null) {
    this._undoEntry = value
    this.changed()
  }

  constructor(options: SettingsStoreOptions = {}) {
    super()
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
    this.clearUndo()
    this.apply(read({ ...this.value, ...patch }))
  }

  private apply(next: Settings): void {
    this.value = next
    this.applyTheme()
    if (!this.storage) return
    try {
      this.storage.setItem(SETTINGS_KEY, JSON.stringify(this.value))
    } catch {
      // Settings stay in memory when storage is unavailable.
    }
  }

  reset(): void {
    this.rememberUndo("Reset settings to defaults")
    this.apply(read(defaults()))
  }

  undo(): boolean {
    if (!this.undoSettings) return false
    const snapshot = this.undoSettings
    this.undoSettings = null
    this.undoEntry = null
    this.apply(read(snapshot))
    return true
  }

  dismissUndo(): void {
    this.clearUndo()
  }

  private rememberUndo(label: string, snapshot: Settings = cloneSettings(this.value)) {
    this.undoSettings = snapshot
    this.undoEntry = { label }
  }

  private clearUndo() {
    if (!this.undoSettings && !this.undoEntry) return
    this.undoSettings = null
    this.undoEntry = null
  }

  /**
   * Switches the page theme: the `.dark` class on <html> picks the shadcn
   * scheme, and a palette's shadcn tokens are whole-replaced as inline
   * variables on top of it. System follows `prefers-color-scheme`.
   */
  applyTheme(): void {
    if (typeof document === "undefined") return
    const palette = this.value.palette
    const dark = palette
      ? schemeOf(palette) === "dark"
      : this.value.theme === "dark" ||
        (this.value.theme === "system" && systemPrefersDark())
    // Unrelated settings (prompts, owners, search engine) are saved on every
    // keystroke; only touch the page's theme when its colours actually change.
    const key = palette
      ? `palette:${palette.canvas},${palette.panel},${palette.selected},${palette.accent}`
      : `theme:${this.value.theme}:${dark}`
    if (key === this.appliedThemeKey) return
    this.appliedThemeKey = key
    this.watchSystemScheme()

    const root = document.documentElement
    // Jump straight to the new colours: no transition through muddy blends.
    root.dataset.themeSwitching = ""
    void root.offsetHeight
    // Whole-replace: a palette's variables never survive into the theme below.
    for (const name of PALETTE_VAR_NAMES) root.style.removeProperty(name)
    if (palette) {
      for (const [name, value] of Object.entries(paletteVariables(palette))) {
        root.style.setProperty(name, value)
      }
    }
    root.classList.toggle("dark", dark)
    // Native controls and scrollbars follow an explicit choice; System defers
    // to the `color-scheme` meta tag.
    if (palette || this.value.theme !== "system") {
      root.style.colorScheme = dark ? "dark" : "light"
    } else {
      root.style.removeProperty("color-scheme")
    }
    void root.offsetHeight
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => delete root.dataset.themeSwitching)
    } else {
      delete root.dataset.themeSwitching
    }
  }

  /** Re-applies System when the operating system flips between light and dark. */
  private watchSystemScheme(): void {
    if (this.systemWatch || typeof window === "undefined") return
    if (typeof window.matchMedia !== "function") return
    this.systemWatch = window.matchMedia("(prefers-color-scheme: dark)")
    this.systemWatch.addEventListener?.("change", () => this.applyTheme())
  }
}

function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  )
}

export function createSettingsStore(
  options: SettingsStoreOptions = {},
): SettingsStore {
  return new SettingsStore(options)
}
