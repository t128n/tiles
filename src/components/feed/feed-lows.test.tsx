import { render, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { SettingsProvider } from "@/lib/context"
import { SETTINGS_KEY, SettingsStore } from "@/lib/settings.store"
import { ActivityFeed } from "./ActivityFeed"

function response(payload: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => payload,
  } as unknown as Response
}

function stubEmptyFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response({ hits: [], repos: [], releases: [] })),
  )
}

/** One recent repository per owner via the direct API; no releases via ungh. */
function stubGithubFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url =
        input instanceof Request
          ? input.url
          : String((input as { url?: string })?.url ?? input)
      if (url.includes("hn.algolia.com")) return response({ hits: [] })
      if (url.includes("api.github.com")) {
        const match = url.match(/\/(?:orgs|users)\/([^/?]+)/)
        const owner = match ? decodeURIComponent(match[1]) : "alice"
        const recent = new Date(Date.now() - 86_400_000).toISOString()
        return response([
          { full_name: `${owner}/lib`, created_at: recent, pushed_at: recent },
        ])
      }
      if (url.includes("/releases")) return response({ releases: [] })
      return response({ repos: [] })
    }),
  )
}

function seedSettings(owners: string[]) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ githubOwners: owners }))
}

function renderFeed() {
  return render(
    <SettingsProvider store={new SettingsStore()}>
      <ActivityFeed />
    </SettingsProvider>,
  )
}

beforeEach(() => {
  history.replaceState(null, "", "/")
  localStorage.clear()
  stubEmptyFetch()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("feed skeleton geometry (#38 F8)", () => {
  test("skeleton rows carry a 72px picture block in both streams", () => {
    seedSettings(["alice"])
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    )
    renderFeed()

    for (const label of ["Hacker News", "GitHub"]) {
      const section = document.querySelector(
        `section[aria-label="${label}"]`,
      ) as HTMLElement | null
      expect(section, label).not.toBeNull()
      const rows = section!.querySelectorAll(".row-skeleton")
      expect(rows.length, label).toBeGreaterThan(0)
      for (const row of rows) {
        const pic = row.querySelector(".row-pic")
        expect(pic, label).not.toBeNull()
        // jsdom has no layout, so pin the utility that sizes the block.
        expect(pic!.className, label).toContain("size-[72px]")
      }
    }
  })
})

describe("GitHub traversal and refresh targets (#38 F9)", () => {
  test("a long GitHub column offers a skip link past the results", async () => {
    seedSettings(["alice", "bob"])
    stubGithubFetch()
    renderFeed()

    const section = document.querySelector(
      'section[aria-label="GitHub"]',
    ) as HTMLElement | null
    expect(section).not.toBeNull()
    const gh = section!

    await waitFor(() => {
      expect(
        gh.querySelectorAll(".rows .row:not(.row-skeleton)").length,
      ).toBeGreaterThan(0)
    })

    const skip = within(gh).getByRole("link", { name: "Skip GitHub results" })
    expect(skip).toHaveAttribute("href", "#github-results-end")
    const end = gh.querySelector("#github-results-end")
    expect(end).not.toBeNull()
    expect(end).toHaveAttribute("tabindex", "-1")

    // The link comes before the row links; its target sits after them, so
    // one activation bypasses the whole column.
    const rows = gh.querySelector(".rows")!
    expect(
      skip.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      rows.compareDocumentPosition(end!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // Hidden until focused, then revealed in flow.
    expect(skip.className).toContain("sr-only")
    expect(skip.className).toContain("focus-visible:not-sr-only")
  })

  test("stream refresh buttons keep a 44px hit area at coarse pointers only", () => {
    renderFeed()
    const buttons = document.querySelectorAll(".stream-refresh")
    expect(buttons).toHaveLength(2)
    for (const button of buttons) {
      // Fine pointers keep the quiet 20px box…
      expect(button.className).toContain("size-5")
      // …coarse pointers get a 44px target with the footprint unchanged.
      expect(button.className).toContain("pointer-coarse:min-w-11")
      expect(button.className).toContain("pointer-coarse:min-h-11")
      expect(button.className).toContain("pointer-coarse:-m-3")
    }
  })
})
