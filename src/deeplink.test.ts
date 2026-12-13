import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, test, vi } from "vitest"
import App from "./App.svelte"
import { STORAGE_KEY } from "./lib/board.svelte"
import type { Board } from "./lib/types"

const seeded: Board = {
  version: 1,
  groups: [
    {
      id: "g1",
      title: "Pinned",
      tiles: [
        { id: "l1", kind: "link", title: "GitHub", url: "https://github.com/" },
        {
          id: "l2",
          kind: "link",
          title: "MDN",
          url: "https://developer.mozilla.org/",
        },
        {
          id: "f1",
          kind: "folder",
          title: "Docs",
          links: [
            { id: "fl1", title: "Spec", url: "https://example.com/spec" },
          ],
        },
      ],
    },
  ],
}

function seed() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
}

/** Typing must target the palette field's shadow input, not its rich-input host. */
function paletteSearchField(palette: HTMLElement) {
  const host = within(palette).getByLabelText(
    "Search tiles, the web, or run a command",
  )
  return host.shadowRoot?.querySelector("input") ?? host
}

beforeEach(() => {
  localStorage.clear()
  history.replaceState(null, "", "/")
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ hits: [], repos: [], releases: [] }),
    })),
  )
})

describe("deeplinks", () => {
  test("loads a settings section from the hash", async () => {
    seed()
    history.replaceState(null, "", "#/settings/ai")
    render(App)

    const settings = await screen.findByRole("dialog", { name: "Settings" })
    expect(
      within(settings).getByRole("heading", { name: "AI" }),
    ).toBeInTheDocument()
    expect(location.hash).toBe("#/settings/ai")
  })

  test("loads a help topic from the hash", async () => {
    seed()
    history.replaceState(null, "", "#/help/keyboard")
    render(App)

    const help = await screen.findByRole("dialog", { name: "Help" })
    expect(
      within(help).getByRole("heading", { name: "Keyboard" }),
    ).toBeInTheDocument()
  })

  test("loads the palette with its query from the hash", async () => {
    seed()
    history.replaceState(null, "", "#/palette?q=git")
    render(App)

    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    expect(
      within(palette).getByLabelText(
        "Search tiles, the web, or run a command",
      ),
    ).toHaveValue("git")
  })

  test("loads bulk add seeded from the hash, without submitting", async () => {
    seed()
    history.replaceState(
      null,
      "",
      `#/add/bulk?group=g1&seed=${encodeURIComponent("https://example.com/")}`,
    )
    render(App)

    const dialog = await screen.findByRole("dialog", { name: "Add links" })
    expect(within(dialog).getByLabelText("URLs")).toHaveValue(
      "https://example.com/",
    )
    // Nothing was written to the board.
    expect(
      screen.queryByRole("link", { name: "Open example.com" }),
    ).not.toBeInTheDocument()
  })

  test("loads edit dialogs by tile and folder-link id", async () => {
    seed()
    history.replaceState(null, "", "#/edit/tile/l2")
    const first = render(App)
    const edit = await screen.findByRole("dialog", { name: "Edit link" })
    expect(within(edit).getByLabelText("Title")).toHaveValue("MDN")
    first.unmount()

    history.replaceState(null, "", "#/edit/tile/fl1")
    render(App)
    const editFolderLink = await screen.findByRole("dialog", {
      name: "Edit link",
    })
    expect(within(editFolderLink).getByLabelText("Title")).toHaveValue("Spec")
  })

  test("unknown edit id falls back to the board and clears the hash", async () => {
    seed()
    history.replaceState(null, "", "#/edit/tile/nope")
    render(App)

    await waitFor(() => expect(location.hash).toBe("#/"))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  test("hashchange opens and closes dialogs", async () => {
    const user = userEvent.setup()
    seed()
    render(App)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

    history.pushState(null, "", "#/add/group")
    window.dispatchEvent(new Event("hashchange"))
    expect(
      await screen.findByRole("dialog", { name: "New group" }),
    ).toBeInTheDocument()

    history.pushState(null, "", "#/")
    window.dispatchEvent(new Event("hashchange"))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New group" })).not.toBeInTheDocument(),
    )
    await user.keyboard("{Escape}")
  })

  test("opening Settings writes the hash; nav replaces it; closing clears it", async () => {
    const user = userEvent.setup()
    seed()
    render(App)

    fireEvent.keyDown(document.body, { key: ",", ctrlKey: true })
    const settings = await screen.findByRole("dialog", { name: "Settings" })
    await waitFor(() => expect(location.hash).toBe("#/settings/general"))

    await user.click(within(settings).getByRole("button", { name: "Appearance" }))
    await waitFor(() => expect(location.hash).toBe("#/settings/appearance"))

    await user.click(within(settings).getByRole("button", { name: "Done" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument(),
    )
    await waitFor(() => expect(location.hash).toBe("#/"))
  })

  test("Add link writes its group into the hash", async () => {
    const user = userEvent.setup()
    seed()
    render(App)

    await user.click(screen.getByRole("button", { name: "Add link to Pinned" }))
    expect(await screen.findByRole("dialog", { name: "New link" })).toBeTruthy()
    await waitFor(() =>
      expect(location.hash).toBe("#/add/link?group=g1"),
    )
  })

  test("changing the palette query in the hash while open resyncs field, list and highlight", async () => {
    const user = userEvent.setup()
    seed()
    render(App)

    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true })
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await user.type(paletteSearchField(palette), "git")
    expect(
      within(palette).getByRole("option", { name: /GitHub/ }),
    ).toBeInTheDocument()

    // Edit the hash without closing the palette (address bar, Back/Forward,
    // or a pasted link): field, filtered tiles and highlight must follow.
    history.pushState(null, "", "#/palette?q=mdn")
    window.dispatchEvent(new Event("hashchange"))

    await waitFor(() =>
      expect(
        (paletteSearchField(palette) as HTMLInputElement).value,
      ).toBe("mdn"),
    )
    expect(location.hash).toBe("#/palette?q=mdn")
    expect(
      within(palette).getByRole("option", { name: /MDN/ }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        within(palette).queryByRole("option", { name: /GitHub/ }),
      ).not.toBeInTheDocument(),
    )
    await waitFor(() =>
      expect(
        palette.querySelector('[aria-selected="true"]')?.textContent,
      ).toMatch(/mdn/i),
    )

    // Keyword queries resync the same way.
    history.pushState(
      null,
      "",
      `#/palette?q=${encodeURIComponent("host:mozilla.org")}`,
    )
    window.dispatchEvent(new Event("hashchange"))

    await waitFor(() =>
      expect(
        (paletteSearchField(palette) as HTMLInputElement).value,
      ).toBe("host:mozilla.org"),
    )
    expect(
      within(palette).getByRole("option", { name: /MDN/ }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        within(palette).queryByRole("option", { name: /Spec/ }),
      ).not.toBeInTheDocument(),
    )
  })

  test("typing in the palette replaces the query in the hash", async () => {
    const user = userEvent.setup()
    seed()
    render(App)

    fireEvent.keyDown(document.body, { key: "g" })
    const palette = await screen.findByRole("dialog", {
      name: "Search and commands",
    })
    await waitFor(() => expect(location.hash).toBe("#/palette?q=g"))

    await user.type(paletteSearchField(palette), "i")
    await waitFor(() => expect(location.hash).toBe("#/palette?q=gi"))
  })
})
