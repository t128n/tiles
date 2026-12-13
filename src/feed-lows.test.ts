// @ts-expect-error node:fs is available at test runtime in Vitest
import { readFileSync } from "node:fs"
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/svelte"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import App from "./App.svelte"
import { STORAGE_KEY } from "./lib/board.svelte"
import { SETTINGS_KEY } from "./lib/settings.svelte"
import type { Board } from "./lib/types"

const board: Board = {
  version: 1,
  groups: [
    {
      id: "g1",
      title: "Pinned",
      tiles: [
        {
          id: "l1",
          kind: "link",
          title: "GitHub",
          url: "https://github.com/",
        },
      ],
    },
  ],
}

const OWNER_PLACEHOLDER = "vercel-labs, anomalyco, anthropics, openai"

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

function savedOwners(): string[] {
  const raw = localStorage.getItem(SETTINGS_KEY)
  if (!raw) return []
  return (JSON.parse(raw) as { githubOwners?: string[] }).githubOwners ?? []
}

/** Open Settings the way App.test.ts does: Ctrl+, (General is the default pane). */
async function openSettings() {
  fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
  return screen.findByRole("dialog", { name: "Settings" })
}

function ownerInput(settings: HTMLElement) {
  return within(settings).getByPlaceholderText(OWNER_PLACEHOLDER)
}

beforeEach(() => {
  history.replaceState(null, "", "/")
  localStorage.clear()
  localStorage.setItem(STORAGE_KEY, JSON.stringify(board))
  stubEmptyFetch()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("owner Add affordances (#38 F5/F6)", () => {
  test("Enter at the 10-owner cap is a no-op like the disabled Add button", async () => {
    const ten = Array.from({ length: 10 }, (_, index) => `org-${index}`)
    seedSettings(ten)
    const user = userEvent.setup()
    render(App)

    const settings = await openSettings()
    const input = ownerInput(settings)
    await user.click(input)
    await user.type(input, "org-10")
    expect(within(settings).getByRole("button", { name: "Add" })).toBeDisabled()
    expect(settings.textContent).toContain("(10/10)")

    await user.keyboard("{Enter}")

    // No cap error, the typed text stays put, and nothing was saved.
    expect(settings.textContent).not.toContain(
      "Up to 10 GitHub owners can be followed.",
    )
    expect(input).toHaveValue("org-10")
    expect(savedOwners()).toEqual(ten)
  })

  test("mixed valid+invalid input keeps only the rejected text beside its error", async () => {
    seedSettings(["vercel-labs"])
    const user = userEvent.setup()
    render(App)

    const settings = await openSettings()
    const input = ownerInput(settings)
    await user.click(input)
    await user.type(input, "good-org, -bad")
    await user.click(within(settings).getByRole("button", { name: "Add" }))

    // The valid handle was added (chip + saved), the error names the invalid
    // one, and the field now holds exactly that rejected text for fixing.
    await waitFor(() => {
      expect(settings.textContent).toContain("Invalid GitHub handle “-bad”.")
    })
    expect(input).toHaveValue("-bad")
    const chips = within(settings).getByRole("list", {
      name: "Configured GitHub owners",
    })
    expect(chips.textContent).toContain("good-org")
    expect(savedOwners()).toEqual(["vercel-labs", "good-org"])

    // A clean submit still clears the field and the error.
    await user.clear(input)
    await user.type(input, "acme")
    await user.keyboard("{Enter}")
    await waitFor(() => {
      expect(input).toHaveValue("")
    })
    expect(settings.textContent).not.toContain("Invalid GitHub handle")
    expect(savedOwners()).toContain("acme")
  })
})

describe("feed skeleton geometry (#38 F8)", () => {
  test("skeleton rows carry a 72px picture block in both streams", () => {
    // Real rows size their picture from this one rule; the skeleton row is a
    // .row grid, so a .row-pic block makes it 72px + row padding tall, the
    // same box a real row occupies. jsdom has no layout, so pin the DOM
    // block here and the CSS rule below (App.test.ts uses the same pattern).
    seedSettings(["alice"])
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    )
    render(App)

    for (const label of ["Hacker News", "GitHub"]) {
      const section = document.querySelector(
        `section[aria-label="${label}"]`,
      ) as HTMLElement | null
      expect(section, label).not.toBeNull()
      const rows = section!.querySelectorAll(".row-skeleton")
      expect(rows.length, label).toBeGreaterThan(0)
      for (const row of rows) {
        expect(row.querySelector(".row-pic"), label).not.toBeNull()
      }
    }

    const appCss = readFileSync("src/app.css", "utf8")
    const rule = appCss.match(/\.dashboard-stream \.row-pic\s*\{[^}]*\}/)
    expect(rule?.[0]).toContain("width: 72px;")
    expect(rule?.[0]).toContain("height: 72px;")
  })
})

describe("GitHub traversal and refresh targets (#38 F9)", () => {
  test("a long GitHub column offers a skip link past the results", async () => {
    seedSettings(["alice", "bob"])
    stubGithubFetch()
    render(App)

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

    const appCss = readFileSync("src/app.css", "utf8")
    const base = appCss.match(/\.skip-link\s*\{[^}]*\}/)
    expect(base?.[0]).toContain("position: absolute;")
    const revealed = appCss.match(/\.skip-link:focus-visible\s*\{[^}]*\}/)
    expect(revealed?.[0]).toContain("position: static;")
  })

  test("stream refresh buttons keep a 44px hit area at coarse pointers only", () => {
    const source = readFileSync(
      "src/lib/components/FeedRefresh.svelte",
      "utf8",
    )
    // Fine-pointer box stays the quiet 20px chrome…
    expect(source).toContain("width: 20px;")
    // …while coarse pointers (the #50 guidance) get a 44px target. There is
    // no second sizing rule for these buttons in the tile-tool wave.
    expect(source).toMatch(
      /@media \(pointer: coarse\)[\s\S]*?\.stream-refresh[\s\S]*?min-width: 44px;[\s\S]*?min-height: 44px;/,
    )
  })
})
