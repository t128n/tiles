// @ts-expect-error node:fs is available at test runtime in Vitest
import { readFileSync } from "node:fs"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import App from "./App.svelte"
import { STORAGE_KEY } from "./lib/board.svelte"
import { SETTINGS_KEY } from "./lib/settings.svelte"
import type { Board } from "./lib/types"

function seed(board: Board) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(board))
}

/** Typing must target the palette field's shadow input, not its rich-input host. */
function paletteSearchField(palette: HTMLElement) {
  const host = within(palette).getByLabelText(
    "Search tiles, the web, or run a command",
  )
  return host.shadowRoot?.querySelector("input") ?? host
}

/** Open the palette the way a user does: Ctrl+K (there is no dock button any more). */
async function openPalette(user: ReturnType<typeof userEvent.setup>) {
  await user.keyboard("{Control>}k{/Control}")
}

const seeded: Board = {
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
        {
          id: "l2",
          kind: "link",
          title: "MDN",
          url: "https://developer.mozilla.org/",
        },
      ],
    },
    {
      id: "g2",
      title: "Work",
      tiles: [
        {
          id: "l3",
          kind: "link",
          title: "Linear",
          url: "https://linear.app/",
        },
      ],
    },
  ],
}

beforeEach(() => {
  history.replaceState(null, "", "/")
  localStorage.clear()
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ hits: [], repos: [], releases: [] }),
    })),
  )
})

