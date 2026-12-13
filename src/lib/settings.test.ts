import { afterEach, describe, expect, test } from "vitest"
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  addGithubOwners,
  createSettingsStore,
  parseOwnerInput,
  type StorageLike,
} from "./settings.svelte"
import { DEFAULT_AI_PROMPTS } from "./ai"

function memory(initial?: string): StorageLike & { value: string | null } {
  let value = initial ?? null
  return {
    get value() {
      return value
    },
    set value(next) {
      value = next
    },
    getItem: () => value,
    setItem: (_key, next) => {
      value = next
    },
  }
}

afterEach(() => {
  delete document.documentElement.dataset.theme
})

describe("settings", () => {
  test("starts with the defaults", () => {
    const settings = createSettingsStore({ storage: memory() })
    expect(settings.value).toEqual(DEFAULT_SETTINGS)
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  test("loads saved values and ignores unknown ones", () => {
    const settings = createSettingsStore({
      storage: memory(
        JSON.stringify({
          searchEngine: "google",
          theme: "dark",
          openLinksInNewTab: true,
        }),
      ),
    })
    expect(settings.value).toEqual({
      ...DEFAULT_SETTINGS,
      searchEngine: "google",
      theme: "dark",
      openLinksInNewTab: true,
    })
    expect(document.documentElement.dataset.theme).toBe("dark")

    const invalid = createSettingsStore({
      storage: memory(
        JSON.stringify({ searchEngine: "nope", theme: "neon", other: true }),
      ),
    })
    expect(invalid.value).toEqual(DEFAULT_SETTINGS)
  })

  test("drops old experiment and Orbit keys without crashing", () => {
    const settings = createSettingsStore({
      storage: memory(
        JSON.stringify({
          experiments: { calculator: true, "paste-links": true, hn: true },
          experimentalHn: true,
          experimentalRss: true,
          orbitHost: "https://app.orbit.so",
          orbitApiKey: "orb_secret",
          orbitWorkspaceId: "ws_42",
          sidebarTab: "github",
        }),
      ),
    })
    expect(settings.value).toEqual(DEFAULT_SETTINGS)
  })

  test("updates, persists and applies the theme", () => {
    const storage = memory()
    const settings = createSettingsStore({ storage })
    settings.update({ searchEngine: "brave", theme: "light" })
    expect(settings.value.searchEngine).toBe("brave")
    expect(document.documentElement.dataset.theme).toBe("light")
    expect(JSON.parse(storage.value ?? "{}").searchEngine).toBe("brave")

    settings.update({ theme: "system" })
    expect(document.documentElement.dataset.theme).toBeUndefined()

    settings.reset()
    expect(settings.value).toEqual(DEFAULT_SETTINGS)
    expect(storage.value).toContain("duckduckgo")
  })

  test("reset keeps an undo snapshot that restores the prior settings", () => {
    const storage = memory()
    const settings = createSettingsStore({ storage })
    settings.update({
      searchEngine: "brave",
      theme: "dark",
      openLinksInNewTab: true,
      githubOwners: ["acme"],
      aiProvider: "custom",
      aiCustomUrl: "https://example.com/?q={{ prompt }}",
      aiPrompts: { ...DEFAULT_AI_PROMPTS, hn: "custom hn prompt" },
    })
    const prior = {
      ...settings.value,
      githubOwners: [...settings.value.githubOwners],
      aiPrompts: { ...settings.value.aiPrompts },
    }

    settings.reset()
    expect(settings.value).toEqual(DEFAULT_SETTINGS)
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(settings.undoEntry).toEqual({
      label: "Reset settings to defaults",
    })

    expect(settings.undo()).toBe(true)
    expect(settings.value).toEqual(prior)
    expect(document.documentElement.dataset.theme).toBe("dark")
    expect(settings.undoEntry).toBeNull()
    expect(JSON.parse(storage.value ?? "{}").aiCustomUrl).toBe(
      "https://example.com/?q={{ prompt }}",
    )
    expect(settings.undo()).toBe(false)
    expect(settings.value).toEqual(prior)
  })

  test("the next update or dismissUndo clears the reset snapshot", () => {
    const settings = createSettingsStore({ storage: memory() })
    settings.update({ theme: "dark" })

    settings.reset()
    settings.update({ theme: "light" })
    expect(settings.undoEntry).toBeNull()
    expect(settings.undo()).toBe(false)
    expect(settings.value.theme).toBe("light")

    settings.reset()
    settings.dismissUndo()
    expect(settings.undoEntry).toBeNull()
    expect(settings.undo()).toBe(false)
    expect(settings.value).toEqual(DEFAULT_SETTINGS)
  })

  test("reset undo is session-only, like the board undo", () => {
    const storage = memory()
    const settings = createSettingsStore({ storage })
    settings.update({ theme: "dark", githubOwners: ["acme"] })
    settings.reset()

    const reloaded = createSettingsStore({ storage })
    expect(reloaded.value).toEqual(DEFAULT_SETTINGS)
    expect(reloaded.undoEntry).toBeNull()
    expect(reloaded.undo()).toBe(false)
  })

  test("uses the stored key", () => {
    expect(SETTINGS_KEY).toBe("tiles:settings:v1")
  })

  test("defaults the GitHub owners and validates stored ones", () => {
    const fresh = createSettingsStore({ storage: memory() })
    expect(fresh.value.githubOwners).toEqual([
      "vercel-labs",
      "anomalyco",
      "coollabsio",
      "anthropics",
      "openai",
      "pithings",
      "prime-radiant-inc",
      "R44VC0RP",
      "kitlangton",
    ])

    const stored = createSettingsStore({
      storage: memory(
        JSON.stringify({ githubOwners: ["acme", "bad name", 7, "ACME", "-nope"] }),
      ),
    })
    expect(stored.value.githubOwners).toEqual(["acme"])

    const empty = createSettingsStore({
      storage: memory(JSON.stringify({ githubOwners: [] })),
    })
    expect(empty.value.githubOwners).toEqual([])
  })

  test("defaults the AI provider and validates stored ones", () => {
    const fresh = createSettingsStore({ storage: memory() })
    expect(fresh.value.aiProvider).toBe("duck")
    expect(fresh.value.aiPrompts).toEqual(DEFAULT_AI_PROMPTS)

    const stored = createSettingsStore({
      storage: memory(
        JSON.stringify({
          aiProvider: "claude",
          aiCustomUrl: "https://example.com/?q={{ prompt }}",
          aiPrompts: { hn: "Custom {{ title }}" },
        }),
      ),
    })
    expect(stored.value.aiProvider).toBe("claude")
    expect(stored.value.aiCustomUrl).toBe("https://example.com/?q={{ prompt }}")
    expect(stored.value.aiPrompts.hn).toBe("Custom {{ title }}")
    expect(stored.value.aiPrompts.repo).toBe(DEFAULT_AI_PROMPTS.repo)

    const invalid = createSettingsStore({
      storage: memory(
        JSON.stringify({
          aiProvider: "nope",
          aiPrompts: { hn: "   ", repo: 7, release: "" },
        }),
      ),
    })
    expect(invalid.value.aiProvider).toBe("duck")
    expect(invalid.value.aiPrompts).toEqual(DEFAULT_AI_PROMPTS)
  })

  test("parses the owners field and caps it at ten", () => {
    expect(parseOwnerInput(" vercel-labs, anomalyco  acme ")).toEqual([
      "vercel-labs",
      "anomalyco",
      "acme",
    ])
    expect(parseOwnerInput("acme, ACME, acme")).toEqual(["acme"])

    const many = Array.from({ length: 15 }, (_, index) => `org-${index}`).join(", ")
    expect(parseOwnerInput(many)).toHaveLength(10)
  })

  test("adds GitHub owners and reports invalid handles, duplicates, and the cap", () => {
    expect(addGithubOwners(["vercel-labs"], "   ,  ")).toEqual({
      owners: ["vercel-labs"],
      added: [],
      error: null,
    })

    expect(addGithubOwners(["vercel-labs"], "anomalyco, acme")).toEqual({
      owners: ["vercel-labs", "anomalyco", "acme"],
      added: ["anomalyco", "acme"],
      error: null,
    })

    expect(addGithubOwners(["vercel-labs"], "Vercel-Labs")).toEqual({
      owners: ["vercel-labs"],
      added: [],
      error: "“Vercel-Labs” is already in the list.",
    })

    expect(addGithubOwners([], "acme, ACME")).toEqual({
      owners: ["acme"],
      added: ["acme"],
      error: "“ACME” is already in the list.",
    })

    expect(addGithubOwners(["vercel-labs"], "-bad, good-org")).toEqual({
      owners: ["vercel-labs", "good-org"],
      added: ["good-org"],
      error: "Invalid GitHub handle “-bad”.",
    })

    expect(addGithubOwners(["vercel-labs"], "-bad, also_bad")).toEqual({
      owners: ["vercel-labs"],
      added: [],
      error: "Invalid GitHub handles: -bad, also_bad.",
    })

    const nine = Array.from({ length: 9 }, (_, index) => `org-${index}`)
    expect(addGithubOwners(nine, "org-9, org-10")).toEqual({
      owners: [...nine, "org-9"],
      added: ["org-9"],
      error: "Up to 10 GitHub owners can be followed.",
    })

    const ten = [...nine, "org-9"]
    expect(addGithubOwners(ten, "org-10")).toEqual({
      owners: ten,
      added: [],
      error: "Up to 10 GitHub owners can be followed.",
    })
  })
})
