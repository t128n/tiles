import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import App from "./App"
import { STORAGE_KEY } from "./lib/board.store"
import { SETTINGS_KEY } from "./lib/settings.store"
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

/** Open Settings the way App.test.tsx does: Ctrl+, (General is the default pane). */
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
    render(<App />)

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
    render(<App />)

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
