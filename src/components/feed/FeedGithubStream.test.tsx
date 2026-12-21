import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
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

interface FakeGithub {
  failing: boolean
  calls: string[]
}

/**
 * GitHub requests either succeed (one recent repo per owner via the direct
 * API, no releases via ungh) or throw, which `github.ts` turns into one
 * “Couldn’t reach GitHub.” error per owner. HN always answers empty.
 */
function stubFetch(github: FakeGithub) {
  const fetcher = vi.fn(async (input: unknown) => {
    const url =
      input instanceof Request ? input.url : String((input as { url?: string })?.url ?? input)
    if (url.includes("hn.algolia.com")) return response({ hits: [] })
    if (url.includes("api.github.com") || url.includes("ungh.cc")) {
      github.calls.push(url)
      if (github.failing) throw new TypeError("offline")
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
    }
    return response({ hits: [], repos: [], releases: [] })
  })
  vi.stubGlobal("fetch", fetcher)
  return fetcher
}

function renderFeed() {
  return render(
    <SettingsProvider store={new SettingsStore()}>
      <ActivityFeed />
    </SettingsProvider>,
  )
}

function githubSection(): HTMLElement {
  const section = document.querySelector('section[aria-label="GitHub"]')
  if (!section) throw new Error("GitHub stream section is missing.")
  return section as HTMLElement
}

beforeEach(() => {
  history.replaceState(null, "", "/")
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("GitHub stream errors", () => {
  test("shows one head-of-column error naming the failing owners, with a retry that re-runs the refresh", async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ githubOwners: ["alice", "bob", "carol"] }),
    )
    const github: FakeGithub = { failing: true, calls: [] }
    stubFetch(github)
    const user = userEvent.setup()
    renderFeed()

    const expected = "Couldn’t reach GitHub for alice, bob and carol."
    await waitFor(() => {
      expect(githubSection().textContent).toContain(expected)
    })

    const section = githubSection()
    const banner = section.querySelector('[role="status"]')
    expect(banner).not.toBeNull()
    expect(banner!.textContent).toContain(expected)
    // Announced once: the generic sentence is not repeated per owner anywhere
    // in the column (it used to be joined into a run-on at the column end).
    expect(section.textContent!.split("Couldn’t reach GitHub").length - 1).toBe(1)
    // At the head: after the stream heading, before any rows.
    const head = section.querySelector(".stream-head")!
    expect(
      head.compareDocumentPosition(banner!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const rows = section.querySelector(".rows")
    if (rows) {
      expect(
        banner!.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }

    const callsBefore = github.calls.length
    await user.click(within(section).getByRole("button", { name: "Try again" }))
    await waitFor(() => {
      expect(github.calls.length).toBeGreaterThan(callsBefore)
    })
    // Still failing: the single head error, not a repeated run-on.
    await waitFor(() => {
      expect(githubSection().textContent).toContain(expected)
    })
    expect(
      githubSection().textContent!.split("Couldn’t reach GitHub").length - 1,
    ).toBe(1)
  })

  test("keeps stale rows visible above the error when a refresh fails", async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ githubOwners: ["alice"] }),
    )
    const github: FakeGithub = { failing: false, calls: [] }
    stubFetch(github)
    const user = userEvent.setup()
    renderFeed()

    expect(await screen.findByRole("link", { name: "alice/lib" })).toBeTruthy()

    github.failing = true
    await user.click(screen.getByRole("button", { name: "Refresh GitHub" }))

    await waitFor(() => {
      expect(githubSection().textContent).toContain(
        "Couldn’t reach GitHub for alice.",
      )
    })
    // Rows retained unchanged, and the error sits above them at the head.
    expect(screen.getByRole("link", { name: "alice/lib" })).toBeInTheDocument()
    const section = githubSection()
    const banner = section.querySelector('[role="status"]')!
    const rows = section.querySelector(".rows")!
    expect(
      banner.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(within(section).getByRole("button", { name: "Try again" })).toBeTruthy()
  })
})

describe("GitHub stream rendering", () => {
  test("mounts only the rows near the viewport of a long column", async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ githubOwners: ["alice"] }))
    const createdAt = new Date(Date.now() - 86_400_000).toISOString()
    const items = Array.from({ length: 300 }, (_, index) => ({
      id: `alice/repo-${index}`,
      kind: "repository",
      owner: "alice",
      repo: `repo-${index}`,
      title: `repo-${index}`,
      url: `https://github.com/alice/repo-${index}`,
      createdAt,
    }))
    localStorage.setItem(
      "tiles:github:v2",
      JSON.stringify({
        owners: ["alice"],
        candidatesByOwner: {},
        fetchedByOwner: {},
        items,
        errors: [],
        hasMore: false,
        fetchedAt: Date.now(),
      }),
    )
    stubFetch({ failing: false, calls: [] })
    renderFeed()

    const section = githubSection()
    await within(section).findByRole("link", { name: "alice/repo-0" })
    const rows = within(section).getAllByRole("listitem")
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.length).toBeLessThan(40)
    expect(rows[0]).toHaveAttribute("aria-setsize", "300")
    expect(rows[0]).toHaveAttribute("aria-posinset", "1")
  })
})
