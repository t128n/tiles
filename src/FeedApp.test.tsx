import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import FeedApp from "./FeedApp"
import { SETTINGS_KEY } from "./lib/settings.store"

function response(payload: unknown) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => payload,
  } as unknown as Response
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response({ hits: [], repos: [], releases: [] })),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

test("renders both streams without the board", async () => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ githubOwners: [] }))
  render(<FeedApp />)

  expect(screen.getByRole("region", { name: "Hacker News" })).toBeInTheDocument()
  expect(screen.getByRole("region", { name: "GitHub" })).toBeInTheDocument()
  expect(screen.queryByRole("region", { name: "Board" })).not.toBeInTheDocument()
})

test("sends an empty GitHub stream to the dashboard settings", async () => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ githubOwners: [] }))
  render(<FeedApp />)

  const link = await screen.findByRole("link", { name: "Settings → General" })
  expect(link).toHaveAttribute("href", `${import.meta.env.BASE_URL}#/settings/general`)
})
