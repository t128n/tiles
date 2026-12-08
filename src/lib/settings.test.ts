import { afterEach, describe, expect, test } from "vitest"
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  addGithubOwners,
  createSettingsStore,
  experimentEnabled,
  parseOwnerInput,
  type StorageLike,
} from "./settings.svelte"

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
    expect(settings.value.experiments).toEqual({})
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
      searchEngine: "google",
      theme: "dark",
      openLinksInNewTab: true,
      experiments: {},
      githubOwners: ["vercel-labs", "anomalyco"],
      orbitHost: "",
      orbitApiKey: "",
      orbitWorkspaceId: "",
      sidebarTab: null,
    })
    expect(document.documentElement.dataset.theme).toBe("dark")

    const invalid = createSettingsStore({
      storage: memory(
        JSON.stringify({ searchEngine: "nope", theme: "neon", other: true }),
      ),
    })
    expect(invalid.value).toEqual(DEFAULT_SETTINGS)
  })

  test("keeps known experiment flags and drops unknown ones", () => {
    const settings = createSettingsStore({
      storage: memory(
        JSON.stringify({
          experiments: {
            calculator: true,
            "paste-links": false,
            nope: true,
            feed: "yes",
          },
        }),
      ),
    })
    expect(settings.value.experiments).toEqual({
      calculator: true,
      "paste-links": false,
    })
    expect(experimentEnabled(settings.value, "calculator")).toBe(true)
    expect(experimentEnabled(settings.value, "paste-links")).toBe(false)
    expect(experimentEnabled(settings.value, "feed")).toBe(false)
  })

  test("carries the old HN toggles over to the feed", () => {
    const fromBoolean = createSettingsStore({
      storage: memory(JSON.stringify({ experimentalHn: true })),
    })
    expect(fromBoolean.value.experiments).toEqual({ feed: true })

    const fromRss = createSettingsStore({
      storage: memory(JSON.stringify({ experimentalRss: true })),
    })
    expect(fromRss.value.experiments).toEqual({ feed: true })

    const explicitFalse = createSettingsStore({
      storage: memory(
        JSON.stringify({ experimentalHn: false, experimentalRss: true }),
      ),
    })
    expect(explicitFalse.value.experiments).toEqual({ feed: false })

    const experimentsWin = createSettingsStore({
      storage: memory(
        JSON.stringify({
          experiments: { feed: true },
          experimentalHn: false,
        }),
      ),
    })
    expect(experimentsWin.value.experiments).toEqual({ feed: true })
  })

  test("merges the old Hacker News and GitHub switches into the feed", () => {
    for (const experiments of [
      { hn: true },
      { github: true },
      { hn: false, github: true },
    ]) {
      const settings = createSettingsStore({
        storage: memory(JSON.stringify({ experiments })),
      })
      expect(settings.value.experiments).toEqual({ feed: true })
    }

    const off = createSettingsStore({
      storage: memory(JSON.stringify({ experiments: { hn: false } })),
    })
    expect(off.value.experiments).toEqual({ feed: false })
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

  test("merges experiment updates without clobbering other ids", () => {
    const storage = memory()
    const settings = createSettingsStore({ storage })
    settings.update({ experiments: { calculator: true } })
    settings.update({
      experiments: { ...settings.value.experiments, "paste-links": true },
    })
    expect(settings.value.experiments).toEqual({
      calculator: true,
      "paste-links": true,
    })
    expect(JSON.parse(storage.value ?? "{}").experiments).toEqual({
      calculator: true,
      "paste-links": true,
    })
  })

  test("keeps a known sidebar tab and drops an unknown one", () => {
    const storage = memory(JSON.stringify({ sidebarTab: "orbit" }))
    const stored = createSettingsStore({ storage })
    expect(stored.value.sidebarTab).toBe("orbit")

    const unknown = createSettingsStore({
      storage: memory(JSON.stringify({ sidebarTab: "nope" })),
    })
    expect(unknown.value.sidebarTab).toBeNull()

    stored.update({ sidebarTab: "feed" })
    expect(JSON.parse(storage.value ?? "{}").sidebarTab).toBe("feed")
  })

  test("maps the old Hacker News and GitHub tabs to the feed", () => {
    for (const sidebarTab of ["hn", "github"]) {
      const settings = createSettingsStore({
        storage: memory(JSON.stringify({ sidebarTab })),
      })
      expect(settings.value.sidebarTab).toBe("feed")
    }
  })

  test("uses the stored key", () => {
    expect(SETTINGS_KEY).toBe("tiles:settings:v1")
  })

  test("defaults the GitHub owners and validates stored ones", () => {
    const fresh = createSettingsStore({ storage: memory() })
    expect(fresh.value.githubOwners).toEqual(["vercel-labs", "anomalyco"])

    const stored = createSettingsStore({
      storage: memory(JSON.stringify({ githubOwners: ["acme", "bad name", 7, "ACME", "-nope"] })),
    })
    expect(stored.value.githubOwners).toEqual(["acme"])

    const empty = createSettingsStore({
      storage: memory(JSON.stringify({ githubOwners: [] })),
    })
    expect(empty.value.githubOwners).toEqual([])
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

  test("sanitizes Orbit host, API key, and workspace ID", () => {
    const stored = createSettingsStore({
      storage: memory(
        JSON.stringify({
          orbitHost: "  https://app.orbit.so/some/path?x=1  ",
          orbitApiKey: "  orb_secret_123  ",
          orbitWorkspaceId: "  ws_42  ",
        }),
      ),
    })
    expect(stored.value.orbitHost).toBe("https://app.orbit.so")
    expect(stored.value.orbitApiKey).toBe("orb_secret_123")
    expect(stored.value.orbitWorkspaceId).toBe("ws_42")

    const httpLocal = createSettingsStore({
      storage: memory(JSON.stringify({ orbitHost: "http://localhost:3000/" })),
    })
    expect(httpLocal.value.orbitHost).toBe("http://localhost:3000")

    const invalidHost = createSettingsStore({
      storage: memory(
        JSON.stringify({
          orbitHost: "javascript:alert(1)",
          orbitApiKey: 123,
          orbitWorkspaceId: null,
        }),
      ),
    })
    expect(invalidHost.value.orbitHost).toBe("")
    expect(invalidHost.value.orbitApiKey).toBe("")
    expect(invalidHost.value.orbitWorkspaceId).toBe("")

    stored.update({ orbitHost: "not a url" })
    expect(stored.value.orbitHost).toBe("")
  })
})