describe("tiles app", () => {
  test("adds a link with the dialog and saves it", async () => {
    seed({ version: 1, groups: [{ id: "g1", title: "Pinned", tiles: [] }] })
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Add link to Pinned" }))
    expect(await screen.findByRole("dialog", { name: "New link" })).toBeTruthy()

    await user.type(screen.getByLabelText("URL"), "github.com")
    await user.type(screen.getByLabelText("Title"), "GitHub")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New link" })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole("link", { name: "Open GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/",
    )
    expect(localStorage.getItem(STORAGE_KEY)).toContain("GitHub")
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Add link to Pinned" }),
      ),
    )
  })

  test("creates a folder and adds a link inside it", async () => {
    seed({ version: 1, groups: [{ id: "g1", title: "Pinned", tiles: [] }] })
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Actions for Pinned" }))
    await user.click(await screen.findByRole("menuitem", { name: "Add folder" }))
    await user.type(await screen.findByLabelText("Folder name"), "Dev")
    await user.click(screen.getByRole("button", { name: "Save" }))

    const folder = await screen.findByRole("button", {
      name: "Open folder Dev",
    })
    await user.click(folder)

    const popoverCandidate = await screen.findByRole("dialog", { name: "Dev" })
    const inside = within(popoverCandidate)
    await user.click(inside.getByRole("button", { name: "Add link" }))

    await user.type(await screen.findByLabelText("URL"), "developer.mozilla.org")
    await user.type(screen.getByLabelText("Title"), "MDN")
    await user.click(screen.getByRole("button", { name: "Save" }))

    let popover = screen.queryByRole("dialog", { name: "Dev" })
    if (!popover) {
      await user.click(folder)
      popover = await screen.findByRole("dialog", { name: "Dev" })
    }

    expect(
      await within(popover).findByRole("link", { name: "Open link MDN" }),
    ).toHaveAttribute("href", "https://developer.mozilla.org/")
    expect(localStorage.getItem(STORAGE_KEY)).toContain("MDN")
  })

  test("keeps the dialog open when the URL is invalid", async () => {
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    await user.type(await screen.findByLabelText("URL"), "not a url")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Enter an address like example.com.")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "New link" })).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  test("shows the custom error for an empty URL and focuses the field", async () => {
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    await user.click(await screen.findByRole("dialog", { name: "New link" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Enter an address like example.com.")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "New link" })).toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByLabelText("URL"))
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  test("rejects a whitespace-only folder name with an inline error", async () => {
    const fixture: Board = {
      version: 1,
      groups: [{ id: "g1", title: "Pinned", tiles: [] }],
    }
    seed(fixture)
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Actions for Pinned" }))
    await user.click(await screen.findByRole("menuitem", { name: "Add folder" }))
    await user.type(await screen.findByLabelText("Folder name"), "   ")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Enter a folder name.")).toBeInTheDocument()
    expect(screen.getByLabelText("Folder name")).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify(fixture))
  })

  test("rejects a whitespace-only group name with an inline error", async () => {
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette).getByText("New group"))

    await user.type(await screen.findByLabelText("Group name"), "   ")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Enter a group name.")).toBeInTheDocument()
    expect(screen.getByLabelText("Group name")).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  test("rejects an over-long title instead of silently truncating it", async () => {
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    await user.type(await screen.findByLabelText("URL"), "github.com")
    await user.type(screen.getByLabelText("Title"), "x".repeat(121))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(
      await screen.findByText("Keep it to 120 characters or fewer."),
    ).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "New link" })).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  test("uses the site name for a whitespace-only link title", async () => {
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    await user.type(await screen.findByLabelText("URL"), "example.com/docs")
    await user.type(screen.getByLabelText("Title"), "   ")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("link", { name: "Open example.com" })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New link" })).not.toBeInTheDocument(),
    )
  })

  test("distinguishes exact-duplicate tiles in accessible labels", async () => {
    seed({
      version: 1,
      groups: [
        {
          id: "g1",
          title: "Pinned",
          tiles: [
            { id: "l1", kind: "link", title: "GitHub", url: "https://github.com/" },
            { id: "l2", kind: "link", title: "GitHub", url: "https://github.com/" },
          ],
        },
      ],
    })
    render(App)

    expect(
      screen.getByRole("button", {
        name: "Actions for GitHub, github.com in Pinned, duplicate 1 of 2",
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", {
        name: "Actions for GitHub, github.com in Pinned, duplicate 2 of 2",
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", {
        name: "Reorder GitHub, github.com in Pinned, duplicate 1 of 2",
      }),
    ).toBeInTheDocument()
  })

  test("opens the command palette and runs a command", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    expect(within(palette).getByText("Add link")).toBeInTheDocument()

    await user.click(within(palette).getByText("Add link"))
    expect(await screen.findByRole("dialog", { name: "New link" })).toBeInTheDocument()
  })

  test("opens the data settings from the command palette", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    expect(within(palette).getByText("Export board")).toBeInTheDocument()

    await user.click(within(palette).getByText("Import board"))
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    expect(
      within(settings).getByRole("heading", { name: "Data" }),
    ).toBeInTheDocument()
    expect(
      within(settings).getByRole("button", { name: /Choose file/ }),
    ).toBeInTheDocument()
  })

  test("typing outside a field opens the palette with that character", async () => {
    seed(seeded)
    render(App)

    fireEvent.keyDown(document.body, { key: "g" })
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    const input = within(palette).getByLabelText(
      "Search tiles, the web, or run a command",
    )
    await waitFor(() => expect(input).toHaveValue("g"))
    await waitFor(() => expect(document.activeElement).toBe(input))
  })

  test("Ctrl+F opens the palette instead of native find", async () => {
    seed(seeded)
    render(App)

    fireEvent.keyDown(document.body, { key: "f", ctrlKey: true })
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    expect(
      within(palette).getByLabelText("Search tiles, the web, or run a command"),
    ).toHaveValue("")
  })

  test("opens settings with Ctrl+,", async () => {
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    expect(await screen.findByRole("dialog", { name: "Settings" })).toBeInTheDocument()
  })

  test("opens help with Ctrl+? and shows the browser setup", async () => {
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: "?", ctrlKey: true, shiftKey: true })
    const help = await screen.findByRole("dialog", { name: "Help" })
    expect(
      within(help).getByRole("heading", { name: "Getting started" }),
    ).toBeInTheDocument()

    await user.click(within(help).getByRole("button", { name: "Browser setup" }))
    expect(
      within(help).getByRole("heading", { name: "Browser setup" }),
    ).toBeInTheDocument()
    expect(within(help).getByRole("table")).toHaveTextContent("Helium")
  })

  test("offers the prompts from help", async () => {
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: "?", ctrlKey: true, shiftKey: true })
    const help = await screen.findByRole("dialog", { name: "Help" })
    await user.click(
      within(help).getByRole("button", { name: "Agent prompts" }),
    )

    expect(within(help).getByText("Suggest tiles")).toBeInTheDocument()
    expect(within(help).getAllByRole("button", { name: "Copy" })).toHaveLength(1)
  })

  test("opens help with Alt+?", async () => {
    render(App)

    fireEvent.keyDown(document.body, { key: "?", altKey: true, shiftKey: true })
    expect(await screen.findByRole("dialog", { name: "Help" })).toBeInTheDocument()
  })

  test("does not reopen settings after a silent update", async () => {
    sessionStorage.setItem("tiles:update-from:v1", "an-older-build")
    render(App)

    await waitFor(() =>
      expect(document.querySelector(".brand-watermark")?.textContent).toBe("tiles"),
    )
    expect(
      screen.queryByRole("dialog", { name: "Settings" }),
    ).not.toBeInTheDocument()
  })

  test("opens help from the command palette", async () => {
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette).getByText("Help"))

    expect(await screen.findByRole("dialog", { name: "Help" })).toBeInTheDocument()
  })

  test("opens update checks in About from the command palette", async () => {
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette).getByText("Check for updates…"))

    const settings = await screen.findByRole("dialog", { name: "Settings" })
    expect(
      within(settings).getByRole("heading", { name: "About" }),
    ).toBeInTheDocument()
  })

  test("shows the Hacker News stream", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          hits: [
            {
              objectID: "1",
              title: "A front page story",
              url: "https://example.com/story",
              points: 42,
              num_comments: 7,
              author: "pg",
            },
          ],
        }),
      })),
    )
    render(App)

    expect(
      screen.getByRole("heading", { name: "Hacker News" }),
    ).toBeInTheDocument()
    expect(await screen.findByText("A front page story")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "7 comments" }),
    ).toHaveAttribute("href", "https://news.ycombinator.com/item?id=1")
    expect(screen.getByText("42 points")).toBeInTheDocument()
    expect(screen.getByText("example.com")).toBeInTheDocument()

    const tldr = await screen.findByRole("link", { name: "TL;DR" })
    expect(tldr).toHaveAttribute("target", "_blank")
    expect(tldr).toHaveAttribute("rel", "noreferrer")
    await waitFor(() => {
      const prompt = new URL(tldr.getAttribute("href") ?? "").searchParams.get(
        "q",
      )
      expect(prompt).toContain("https://example.com/story")
      expect(prompt).toContain("https://news.ycombinator.com/item?id=1")
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test("shows the five settings sections without an Experimental pane", async () => {
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    const nav = within(settings).getByRole("navigation", {
      name: "Settings sections",
    })
    const labels = within(nav)
      .getAllByRole("button")
      .map((button) => button.textContent?.trim())
    expect(labels).toEqual(["General", "Appearance", "AI", "Data", "About"])
    expect(
      within(nav).queryByRole("button", { name: "Experimental" }),
    ).not.toBeInTheDocument()
    expect(within(settings).getByText("GitHub owners")).toBeInTheDocument()
  })

  test("applies a palette preset and customizes its colors", async () => {
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    await user.click(within(settings).getByRole("button", { name: "Appearance" }))
    await user.click(
      within(settings).getByRole("button", { name: "Midnight palette" }),
    )

    const root = document.documentElement
    expect(root.style.getPropertyValue("--bg")).toBe("#1a2338")
    expect(root.dataset.theme).toBe("dark")
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}").palette).toEqual(
      {
        canvas: "#1a2338",
        panel: "#0f172a",
        selected: "#2e4a7d",
        accent: "#f2458f",
      },
    )

    fireEvent.input(within(settings).getByLabelText("Canvas hex color"), {
      target: { value: "#ffffff" },
    })
    expect(root.style.getPropertyValue("--bg")).toBe("#ffffff")
    expect(root.dataset.theme).toBe("light")

    await user.click(
      within(settings).getByRole("button", { name: "Use Tiles default" }),
    )
    expect(root.style.getPropertyValue("--bg")).toBe("")
  })

  test("evaluates an expression in the palette and copies it", async () => {
    const user = userEvent.setup()
    const writeText = vi
      .spyOn(window.navigator.clipboard, "writeText")
      .mockResolvedValue(undefined)
    render(App)

    fireEvent.keyDown(document.body, { key: "/" })
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.type(paletteSearchField(palette), "18*3")

    const action = within(palette).getByRole("option", { name: /Copy 54/ })
    expect(action).toBeVisible()
    expect(within(palette).getByText("= 54 · Enter to copy")).toBeVisible()

    await user.click(action)
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Search and commands" }),
      ).not.toBeInTheDocument(),
    )
    expect(writeText).toHaveBeenCalledWith("54")
  })

  test("bulk adds pasted links in one undoable step", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette).getByText("Add links…"))

    const dialog = await screen.findByRole("dialog", { name: "Add links" })
    expect(within(dialog).getByLabelText("URLs")).toHaveValue("")

    await user.type(
      within(dialog).getByLabelText("URLs"),
      "a.example b.example c.example",
    )
    expect(within(dialog).getByText("3 links")).toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "Add 3 links" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add links" })).not.toBeInTheDocument(),
    )

    expect(screen.getByRole("link", { name: "Open a.example" })).toHaveAttribute(
      "href",
      "https://a.example/",
    )
    expect(screen.getByText("Added 3 links")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: "Open a.example" }),
      ).not.toBeInTheDocument(),
    )
  })

  test("adds a pasted Markdown board as new groups in one undoable step", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette).getByText("Add links…"))

    const dialog = await screen.findByRole("dialog", { name: "Add links" })
    const field = within(dialog).getByLabelText("URLs")
    await user.click(field)
    await user.paste("## Imported\n- [Example](https://example.com/)\n")

    expect(within(dialog).getByText("1 group · 1 link · 0 folders")).toBeInTheDocument()
    expect(within(dialog).queryByText("Group")).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "Add 1 group" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add links" })).not.toBeInTheDocument(),
    )

    expect(screen.getByRole("heading", { name: "Imported" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open Example" })).toHaveAttribute(
      "href",
      "https://example.com/",
    )
    expect(screen.getByText("Added 1 group")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Imported" }),
      ).not.toBeInTheDocument(),
    )
  })

  test("shows the parser error for pasted Markdown that is not a board", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette).getByText("Add links…"))

    const dialog = await screen.findByRole("dialog", { name: "Add links" })
    const field = within(dialog).getByLabelText("URLs")
    await user.click(field)
    await user.paste("## Imported\njust prose\n")

    expect(within(dialog).getByRole("alert")).toHaveTextContent("Line 2:")
    expect(
      within(dialog).getByRole("button", { name: "Add 0 groups" }),
    ).toBeDisabled()
  })

  test("offers Add links in the command palette", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    expect(within(palette).getByText("Add links…")).toBeInTheDocument()
  })

  test("turns a multi-URL paste in Add link into the bulk dialog", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Add link to Pinned" }))
    const url = await screen.findByLabelText("URL")
    await user.click(url)
    await user.paste("a.example b.example")

    const dialog = await screen.findByRole("dialog", { name: "Add links" })
    expect(within(dialog).getByLabelText("URLs")).toHaveValue(
      "a.example b.example",
    )
    expect(within(dialog).getByText("2 links")).toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "Add 2 links" }))
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Add links" }),
      ).not.toBeInTheDocument(),
    )
    expect(screen.getByRole("link", { name: "Open a.example" })).toHaveAttribute(
      "href",
      "https://a.example/",
    )
    expect(screen.getByText("Added 2 links")).toBeInTheDocument()
  })

  test("leaves a multi-URL paste inside a folder dialog alone", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Actions for Pinned" }))
    await user.click(await screen.findByRole("menuitem", { name: "Add folder" }))
    await user.type(await screen.findByLabelText("Folder name"), "Dev")
    await user.click(screen.getByRole("button", { name: "Save" }))

    const folder = await screen.findByRole("button", { name: "Open folder Dev" })
    await user.click(folder)
    const popover = await screen.findByRole("dialog", { name: "Dev" })
    await user.click(within(popover).getByRole("button", { name: "Add link" }))

    const url = await screen.findByLabelText("URL")
    await user.click(url)
    await user.paste("a.example b.example")

    expect(
      screen.queryByRole("dialog", { name: "Add links" }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText("URL")).toHaveValue("a.example b.example")
  })

  test("keeps GitHub owners from the settings field", async () => {
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })

    expect(within(settings).getByText(/\(9\/10\)/)).toBeInTheDocument()
    for (const owner of [
      "vercel-labs",
      "anomalyco",
      "coollabsio",
      "anthropics",
      "openai",
      "pithings",
      "prime-radiant-inc",
      "R44VC0RP",
      "kitlangton",
    ]) {
      await user.click(
        within(settings).getByRole("button", { name: `Remove ${owner}` }),
      )
    }

    const owners = await within(settings).findByLabelText("GitHub owners")
    await user.type(owners, "acme, new-org{Enter}")

    expect(owners).toHaveValue("")
    expect(within(settings).getByText(/\(2\/10\)/)).toBeInTheDocument()
    expect(
      within(settings).getByRole("button", { name: "Remove acme" }),
    ).toBeInTheDocument()
    expect(
      within(settings).getByRole("button", { name: "Remove new-org" }),
    ).toBeInTheDocument()

    await user.type(owners, "ACME")
    await user.click(within(settings).getByRole("button", { name: "Add" }))
    expect(
      within(settings).getByText("“ACME” is already in the list."),
    ).toBeInTheDocument()

    await user.clear(owners)
    await user.type(owners, "-bad")
    await user.click(within(settings).getByRole("button", { name: "Add" }))
    expect(
      within(settings).getByText("Invalid GitHub handle “-bad”."),
    ).toBeInTheDocument()

    const stored = JSON.parse(localStorage.getItem("tiles:settings:v1") ?? "{}")
    expect(stored.githubOwners).toEqual(["acme", "new-org"])
  })

  test("renders the board, Hacker News and GitHub as three columns", async () => {
    seed(seeded)
    localStorage.setItem(
      "tiles:settings:v1",
      JSON.stringify({ githubOwners: ["acme"] }),
    )
    const recent = new Date(Date.now() - 60_000).toISOString()
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes("hn.algolia.com")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              hits: [
                {
                  objectID: "1",
                  title: "A front page story",
                  url: "https://example.com/story",
                  points: 42,
                  num_comments: 7,
                },
              ],
            }),
          }
        }
        if (url.includes("/releases")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              releases: [
                {
                  tag: "v2.0.0",
                  name: "Lib 2.0",
                  publishedAt: recent,
                },
              ],
            }),
          }
        }
        if (url.includes("api.github.com")) {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                full_name: "acme/lib",
                created_at: "2020-01-01T00:00:00Z",
                pushed_at: recent,
              },
            ],
          }
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            repos: [
              {
                repo: "acme/lib",
                description: "A small library",
                stars: 2700,
                createdAt: "2020-01-01T00:00:00Z",
                pushedAt: "2026-11-14T10:00:00Z",
              },
            ],
          }),
        }
      }),
    )
    render(App)

    const workspace = document.querySelector(".workspace")
    const columns = Array.from(workspace?.children ?? [])
    expect(columns).toHaveLength(3)
    expect(columns[0]).toHaveClass("groups-column")
    expect(
      within(columns[1] as HTMLElement).getByRole("heading", {
        name: "Hacker News",
      }),
    ).toBeInTheDocument()
    expect(
      within(columns[2] as HTMLElement).getByRole("heading", {
        name: "GitHub",
      }),
    ).toBeInTheDocument()
    expect(screen.queryByRole("tab")).not.toBeInTheDocument()

    expect(await screen.findByText("A front page story")).toBeInTheDocument()
    expect(await screen.findByText(/Lib 2.0/)).toBeInTheDocument()
    expect(screen.getByText(/acme\/lib/)).toBeInTheDocument()
    expect(screen.getByText("★ 2.7k")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "acme/lib" })).toHaveAttribute(
      "href",
      "https://github.com/acme/lib/releases/tag/v2.0.0",
    )
    expect(
      screen.getByRole("heading", { name: "Pinned" }),
    ).toBeInTheDocument()
  })

  test("renders board cells as pictures with names and one add cell per group", () => {
    seed(seeded)
    render(App)

    const board = screen.getByRole("region", { name: "Board" })
    const cell = within(board).getByRole("link", { name: "Open GitHub" })
    expect(cell).not.toHaveTextContent("github.com")
    expect(cell.querySelector("img, [data-letter]")).not.toBeNull()
    expect(
      within(board).getByRole("button", { name: "Add link to Pinned" }),
    ).toBeInTheDocument()
    expect(
      within(board).getByRole("button", { name: "Add link to Work" }),
    ).toBeInTheDocument()
  })

  test("marks a stream busy and keeps its rows empty while it loads", () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ githubOwners: ["acme"] }),
    )
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    )
    render(App)

    const hn = screen.getByRole("region", { name: "Hacker News" })
    expect(hn).toHaveAttribute("aria-busy", "true")
    expect(within(hn).queryByRole("link")).toBeNull()
  })

  test("tells Hacker News apart from a broken fetch with one quiet line", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })),
    )
    render(App)

    const hn = screen.getByRole("region", { name: "Hacker News" })
    expect(
      await within(hn).findByText(/Couldn’t load Hacker News/),
    ).toBeInTheDocument()
    expect(hn).toHaveAttribute("aria-busy", "false")
    expect(
      within(hn).getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument()
  })

  test("keeps Hacker News rows and shows a stale notice when a refresh fails", async () => {
    const user = userEvent.setup()
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ githubOwners: [] }),
    )
    let hnCalls = 0
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (!url.includes("hn.algolia.com")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ hits: [], repos: [], releases: [] }),
          }
        }
        hnCalls += 1
        if (hnCalls === 2) {
          return {
            ok: false,
            status: 503,
            json: async () => ({}),
          }
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            hits: [
              {
                objectID: "1",
                title: "A front page story",
                url: "https://example.com/story",
                points: 42,
                num_comments: 7,
                author: "pg",
              },
            ],
          }),
        }
      }),
    )
    render(App)

    const hn = screen.getByRole("region", { name: "Hacker News" })
    expect(
      await within(hn).findByText("A front page story"),
    ).toBeInTheDocument()
    expect(
      within(hn).queryByText(/Couldn’t refresh Hacker News/),
    ).not.toBeInTheDocument()

    await user.click(
      within(hn).getByRole("button", { name: "Refresh Hacker News" }),
    )

    expect(
      await within(hn).findByText(
        /Couldn’t refresh Hacker News\. Showing older stories\./,
      ),
    ).toBeInTheDocument()
    expect(
      within(hn).getByRole("status"),
    ).toHaveTextContent(/Couldn’t refresh Hacker News/)
    // The stale rows stay, and retry stays reachable in that state.
    expect(
      within(hn).getByText("A front page story"),
    ).toBeInTheDocument()
    expect(hn).toHaveAttribute("aria-busy", "false")

    await user.click(
      within(hn).getByRole("button", { name: "Try again" }),
    )

    await waitFor(() =>
      expect(
        within(hn).queryByText(/Couldn’t refresh Hacker News/),
      ).not.toBeInTheDocument(),
    )
    expect(
      within(hn).getByText("A front page story"),
    ).toBeInTheDocument()
    expect(hnCalls).toBe(3)
  })

  test("caps Hacker News rows while GitHub loads a full tranche", async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ githubOwners: ["acme"] }),
    )
    const nowIso = new Date().toISOString()
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes("/releases")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              releases: [
                { tag: "v1.0.0", name: "Lib 1.0", publishedAt: nowIso },
              ],
            }),
          }
        }
        if (url.includes("api.github.com")) {
          return {
            ok: true,
            status: 200,
            json: async () =>
              Array.from({ length: 15 }, (_, index) => ({
                full_name: `acme/lib${index}`,
                created_at: "2020-01-01T00:00:00Z",
                pushed_at: nowIso,
              })),
          }
        }
        if (url.includes("ungh.cc")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              repos: Array.from({ length: 15 }, (_, index) => ({
                repo: `acme/lib${index}`,
                createdAt: "2020-01-01T00:00:00Z",
                pushedAt: nowIso,
              })),
            }),
          }
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            hits: Array.from({ length: 25 }, (_, index) => ({
              objectID: String(index),
              title: `Story ${index}`,
              url: `https://example.com/${index}`,
              points: 10,
              num_comments: 2,
              created_at_i: 1_764_000_000,
            })),
          }),
        }
      }),
    )
    render(App)

    const hn = screen.getByRole("region", { name: "Hacker News" })
    await waitFor(() =>
      expect(within(hn).getAllByRole("listitem")).toHaveLength(18),
    )
    // The first GitHub tranche covers fifteen candidates, so all fifteen
    // release rows render; the rest load as the reader scrolls.
    const github = screen.getByRole("region", { name: "GitHub" })
    await waitFor(() =>
      expect(within(github).getAllByRole("listitem")).toHaveLength(15),
    )
  })

  test("asks for GitHub owners instead of showing an empty stream", async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ githubOwners: [] }))
    render(App)

    expect(
      await screen.findByText(/No GitHub accounts yet/),
    ).toBeInTheDocument()
  })

  test("shows a GitHub failure instead of an empty panel", async () => {
    localStorage.setItem(
      "tiles:settings:v1",
      JSON.stringify({
        githubOwners: ["ghost"],
      }),
    )
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 404,
        headers: { get: () => null },
        json: async () => ({}),
      })),
    )
    render(App)

    expect(
      await screen.findByText("Unknown GitHub owner “ghost”."),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "GitHub" })).toBeInTheDocument()
    expect(screen.queryByText("Nothing recent.")).not.toBeInTheDocument()
  })

  test("shows only the newest same-day GitHub release and disables refresh while loading", async () => {
    localStorage.setItem(
      "tiles:settings:v1",
      JSON.stringify({
        githubOwners: ["acme"],
      }),
    )
    const nowIso = new Date().toISOString()
    const deferred: Array<(value: Response) => void> = []
    let holdNext = false

    const githubFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (holdNext) {
        return new Promise<Response>((resolve) => {
          deferred.push(resolve)
        })
      }
      if (url.includes("/releases")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            releases: [
              { tag: "v2.0.0", name: "Lib 2.0", publishedAt: nowIso },
              { tag: "v1.9.0", name: "Lib 1.9", publishedAt: nowIso },
            ],
          }),
        } as Response
      }
      if (url.includes("api.github.com")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              full_name: "acme/lib",
              created_at: "2020-01-01T00:00:00Z",
              pushed_at: nowIso,
            },
          ],
        } as Response
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          repos: [
            {
              repo: "acme/lib",
              createdAt: "2020-01-01T00:00:00Z",
              pushedAt: nowIso,
            },
          ],
        }),
      } as Response
    })
    vi.stubGlobal("fetch", githubFetch)
    const user = userEvent.setup()
    const { container } = render(App)

    // Same repository, same day: only the newest release renders, headlined
    // by the repository, with the release name in its meta line.
    const link = await screen.findByRole("link", { name: "acme/lib" })
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/acme/lib/releases/tag/v2.0.0",
    )
    expect(screen.getByText(/Lib 2.0/)).toBeInTheDocument()
    expect(screen.queryByText(/Lib 1.9/)).not.toBeInTheDocument()
    const github = container.querySelector('section[aria-label="GitHub"]')
    expect(github).not.toBeNull()
    expect(within(github as HTMLElement).getAllByRole("listitem")).toHaveLength(1)

    const refresh = screen.getByRole("button", { name: "Refresh GitHub" })
    expect(refresh).toBeEnabled()

    holdNext = true
    await user.click(refresh)

    expect(refresh).toBeDisabled()
    expect(refresh.querySelector("svg")).toHaveClass("feed-refresh-spin")

    holdNext = false
    for (const resolve of deferred) {
      resolve({
        ok: true,
        status: 200,
        json: async () => ({ repos: [] }),
      } as Response)
    }

    await waitFor(() => expect(refresh).toBeEnabled())
    expect(refresh.querySelector("svg")).not.toHaveClass("feed-refresh-spin")
  })

  test("recovers from unreadable saved data without overwriting it", async () => {
    localStorage.setItem(STORAGE_KEY, "{broken")
    const user = userEvent.setup()
    render(App)

    expect(
      screen.getByRole("heading", { name: "Couldn’t read your saved tiles" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add link to Pinned" })).not.toBeInTheDocument()

    expect(screen.getByRole("button", { name: "Start fresh" })).toHaveAttribute(
      "data-agent-confirm",
    )
    await user.click(screen.getByRole("button", { name: "Start fresh" }))
    // Landing-first (#49): Start fresh clears to the zero-groups landing.
    expect(
      screen.getByRole("heading", { name: "Your start page is empty" }),
    ).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}").groups).toEqual([])
    expect(localStorage.getItem(STORAGE_KEY)).not.toBe("{broken")
  })

  test("shows results without filtering the board", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.type(paletteSearchField(palette), "github")

    expect(
      within(palette).getByRole("option", { name: /GitHub/ }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        within(palette).queryByRole("option", { name: /MDN/ }),
      ).not.toBeInTheDocument(),
    )
    expect(
      screen.getAllByRole("link", { name: /^Open (GitHub|MDN|Linear)$/ }),
    ).toHaveLength(3)
  })

  test("asks before deleting a link and cancels safely", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await user.click(
      screen.getByRole("button", { name: "Actions for GitHub, github.com in Pinned" }),
    )
    await user.click(await screen.findByRole("menuitem", { name: "Delete link…" }))

    expect(
      await screen.findByRole("alertdialog", { name: "Delete “GitHub”?" }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("link", { name: "Open GitHub" })).toBeInTheDocument()

    await user.click(
      screen.getByRole("button", { name: "Actions for GitHub, github.com in Pinned" }),
    )
    await user.click(await screen.findByRole("menuitem", { name: "Delete link…" }))
    await user.click(await screen.findByRole("button", { name: "Delete GitHub" }))

    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Open GitHub" })).not.toBeInTheDocument(),
    )
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain("GitHub")
  })

  test("keeps the full long name on the delete confirm button", async () => {
    const longTitle = "A".repeat(120)
    seed({
      version: 1,
      groups: [
        {
          id: "g1",
          title: "Pinned",
          tiles: [
            { id: "l1", kind: "link", title: longTitle, url: "https://example.com/" },
          ],
        },
      ],
    })
    const user = userEvent.setup()
    render(App)

    // Tile menu labels carry host/group context since #31 (`tileLabel`).
    await user.click(
      screen.getByRole("button", {
        name: `Actions for ${longTitle}, example.com in Pinned`,
      }),
    )
    await user.click(await screen.findByRole("menuitem", { name: "Delete link…" }))

    const confirm = await screen.findByRole("button", {
      name: `Delete ${longTitle}`,
    })
    // The label may ellipsize visually, but the full name stays available.
    expect(confirm).toHaveAttribute("title", `Delete ${longTitle}`)
    expect(confirm).toHaveAttribute("aria-label", `Delete ${longTitle}`)
    expect(confirm.querySelector(".confirm-label")).toHaveTextContent(
      `Delete ${longTitle}`,
    )
    expect(confirm).toHaveAttribute(
      "data-agent-confirm",
      expect.stringContaining(longTitle),
    )

    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("link", { name: `Open ${longTitle}` })).toBeInTheDocument()
  })

  test("reorders groups with the keyboard", async () => {
    seed(seeded)
    render(App)

    const handle = screen.getByRole("button", { name: "Reorder group Pinned" })
    handle.focus()
    await fireEvent.keyDown(handle, { key: " " })
    await fireEvent.keyDown(handle, { key: "ArrowDown" })
    await fireEvent.keyDown(handle, { key: " " })

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Board
      expect(saved.groups.map((group) => group.title)).toEqual([
        "Work",
        "Pinned",
      ])
    })
  })

  test("reorders groups by dragging the group handle with a pointer", async () => {
    seed(seeded)
    const { container } = render(App)

    const group1 = container.querySelector("#group-g1") as HTMLElement
    const group2 = container.querySelector("#group-g2") as HTMLElement
    vi.spyOn(group1, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 800, 180),
    )
    vi.spyOn(group2, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 210, 800, 180),
    )

    const handle = screen.getByRole("button", { name: "Reorder group Pinned" })
    handle.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: 1,
        clientX: 20,
        clientY: 20,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
      }),
    )

    document.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        cancelable: true,
        buttons: 1,
        clientX: 20,
        clientY: 360,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
      }),
    )

    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))

    document.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: 0,
        clientX: 20,
        clientY: 360,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
      }),
    )

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Board
      expect(saved.groups.map((group) => group.title)).toEqual([
        "Work",
        "Pinned",
      ])
    })
  })

  test("moves groups up and down from the group menu and disables boundary actions", async () => {
    const user = userEvent.setup()
    seed(seeded)
    render(App)

    await user.click(screen.getByRole("button", { name: "Actions for Pinned" }))
    const moveUpFirst = await screen.findByRole("menuitem", { name: "Move up" })
    const moveDownFirst = screen.getByRole("menuitem", { name: "Move down" })
    expect(moveUpFirst).toHaveAttribute("aria-disabled", "true")
    expect(moveDownFirst).not.toHaveAttribute("aria-disabled", "true")

    await user.click(moveDownFirst)
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Board
      expect(saved.groups.map((group) => group.title)).toEqual([
        "Work",
        "Pinned",
      ])
    })

    await user.click(screen.getByRole("button", { name: "Actions for Pinned" }))
    const moveUpSecond = await screen.findByRole("menuitem", { name: "Move up" })
    const moveDownSecond = screen.getByRole("menuitem", { name: "Move down" })
    expect(moveDownSecond).toHaveAttribute("aria-disabled", "true")
    expect(moveUpSecond).not.toHaveAttribute("aria-disabled", "true")

    await user.click(moveUpSecond)
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Board
      expect(saved.groups.map((group) => group.title)).toEqual([
        "Pinned",
        "Work",
      ])
    })
  })

  test("reorders tiles with the keyboard", async () => {
    seed(seeded)
    render(App)

    const links = screen.getAllByRole("link")
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      "Open GitHub",
      "Open MDN",
      "Open Linear",
    ])

    const handle = screen.getByRole("button", {
      name: "Reorder GitHub, github.com in Pinned",
    })
    handle.focus()
    await fireEvent.keyDown(handle, { key: " " })
    await fireEvent.keyDown(handle, { key: "ArrowRight" })
    await fireEvent.keyDown(handle, { key: " " })

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Board
      expect(saved.groups[0].tiles.map((tile) => tile.title)).toEqual([
        "MDN",
        "GitHub",
      ])
    })
  })

  test("renders saved groups and their counts", () => {
    seed(seeded)
    render(App)

    expect(screen.getByRole("heading", { name: "Pinned" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Work" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open Linear" })).toHaveAttribute(
      "href",
      "https://linear.app/",
    )
  })

  test("opens tile and folder links in a new tab when openLinksInNewTab is enabled", async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ openLinksInNewTab: true }))
    seed({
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
            {
              id: "f1",
              kind: "folder",
              title: "Dev",
              links: [
                {
                  id: "fl1",
                  title: "MDN",
                  url: "https://developer.mozilla.org/",
                },
              ],
            },
          ],
        },
      ],
    })
    const user = userEvent.setup()
    render(App)

    const tileLink = screen.getByRole("link", { name: "Open GitHub" })
    expect(tileLink).toHaveAttribute("target", "_blank")
    expect(tileLink).toHaveAttribute("rel", "noreferrer")

    await user.click(screen.getByRole("button", { name: "Open folder Dev" }))
    const popover = await screen.findByRole("dialog", { name: "Dev" })
    const folderLink = await within(popover).findByRole("link", { name: "Open link MDN" })
    expect(folderLink).toHaveAttribute("target", "_blank")
    expect(folderLink).toHaveAttribute("rel", "noreferrer")

    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: "Add link to Pinned" }))
    const dialog = await screen.findByRole("dialog", { name: "New link" })
    expect(within(dialog).getByText("Links open in a new tab.")).toBeInTheDocument()
  })

  test("shows the landing on a true first run and writes nothing until the first save (#49)", async () => {
    const user = userEvent.setup()
    const first = render(App)

    expect(
      screen.getByRole("heading", { name: "Your start page is empty" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Add link to Pinned" }),
    ).not.toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    expect(await screen.findByRole("dialog", { name: "New link" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New link" })).not.toBeInTheDocument(),
    )
    expect(
      screen.getByRole("heading", { name: "Your start page is empty" }),
    ).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    await user.type(await screen.findByLabelText("URL"), "github.com")
    await user.type(screen.getByLabelText("Title"), "GitHub")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(
      await screen.findByRole("link", { name: "Open GitHub" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Pinned" })).toBeInTheDocument()
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Board
    expect(stored.groups).toHaveLength(1)
    expect(stored.groups[0].title).toBe("Pinned")
    expect(stored.groups[0].tiles[0]).toMatchObject({
      title: "GitHub",
      url: "https://github.com/",
    })

    first.unmount()
    render(App)
    expect(screen.getByRole("heading", { name: "Pinned" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open GitHub" })).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Your start page is empty" }),
    ).not.toBeInTheDocument()
  })

  test("keeps the board empty when canceling Add your first link on EmptyBoard", async () => {
    seed({ version: 1, groups: [] })
    const user = userEvent.setup()
    render(App)

    expect(
      screen.getByRole("heading", { name: "Your start page is empty" }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    expect(await screen.findByRole("dialog", { name: "New link" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New link" })).not.toBeInTheDocument(),
    )

    expect(
      screen.getByRole("heading", { name: "Your start page is empty" }),
    ).toBeInTheDocument()
    const afterCancel = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Board
    expect(afterCancel.groups).toEqual([])

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    await user.type(await screen.findByLabelText("URL"), "github.com")
    await user.type(screen.getByLabelText("Title"), "GitHub")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(
      await screen.findByRole("link", { name: "Open GitHub" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Pinned" })).toBeInTheDocument()
  })

  test("bulk-pastes links from Add your first link on EmptyBoard and keeps board empty on cancel", async () => {
    seed({ version: 1, groups: [] })
    const user = userEvent.setup()
    render(App)

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    await user.click(await screen.findByLabelText("URL"))
    await user.paste("a.example b.example")

    let dialog = await screen.findByRole("dialog", { name: "Add links" })
    expect(within(dialog).queryByText("Group")).not.toBeInTheDocument()
    expect(within(dialog).getByText("2 links")).toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Add links" }),
      ).not.toBeInTheDocument(),
    )
    expect(
      screen.getByRole("heading", { name: "Your start page is empty" }),
    ).toBeInTheDocument()
    const afterCancel = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Board
    expect(afterCancel.groups).toEqual([])

    await user.click(screen.getByRole("button", { name: "Add your first link" }))
    await user.click(await screen.findByLabelText("URL"))
    await user.paste("a.example b.example")

    dialog = await screen.findByRole("dialog", { name: "Add links" })
    await user.click(within(dialog).getByRole("button", { name: "Add 2 links" }))
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Add links" }),
      ).not.toBeInTheDocument(),
    )

    expect(screen.getByRole("heading", { name: "Pinned" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open a.example" })).toHaveAttribute(
      "href",
      "https://a.example/",
    )
    expect(screen.getByRole("link", { name: "Open b.example" })).toHaveAttribute(
      "href",
      "https://b.example/",
    )
  })

  test("toggles the palette closed on Ctrl+K and Ctrl+F when already open", async () => {
    seed(seeded)
    render(App)

    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true })
    expect(
      await screen.findByRole("dialog", { name: "Search and commands" }),
    ).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true })
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Search and commands" }),
      ).not.toBeInTheDocument(),
    )

    fireEvent.keyDown(document.body, { key: "f", ctrlKey: true })
    expect(
      await screen.findByRole("dialog", { name: "Search and commands" }),
    ).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: "f", ctrlKey: true })
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Search and commands" }),
      ).not.toBeInTheDocument(),
    )
  })

  test("does not open the palette on Meta+K or Ctrl+K over Settings", async () => {
    seed(seeded)
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    await waitFor(() => expect(location.hash).toBe("#/settings/general"))

    const search = within(settings).getByLabelText("Search settings")
    search.focus()
    await waitFor(() => expect(document.activeElement).toBe(search))

    for (const modifier of [{ metaKey: true }, { ctrlKey: true }]) {
      fireEvent.keyDown(search, { key: "k", ...modifier })
      expect(
        screen.queryByRole("dialog", { name: "Search and commands" }),
      ).not.toBeInTheDocument()
      expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument()
      expect(location.hash).toBe("#/settings/general")
      expect(settings.contains(document.activeElement)).toBe(true)
    }

    // Bare typing and Ctrl+F must likewise stay inert over an open dialog.
    fireEvent.keyDown(search, { key: "f", ctrlKey: true })
    fireEvent.keyDown(document.body, { key: "g" })
    expect(
      screen.queryByRole("dialog", { name: "Search and commands" }),
    ).not.toBeInTheDocument()
    expect(location.hash).toBe("#/settings/general")
    expect(settings.contains(document.activeElement)).toBe(true)
  })

  test("opens the palette on a bare k and closes it on Meta+K", async () => {
    seed(seeded)
    render(App)

    fireEvent.keyDown(document.body, { key: "k" })
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    expect(
      within(palette).getByLabelText("Search tiles, the web, or run a command"),
    ).toHaveValue("k")

    fireEvent.keyDown(document.body, { key: "k", metaKey: true })
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Search and commands" }),
      ).not.toBeInTheDocument(),
    )
  })

  test("does not open the palette on the Recovery screen", async () => {
    localStorage.setItem(STORAGE_KEY, "{broken")
    render(App)

    expect(
      screen.getByRole("heading", { name: "Couldn’t read your saved tiles" }),
    ).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: "g" })
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true })
    expect(
      screen.queryByRole("dialog", { name: "Search and commands" }),
    ).not.toBeInTheDocument()
  })

  test("defers creating a group from the palette on an empty board until save", async () => {
    seed({ version: 1, groups: [] })
    const user = userEvent.setup()
    render(App)

    expect(screen.getByText("Your start page is empty")).toBeInTheDocument()

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette).getByText("Add link"))

    const tileDialog = await screen.findByRole("dialog", { name: "New link" })
    await user.click(within(tileDialog).getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New link" })).not.toBeInTheDocument(),
    )
    expect(screen.getByText("Your start page is empty")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Pinned" })).not.toBeInTheDocument()

    await openPalette(user)
    const palette2 = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette2).getByText("Add link"))

    await user.type(await screen.findByLabelText("URL"), "example.com")
    await user.type(screen.getByLabelText("Title"), "Example")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("heading", { name: "Pinned" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open Example" })).toBeInTheDocument()
  })

  test("syncs GitHub owners and clears pending input/errors on reset and close", async () => {
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })

    const owners = await within(settings).findByLabelText("GitHub owners")
    await user.type(owners, "acme{Enter}")
    await user.type(owners, "-bad{Enter}")
    // acme filled the last slot (10/10): Enter is now a no-op there, like
    // the disabled Add button — no error, and the pending text stays (#38 F5).
    expect(within(settings).getByText(/\(10\/10\)/)).toBeInTheDocument()
    expect(owners).toHaveValue("-bad")
    expect(
      within(settings).queryByText("Invalid GitHub handle “-bad”."),
    ).not.toBeInTheDocument()

    const footerReset = within(settings).getByRole("button", {
      name: "Reset to defaults",
    })
    await user.click(footerReset)

    const confirm = await screen.findByRole("alertdialog", {
      name: "Reset settings to defaults?",
    })
    const cancel = within(confirm).getByRole("button", { name: "Cancel" })
    await waitFor(() => expect(document.activeElement).toBe(cancel))
    expect(
      within(confirm).getByRole("button", { name: "Reset to defaults" }),
    ).toHaveAttribute("data-agent-confirm", "Resets all settings to the defaults")
    // Nothing changes until the reset is confirmed. (The "-bad" Enter at
    // the cap above was a no-op, so there is still no error to show — #38 F5.)
    expect(
      await within(settings).findByLabelText("GitHub owners"),
    ).toHaveValue("-bad")
    expect(
      within(settings).queryByText("Invalid GitHub handle “-bad”."),
    ).not.toBeInTheDocument()
    expect(within(settings).getByText(/\(10\/10\)/)).toBeInTheDocument()

    await user.click(cancel)
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    )
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(settings).getByRole("button", { name: "Reset to defaults" }),
      ),
    )
    expect(
      await within(settings).findByLabelText("GitHub owners"),
    ).toHaveValue("-bad")

    await user.click(
      within(settings).getByRole("button", { name: "Reset to defaults" }),
    )
    const resetConfirm = await screen.findByRole("alertdialog", {
      name: "Reset settings to defaults?",
    })
    await user.click(
      within(resetConfirm).getByRole("button", { name: "Reset to defaults" }),
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument(),
    )
    expect(
      await screen.findByText("Reset settings to defaults"),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const resetSettings = await screen.findByRole("dialog", { name: "Settings" })
    const resetOwners = await within(resetSettings).findByLabelText("GitHub owners")
    expect(resetOwners).toHaveValue("")
    expect(
      within(resetSettings).queryByText("Invalid GitHub handle “-bad”."),
    ).not.toBeInTheDocument()
    expect(within(resetSettings).getByText(/\(9\/10\)/)).toBeInTheDocument()
    expect(
      within(resetSettings).getByRole("button", { name: "Remove vercel-labs" }),
    ).toBeInTheDocument()
    expect(
      within(resetSettings).getByRole("button", { name: "Remove kitlangton" }),
    ).toBeInTheDocument()

    await user.type(resetOwners, "-still-bad{Enter}")
    expect(
      within(resetSettings).getByText("Invalid GitHub handle “-still-bad”."),
    ).toBeInTheDocument()
    await user.click(within(resetSettings).getByRole("button", { name: "Done" }))

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const reopened = await screen.findByRole("dialog", { name: "Settings" })
    expect(
      await within(reopened).findByLabelText("GitHub owners"),
    ).toHaveValue("")
    expect(
      within(reopened).queryByText("Invalid GitHub handle “-still-bad”."),
    ).not.toBeInTheDocument()

    const stored = JSON.parse(localStorage.getItem("tiles:settings:v1") ?? "{}")
    expect(stored.githubOwners).toEqual([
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
  })

  test("asks before resetting settings, cancels byte-identical and undoes a reset", async () => {
    const custom = JSON.stringify({
      searchEngine: "brave",
      theme: "dark",
      openLinksInNewTab: true,
      githubOwners: ["acme"],
      aiProvider: "claude",
      aiCustomUrl: "",
      aiPrompts: {
        hn: "custom hn prompt",
        repo: "custom repo prompt",
        release: "custom release prompt",
      },
    })
    localStorage.setItem(SETTINGS_KEY, custom)
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    expect(
      within(settings).getByRole("button", { name: "Remove acme" }),
    ).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe("dark")

    await user.click(
      within(settings).getByRole("button", { name: "Reset to defaults" }),
    )
    const confirm = await screen.findByRole("alertdialog", {
      name: "Reset settings to defaults?",
    })
    expect(
      within(confirm).getByText(/theme, search engine, GitHub owners/),
    ).toBeInTheDocument()
    expect(
      within(confirm).getByRole("button", { name: "Reset to defaults" }),
    ).toHaveAttribute("data-agent-confirm")
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    )
    expect(localStorage.getItem(SETTINGS_KEY)).toBe(custom)
    expect(document.documentElement.dataset.theme).toBe("dark")
    expect(
      within(settings).getByRole("button", { name: "Remove acme" }),
    ).toBeInTheDocument()

    await user.click(
      within(settings).getByRole("button", { name: "Reset to defaults" }),
    )
    const resetConfirm = await screen.findByRole("alertdialog", {
      name: "Reset settings to defaults?",
    })
    await user.click(
      within(resetConfirm).getByRole("button", { name: "Reset to defaults" }),
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument(),
    )

    const resetStored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}")
    expect(resetStored.theme).toBe("system")
    expect(resetStored.searchEngine).toBe("duckduckgo")
    expect(resetStored.aiProvider).toBe("duck")
    expect(resetStored.githubOwners).not.toContain("acme")
    expect(resetStored.aiPrompts.hn).not.toBe("custom hn prompt")
    expect(document.documentElement.dataset.theme).toBeUndefined()

    expect(
      await screen.findByText("Reset settings to defaults"),
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() =>
      expect(
        screen.queryByText("Reset settings to defaults"),
      ).not.toBeInTheDocument(),
    )
    // Undo re-persists the normalized settings object, which now carries
    // the palette field (null = default palette) added after this seed.
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}")).toEqual({
      ...JSON.parse(custom),
      palette: null,
    })
    expect(document.documentElement.dataset.theme).toBe("dark")

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const reopened = await screen.findByRole("dialog", { name: "Settings" })
    expect(
      within(reopened).getByRole("button", { name: "Remove acme" }),
    ).toBeInTheDocument()
  })

  test("disables Add when ten GitHub owners are configured", async () => {
    localStorage.setItem(
      "tiles:settings:v1",
      JSON.stringify({
        githubOwners: Array.from({ length: 10 }, (_, i) => `org-${i}`),
      }),
    )
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })

    expect(within(settings).getByText(/\(10\/10\)/)).toBeInTheDocument()
    expect(within(settings).getByRole("button", { name: "Add" })).toBeDisabled()
  })

  test("filters settings rows with settings search", async () => {
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    const search = within(settings).getByLabelText("Search settings")
    await user.type(search, "owners")

    expect(within(settings).getByText("GitHub owners")).toBeInTheDocument()
    expect(within(settings).queryByText("Theme")).not.toBeInTheDocument()
    expect(within(settings).queryByText("Search engine")).not.toBeInTheDocument()
  })

  test("replaces the board with an imported Markdown file, with undo", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    await user.click(within(settings).getByRole("button", { name: "Data" }))

    const markdown = "## Imported\n- [Example](https://example.com/)\n"
    const file = new File([markdown], "tiles.md", { type: "text/markdown" })
    Object.defineProperty(file, "text", { value: async () => markdown })
    const fileInput = settings.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement
    await user.upload(fileInput, file)

    expect(
      await within(settings).findByText("tiles.md · 1 group · 1 link · 0 folders"),
    ).toBeInTheDocument()
    // Nothing changes until the replacement is confirmed.
    expect(screen.queryByRole("heading", { name: "Imported" })).not.toBeInTheDocument()

    await user.click(within(settings).getByRole("button", { name: "Replace board" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument(),
    )

    expect(screen.getByRole("heading", { name: "Imported" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Pinned" })).not.toBeInTheDocument()
    expect(screen.getByText("Imported a backup")).toBeInTheDocument()
  })

  test("clears search and import state when Settings closes", async () => {
    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    await user.click(within(settings).getByRole("button", { name: "Data" }))

    const fileInput = settings.querySelector('input[type="file"]') as HTMLInputElement
    const invalidFile = new File(["just prose"], "broken.md", {
      type: "text/markdown",
    })
    Object.defineProperty(invalidFile, "text", {
      value: async () => "just prose",
    })
    await user.upload(fileInput, invalidFile)
    expect(await within(settings).findByRole("alert")).toBeInTheDocument()

    const search = within(settings).getByLabelText("Search settings")
    await user.type(search, "import")

    await user.click(within(settings).getByRole("button", { name: "Done" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument(),
    )

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const reopened = await screen.findByRole("dialog", { name: "Settings" })
    expect(within(reopened).getByLabelText("Search settings")).toHaveValue("")
    await user.click(within(reopened).getByRole("button", { name: "Data" }))
    expect(within(reopened).queryByRole("alert")).not.toBeInTheDocument()
  })

  test("left-aligns Settings and Help sidebar nav items", async () => {
    const appCss = readFileSync("src/app.css", "utf8")
    const rule = appCss.match(/\.panel-nav-item,\s*\.panel-nav-item\[data-slot="button"\]\s*\{[^}]*\}/)
    expect(rule?.[0]).toContain("justify-content: flex-start;")
    expect(rule?.[0]).toContain("text-align: left;")

    const user = userEvent.setup()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    const settingsNav = within(settings).getByRole("navigation", {
      name: "Settings sections",
    })
    for (const item of within(settingsNav).getAllByRole("button")) {
      expect(item).toHaveClass("panel-nav-item")
      expect(item).toHaveAttribute("data-slot", "button")
    }

    await user.click(within(settings).getByRole("button", { name: "Done" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument(),
    )

    fireEvent.keyDown(document.body, { key: "?", ctrlKey: true })
    const help = await screen.findByRole("dialog", { name: "Help" })
    const helpNav = within(help).getByRole("navigation", {
      name: "Help topics",
    })
    for (const item of within(helpNav).getAllByRole("button")) {
      expect(item).toHaveClass("panel-nav-item")
      expect(item).toHaveAttribute("data-slot", "button")
    }
  })

  test("enlarges tool hit areas to 44px under coarse pointers only (#50)", () => {
    const appCss = readFileSync("src/app.css", "utf8")
    const blockStart = appCss.indexOf("@media (pointer: coarse)")
    expect(blockStart).toBeGreaterThan(-1)
    const block = appCss.slice(blockStart).match(/@media \(pointer: coarse\) \{[\s\S]*?\n\}/)?.[0]
    expect(block).toBeTruthy()

    const ruleFor = (selector: string) =>
      block?.match(new RegExp(`${selector.replace(".", "\\.")}[^}]*\\}`))?.[0] ?? ""

    // Tile/group menus and the stream refresh: 44px boxes, glyph kept centred
    // by negative margins that preserve the desktop layout footprint.
    for (const selector of [".cell-menu", ".grp-menu", ".stream-refresh"]) {
      const rule = ruleFor(selector)
      expect(rule, selector).toContain("width: 44px;")
      expect(rule, selector).toContain("height: 44px;")
      expect(rule, selector).toContain("margin: -12px;")
    }

    // Drag grips share the .grip base (24px, touch-action retained) at 44px.
    expect(ruleFor(".grip")).toContain("width: 44px;")
    expect(ruleFor(".cell-grip")).toContain("margin: -10px;")
    expect(appCss).toContain("touch-action: none;")

    // Folder-row tools are absolutely positioned: 44px boxes re-centred on
    // the old glyph centres instead of margins.
    const folderMenu = ruleFor(".folder-link-menu")
    expect(folderMenu).toContain("width: 44px;")
    expect(folderMenu).toContain("top: -4px;")
    expect(folderMenu).toContain("right: 18px;")
    const rowGrip = ruleFor(".row-grip")
    expect(rowGrip).toContain("width: 44px;")
    expect(rowGrip).toContain("top: -4px;")
    expect(rowGrip).toContain("right: -7px;")

    // Desktop base sizes stay quiet: grips remain 24px outside the query.
    const gripBase = appCss.match(/^\.grip \{[^}]*\}/m)?.[0] ?? ""
    expect(gripBase).toContain("width: 24px;")
  })

  test("gives visited feed rows the --surface-2 background (#39)", () => {
    const appCss = readFileSync("src/app.css", "utf8")

    // Both streams share the li.row > a.row-title markup the :has() rule
    // keys on, so one rule covers Hacker News and GitHub rows alike.
    for (const path of [
      "src/lib/components/FeedHnStream.svelte",
      "src/lib/components/FeedGithubStream.svelte",
    ]) {
      const source = readFileSync(path, "utf8")
      expect(source, path).toContain('<li class="row">')
      expect(source, path).toContain('class="row-title"')
    }

    // The row background the AGENTS invariant promises: :visited privacy
    // rules confine direct restyling to the link, hence :has() on the row.
    const visitedRow = appCss.match(
      /\.dashboard-stream \.row:has\(\.row-title:visited\)\s*\{[^}]*\}/,
    )
    expect(visitedRow?.[0]).toContain("background: var(--surface-2);")

    // Engines that refuse to style ancestors of a visited link get the same
    // paint from the title's ::after: geometry in the base rule (clicks
    // pass through, the row is the containing stacking context), and the
    // :visited rule flips only background-color, an allowed property.
    const rowBase = appCss.match(/^\.dashboard-stream \.row \{[^}]*\}/m)
    expect(rowBase?.[0]).toContain("position: relative;")
    expect(rowBase?.[0]).toContain("isolation: isolate;")
    const afterBase = appCss.match(
      /\.dashboard-stream \.row-title::after\s*\{[^}]*\}/,
    )
    expect(afterBase?.[0]).toContain("position: absolute;")
    expect(afterBase?.[0]).toContain("inset: 0;")
    expect(afterBase?.[0]).toContain("pointer-events: none;")
    const visitedAfter = appCss.match(
      /\.dashboard-stream \.row-title:visited::after\s*\{[^}]*\}/,
    )
    expect(visitedAfter?.[0]).toContain("background-color: var(--surface-2);")

    // The title still drops to the dim --read colour…
    const visitedTitle = appCss.match(
      /\.dashboard-stream \.row-title:visited\s*\{[^}]*\}/,
    )
    expect(visitedTitle?.[0]).toContain("color: var(--read);")

    // …and --surface-2 is a light-dark() token, so dark mode needs no
    // separate visited rule.
    expect(appCss).toContain("--surface-2: light-dark(")

    // Hover precedence: there is no row hover background to fight the read
    // marker (it persists on hover), but the title hover colour wins over
    // the read colour through the more specific :visited:hover rule.
    const visitedHover = appCss.match(
      /\.dashboard-stream \.row-title:visited:hover\s*\{[^}]*\}/,
    )
    expect(visitedHover?.[0]).toContain("color: var(--muted);")
    expect(appCss.indexOf(".row-title:visited:hover")).toBeGreaterThan(
      appCss.indexOf(".dashboard-stream .row-title:visited {"),
    )
  })

  test("keeps palette search text readable in dark mode", () => {
    const appCss = readFileSync("src/app.css", "utf8")
    const richInput = appCss.match(
      /\.command-input-row rich-input\s*\{[^}]*\}/,
    )?.[0]
    // rich-input's shadow input defaults to near-black (#111827); tie it to
    // the themed text colour so dark palettes and dark mode stay legible.
    expect(richInput).toContain("--ri-input-color: var(--text);")
    expect(appCss).toContain("--text: light-dark(#141413, #faf9f5);")
  })

  test("renders no dock controls and opens the palette from the keyboard", async () => {
    const user = userEvent.setup()
    render(App)

    expect(
      screen.queryByRole("button", { name: "Open command palette" }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Settings" })).not.toBeInTheDocument()
    expect(document.querySelector(".brand-watermark")?.textContent).toBe("tiles")

    await openPalette(user)
    expect(
      await screen.findByRole("dialog", { name: "Search and commands" }),
    ).toBeTruthy()
  })

  test("resets all tiles from the command palette", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.click(within(palette).getByText("Reset all tiles…"))

    const confirm = await screen.findByRole("alertdialog", {
      name: "Reset all tiles?",
    })
    await user.click(
      within(confirm).getByRole("button", { name: "Reset everything" }),
    )

    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: "Open GitHub" }),
      ).not.toBeInTheDocument(),
    )
    // startFresh clears to a zero-groups board, which renders the landing (#49).
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")
    expect(stored.groups).toEqual([])
    expect(
      screen.getByRole("heading", { name: "Your start page is empty" }),
    ).toBeInTheDocument()
  })

  test("returns focus to the invoker when a button-opened dialog closes with Escape", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    const addLink = screen.getByRole("button", { name: "Add link to Pinned" })
    await user.click(addLink)
    expect(await screen.findByRole("dialog", { name: "New link" })).toBeTruthy()

    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New link" })).not.toBeInTheDocument(),
    )
    await waitFor(() => expect(document.activeElement).toBe(addLink))
  })

  test("closes a fresh palette with a single Escape and returns focus to the invoker", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    const addLink = screen.getByRole("button", { name: "Add link to Pinned" })
    addLink.focus()
    await openPalette(user)
    expect(
      await screen.findByRole("dialog", { name: "Search and commands" }),
    ).toBeTruthy()

    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Search and commands" }),
      ).not.toBeInTheDocument(),
    )
    await waitFor(() => expect(document.activeElement).toBe(addLink))
  })

  test("closes a body-opened palette with a single Escape and focuses the board region", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    expect(
      await screen.findByRole("dialog", { name: "Search and commands" }),
    ).toBeTruthy()

    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Search and commands" }),
      ).not.toBeInTheDocument(),
    )
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("region", { name: "Board" }),
      ),
    )
  })

  test("palette Escape clears the query before closing and keeps focus in the field", async () => {
    seed(seeded)
    const user = userEvent.setup()
    render(App)

    await openPalette(user)
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    const field = paletteSearchField(palette)
    await user.type(field, "git")
    const host = within(palette).getByLabelText(
      "Search tiles, the web, or run a command",
    )

    await user.keyboard("{Escape}")
    // First Escape only clears: the palette stays open with focus in its field.
    expect(
      screen.getByRole("dialog", { name: "Search and commands" }),
    ).toBeTruthy()
    await waitFor(() => expect(host).toHaveValue(""))
    expect(document.activeElement).toBe(host)

    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Search and commands" }),
      ).not.toBeInTheDocument(),
    )
    await waitFor(() =>
      expect(document.activeElement).not.toBe(document.body),
    )
  })
})

