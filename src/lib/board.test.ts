import { describe, expect, test, vi } from "vitest"
import {
  MAX_GROUPS,
  MAX_LINKS,
  MAX_TILES,
  countBoard,
  countGroupTiles,
  countTiles,
  createInitialBoard,
  parseBoard,
  validateBoard,
} from "./board"
import {
  MAX_UNDO_ENTRIES,
  createBoardStore,
  STORAGE_KEY,
  type StorageLike,
} from "./board.svelte"
import type { Board } from "./types"

function ids() {
  let value = 0
  return () => `id-${++value}`
}

function memory(initial?: Board | string): StorageLike & { value: string | null } {
  let value =
    typeof initial === "string"
      ? initial
      : initial
        ? JSON.stringify(initial)
        : null
  return {
    get value() {
      return value
    },
    set value(next) {
      value = next
    },
    getItem() {
      return value
    },
    setItem(_key, next) {
      value = next
    },
  }
}

function seedBoard(): Board {
  return {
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
      { id: "g2", title: "Work", tiles: [] },
    ],
  }
}

describe("board validation", () => {
  test("accepts a valid board and normalizes URLs", () => {
    const result = validateBoard({
      version: 1,
      groups: [
        {
          id: "g1",
          title: " Pinned ",
          tiles: [
            { id: "l1", kind: "link", url: "github.com" },
            { id: "f1", kind: "folder", title: "Dev", links: [] },
          ],
        },
      ],
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.board.groups[0].title).toBe("Pinned")
    expect(result.board.groups[0].tiles[0]).toMatchObject({
      title: "github.com",
      url: "https://github.com/",
    })
  })

  test("rejects unsafe URLs, duplicate ids and bad shapes", () => {
    expect(
      validateBoard({
        version: 1,
        groups: [
          {
            id: "g1",
            title: "Pinned",
            tiles: [{ id: "l1", kind: "link", url: "javascript:alert(1)" }],
          },
        ],
      }).ok,
    ).toBe(false)

    expect(
      validateBoard({
        version: 1,
        groups: [
          {
            id: "same",
            title: "One",
            tiles: [{ id: "same", kind: "link", url: "example.com" }],
          },
        ],
      }).ok,
    ).toBe(false)

    expect(validateBoard({ version: 1, groups: "nope" }).ok).toBe(false)
  })

  test("rejects whitespace-host URLs on the load path, same rule as save (#27)", () => {
    // `validateBoard` and the form/store save path share `normalizeUrl`,
    // so a host the save path refuses (literal or percent-encoded
    // whitespace) cannot be persisted and then re-validate on reload.
    for (const url of ["exa mple.com", "https://exa\u3000mple.com/path", "https://exa%20mple.com/"]) {
      expect(
        validateBoard({
          version: 1,
          groups: [
            {
              id: "g1",
              title: "Pinned",
              tiles: [{ id: "l1", kind: "link", url }],
            },
          ],
        }).ok,
        url,
      ).toBe(false)
    }
    // Encoded whitespace in the path is fine on both paths.
    expect(
      validateBoard({
        version: 1,
        groups: [
          {
            id: "g1",
            title: "Pinned",
            tiles: [{ id: "l1", kind: "link", url: "example.com/a%20b" }],
          },
        ],
      }).ok,
    ).toBe(true)
  })

  test("store refuses to add a whitespace-host link and writes nothing (#27)", () => {
    const storage = memory(seedBoard())
    const store = createBoardStore({ storage, createId: ids() })
    const before = storage.value
    expect(store.addLink("g1", { title: "Dead", url: "exa mple.com" })).toBeNull()
    expect(
      store.addFolderLink("g1", "f1", { title: "Dead", url: "https://exa\u00a0mple.com" }),
    ).toBeNull()
    expect(store.addLinks("g1", [{ title: "Dead", url: "exa\u3000mple.com" }])).toBe(0)
    expect(storage.value).toBe(before)
  })

  test("parses stored JSON and reports broken JSON", () => {
    expect(parseBoard(JSON.stringify(seedBoard())).ok).toBe(true)
    expect(parseBoard("{nope").ok).toBe(false)
  })

  test("counts tiles incl. folder-nested links for reset confirms", () => {
    // seedBoard: 1 link tile + 1 folder holding 1 link = 3 user-facing tiles.
    expect(countTiles(seedBoard())).toBe(3)
    expect(countTiles(createInitialBoard())).toBe(0)
    expect(countTiles({ version: 1, groups: [] })).toBe(0)
  })

  test("countBoard counts nested links as links and keeps top-level tiles", () => {
    expect(countBoard(seedBoard())).toEqual({
      groups: 2,
      tiles: 2,
      links: 2,
      folders: 1,
    })
    expect(countBoard(createInitialBoard())).toEqual({
      groups: 0,
      tiles: 0,
      links: 0,
      folders: 0,
    })
  })

  test("countGroupTiles includes nested links; empty folders/groups unchanged", () => {
    const board = seedBoard()
    expect(countGroupTiles(board.groups[0])).toBe(3)
    expect(countGroupTiles(board.groups[1])).toBe(0)

    const emptyFolder: Board = {
      version: 1,
      groups: [
        {
          id: "g1",
          title: "Pinned",
          tiles: [{ id: "f1", kind: "folder", title: "Empty", links: [] }],
        },
      ],
    }
    expect(countBoard(emptyFolder)).toEqual({
      groups: 1,
      tiles: 1,
      links: 0,
      folders: 1,
    })
    expect(countTiles(emptyFolder)).toBe(1)
    expect(countGroupTiles(emptyFolder.groups[0])).toBe(1)
  })
})

describe("board store", () => {
  test("starts with zero groups on absent storage and persists the first save (#49)", () => {
    const storage = memory()
    const store = createBoardStore({ storage, createId: ids() })
    // Landing-first: no seeded Pinned group, and nothing is written until
    // the first edit.
    expect(store.board.groups).toEqual([])
    expect(storage.value).toBeNull()

    const groupId = store.ensureGroup()
    expect(groupId).toBeTruthy()
    if (!groupId) return
    expect(store.board.groups).toEqual([{ id: groupId, title: "Pinned", tiles: [] }])

    const linkId = store.addLink(groupId, { title: "GitHub", url: "github.com" })
    expect(linkId).toBeTruthy()
    expect(store.board.groups[0].tiles).toHaveLength(1)

    const saved = JSON.parse(storage.value ?? "{}")
    expect(saved.groups[0].tiles[0]).toMatchObject({
      title: "GitHub",
      url: "https://github.com/",
    })

    // Reloading from the same storage keeps the created Pinned group.
    const reloaded = createBoardStore({ storage, createId: ids() })
    expect(reloaded.board.groups[0].title).toBe("Pinned")
    expect(reloaded.board.groups[0].tiles[0]).toMatchObject({
      title: "GitHub",
      url: "https://github.com/",
    })
  })

  test("loads a stored zero-groups board unchanged", () => {
    const storage = memory({ version: 1, groups: [] })
    const store = createBoardStore({ storage, createId: ids() })
    expect(store.loadError).toBeNull()
    expect(store.board).toEqual({ version: 1, groups: [] })
    expect(storage.value).toBe(JSON.stringify({ version: 1, groups: [] }))
  })

  test("adds folders and links, and reorders folder links", () => {
    const store = createBoardStore({
      storage: memory({ version: 1, groups: [{ id: "g1", title: "Pinned", tiles: [] }] }),
      createId: ids(),
    })
    const groupId = store.board.groups[0].id
    const folderId = store.addFolder(groupId, "Dev")
    expect(folderId).toBeTruthy()
    if (!folderId) return

    store.addFolderLink(groupId, folderId, { title: "MDN", url: "mdn.dev" })
    store.addFolderLink(groupId, folderId, { title: "Vite", url: "vite.dev" })

    const folder = store.board.groups[0].tiles[0]
    expect(folder.kind).toBe("folder")
    if (folder.kind !== "folder") return
    expect(folder.links).toHaveLength(2)

    store.reorderFolderLinks(folderId, [folder.links[1].id, folder.links[0].id])
    expect(store.board.groups[0].tiles[0]).toMatchObject({
      links: [
        { title: "Vite" },
        { title: "MDN" },
      ],
    })
  })

  test("moves tiles between groups and updates a link", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    expect(store.moveTile("g1", "l1", "g2")).toBe(true)
    expect(store.board.groups[0].tiles.map((tile) => tile.id)).toEqual(["f1"])
    expect(store.board.groups[1].tiles.map((tile) => tile.id)).toEqual(["l1"])

    expect(
      store.updateTile("g2", "l1", { title: "GitHub", url: "github.com/explore" }),
    ).toBe(true)
    expect(store.board.groups[1].tiles[0]).toMatchObject({
      title: "GitHub",
      url: "https://github.com/explore",
    })
  })

  test("reorders groups and tiles, keeping unknown ids at the end", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    store.reorderGroups(["g2"])
    expect(store.board.groups.map((group) => group.id)).toEqual(["g2", "g1"])

    store.reorderTiles("g1", ["f1"])
    expect(
      store.board.groups.find((group) => group.id === "g1")?.tiles.map((tile) => tile.id),
    ).toEqual(["f1", "l1"])
  })

  test("refuses to overwrite unreadable saved data", () => {
    const storage = memory("{broken")
    const store = createBoardStore({ storage, createId: ids() })
    expect(store.loadError).not.toBeNull()
    expect(store.addGroup("Work")).toBeNull()
    expect(storage.value).toBe("{broken")

    store.startFresh()
    expect(store.loadError).toBeNull()
    // Landing-first (#49): Start fresh clears to a zero-groups board.
    expect(store.board.groups).toEqual([])
    expect(JSON.parse(storage.value ?? "{}").groups).toEqual([])
    expect(storage.value).not.toBe("{broken")
  })

  test("keeps changes in memory when saving fails", () => {
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota")
      },
    }
    const store = createBoardStore({ storage, createId: ids() })
    const groupId = store.ensureGroup()
    expect(groupId).toBeTruthy()
    if (!groupId) return
    store.addLink(groupId, { title: "GitHub", url: "github.com" })
    expect(store.board.groups[0].tiles).toHaveLength(1)
    expect(store.saveError).toBeTruthy()
  })

  test("undoes a deleted tile until the next change", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })

    expect(store.removeTile("g1", "l1")).toBe(true)
    expect(store.undoEntry?.label).toBe("Deleted “GitHub”")
    expect(store.board.groups[0].tiles.map((tile) => tile.id)).toEqual(["f1"])

    expect(store.undo()).toBe(true)
    expect(store.undoEntry).toBeNull()
    expect(store.board.groups[0].tiles.map((tile) => tile.id)).toEqual([
      "l1",
      "f1",
    ])

    store.removeTile("g1", "l1")
    store.addGroup("Later")
    expect(store.undoEntry).toBeNull()
    expect(store.undo()).toBe(false)
    expect(store.board.groups.map((group) => group.title)).toContain("Later")
  })

  test("undoes a deleted group and a reset", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    const groupCount = store.board.groups.length

    expect(store.removeGroup("g1")).toBe(true)
    expect(store.undoEntry?.label).toBe("Deleted “Pinned”")
    store.undo()
    expect(store.board.groups).toHaveLength(groupCount)

    store.startFresh()
    expect(store.undoEntry?.label).toBe("Reset the board")
    // Landing-first (#49): a reset board has zero groups, not a seeded Pinned.
    expect(store.board.groups).toHaveLength(0)
    expect(store.undo()).toBe(true)
    expect(store.board.groups).toHaveLength(groupCount)
  })

  test("replaces the board from an imported backup, with undo", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    const imported: Board = {
      version: 1,
      groups: [
        {
          id: "imported",
          title: "Imported",
          tiles: [
            {
              id: "i1",
              kind: "link",
              title: "Example",
              url: "https://example.com/",
            },
          ],
        },
      ],
    }

    expect(store.replaceBoard(imported)).toBe(true)
    expect(store.board.groups.map((group) => group.title)).toEqual(["Imported"])
    expect(store.undoEntry?.label).toBe("Imported a backup")

    expect(store.undo()).toBe(true)
    expect(store.board.groups.map((group) => group.title)).not.toEqual([
      "Imported",
    ])
  })

  test("appends a parsed board with fresh ids, in one undoable step", () => {
    const storage = memory(seedBoard())
    const store = createBoardStore({ storage, createId: ids() })
    const incoming = seedBoard()

    expect(store.appendBoard(incoming)).toBe(true)
    expect(store.board.groups.map((group) => group.title)).toEqual([
      "Pinned",
      "Work",
      "Pinned",
      "Work",
    ])
    // Incoming ids collided with the seeded ids; appendBoard reminted them.
    const allIds = store.board.groups.flatMap((group) => [
      group.id,
      ...group.tiles.flatMap((tile) => [
        tile.id,
        ...(tile.kind === "folder" ? tile.links.map((link) => link.id) : []),
      ]),
    ])
    expect(new Set(allIds).size).toBe(allIds.length)
    expect(store.board.groups[0].id).toBe("g1")
    expect(store.board.groups[2].id).not.toBe("g1")
    expect(store.undoEntry).toEqual({ label: "Added 2 groups" })
    expect(JSON.parse(storage.value ?? "{}").groups).toHaveLength(4)

    expect(store.undo()).toBe(true)
    expect(store.board.groups.map((group) => group.title)).toEqual([
      "Pinned",
      "Work",
    ])
  })

  test("appends nothing for an empty board", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    expect(store.appendBoard({ version: 1, groups: [] })).toBe(false)
    expect(store.board.groups).toHaveLength(2)
    expect(store.undoEntry).toBeNull()
  })

  test("dismisses a pending undo", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    store.removeTile("g1", "l1")
    store.dismissUndo()
    expect(store.undoEntry).toBeNull()
    expect(store.undo()).toBe(false)
    expect(store.board.groups[0].tiles.map((tile) => tile.id)).toEqual(["f1"])
  })

  test("rejects whitespace-only and over-long group and folder names", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    const tooLong = "x".repeat(121)

    expect(store.addGroup("   ")).toBeNull()
    expect(store.addGroup(tooLong)).toBeNull()
    expect(store.renameGroup("g1", "  ")).toBe(false)
    expect(store.renameGroup("g1", tooLong)).toBe(false)
    expect(store.addFolder("g1", " ")).toBeNull()
    expect(store.addFolder("g1", tooLong)).toBeNull()
    expect(store.updateTile("g1", "f1", { title: " " })).toBe(false)
    expect(store.updateTile("g1", "f1", { title: tooLong })).toBe(false)

    expect(store.board.groups.map((group) => group.title)).toEqual(["Pinned", "Work"])
    expect(store.board.groups[0].tiles.map((tile) => tile.title)).toEqual([
      "GitHub",
      "Dev",
    ])
    // Exactly 120 characters is still accepted.
    expect(store.addGroup("x".repeat(120))).not.toBeNull()
  })

  test("rejects over-long link titles but keeps the hostname fallback", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    const tooLong = "x".repeat(121)

    expect(store.addLink("g1", { title: tooLong, url: "example.com" })).toBeNull()
    expect(
      store.addLinks("g1", [
        { title: "ok", url: "example.com" },
        { title: tooLong, url: "vite.dev" },
      ]),
    ).toBe(0)
    expect(store.updateTile("g1", "l1", { title: tooLong, url: "github.com" })).toBe(
      false,
    )
    expect(store.addFolderLink("g1", "f1", { title: tooLong, url: "vite.dev" })).toBeNull()
    expect(store.board.groups[0].tiles).toHaveLength(2)

    const linkId = store.addLink("g1", { title: "   ", url: "example.com/docs" })
    expect(linkId).not.toBeNull()
    expect(store.board.groups[0].tiles.at(-1)).toMatchObject({
      title: "example.com",
      url: "https://example.com/docs",
    })
    expect(store.updateTile("g1", "l1", { title: " ", url: "github.com" })).toBe(true)
    expect(store.board.groups[0].tiles[0]).toMatchObject({ title: "github.com" })
  })

  test("allows exact-duplicate tiles by design", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })

    const first = store.addLink("g1", { title: "GitHub", url: "github.com" })
    const second = store.addLink("g2", { title: "GitHub", url: "github.com" })

    expect(first).not.toBeNull()
    expect(second).not.toBeNull()
    expect(first).not.toBe(second)
  })

  test("undoes two quick deletes in LIFO order, each once", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })

    expect(store.removeTile("g1", "l1")).toBe(true)
    expect(store.removeTile("g1", "f1")).toBe(true)
    expect(store.undoEntry?.label).toBe("Deleted “Dev”")
    expect(store.board.groups[0].tiles).toEqual([])

    expect(store.undo()).toBe(true)
    expect(store.board.groups[0].tiles.map((tile) => tile.id)).toEqual(["f1"])
    expect(store.undoEntry?.label).toBe("Deleted “GitHub”")

    expect(store.undo()).toBe(true)
    expect(store.board.groups[0].tiles.map((tile) => tile.id)).toEqual(["l1", "f1"])
    expect(store.undoEntry).toBeNull()
    expect(store.undo()).toBe(false)
  })

  test("bounds the undo stack and clears it on the next change or dismiss", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    const groupIds: string[] = []
    for (let index = 0; index < MAX_UNDO_ENTRIES + 1; index++) {
      const id = store.addGroup(`Group ${index}`)
      expect(id).not.toBeNull()
      groupIds.push(id as string)
    }
    for (const id of groupIds) expect(store.removeGroup(id)).toBe(true)

    let undos = 0
    while (store.undo()) undos++
    expect(undos).toBe(MAX_UNDO_ENTRIES)

    expect(store.removeTile("g1", "l1")).toBe(true)
    expect(store.removeTile("g1", "f1")).toBe(true)
    store.dismissUndo()
    expect(store.undoEntry).toBeNull()
    expect(store.undo()).toBe(false)

    expect(store.removeTile("g1", "l1")).toBe(false)
    const linkId = store.addLink("g1", { title: "Again", url: "example.com" })
    expect(linkId).not.toBeNull()
    expect(store.removeTile("g1", linkId as string)).toBe(true)
    store.addGroup("Later")
    expect(store.undoEntry).toBeNull()
    expect(store.undo()).toBe(false)
  })

  test("exports the stored board", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })
    expect(JSON.parse(store.exportRaw())).toMatchObject({ version: 1 })
  })

  test("uses the new storage key", () => {
    expect(STORAGE_KEY).toBe("tiles:v1")
  })

  test("adds a batch of links in one commit with one undo entry", () => {
    const storage = memory(seedBoard())
    const store = createBoardStore({ storage, createId: ids() })
    const writes = vi.spyOn(storage, "setItem")

    const added = store.addLinks("g1", [
      { title: "Svelte", url: "svelte.dev" },
      { title: "", url: "https://vite.dev/guide" },
    ])

    expect(added).toBe(2)
    expect(writes).toHaveBeenCalledTimes(1)
    expect(store.board.groups[0].tiles.map((tile) => tile.id)).toEqual([
      "l1",
      "f1",
      "id-1",
      "id-2",
    ])
    expect(store.board.groups[0].tiles[3]).toMatchObject({
      title: "vite.dev",
      url: "https://vite.dev/guide",
    })
    expect(store.undoEntry).toEqual({ label: "Added 2 links" })
    expect(JSON.parse(storage.value ?? "{}").groups[0].tiles).toHaveLength(4)

    expect(store.undo()).toBe(true)
    expect(store.board.groups[0].tiles.map((tile) => tile.id)).toEqual([
      "l1",
      "f1",
    ])
  })

  test("adds nothing when the batch is invalid or the group is unknown", () => {
    const store = createBoardStore({ storage: memory(seedBoard()), createId: ids() })

    expect(store.addLinks("g1", [])).toBe(0)
    expect(store.addLinks("nope", [{ title: "x", url: "example.com" }])).toBe(0)
    expect(
      store.addLinks("g1", [
        { title: "ok", url: "example.com" },
        { title: "bad", url: "javascript:alert(1)" },
      ]),
    ).toBe(0)
    expect(store.board.groups[0].tiles).toHaveLength(2)
    expect(store.undoEntry).toBeNull()
  })

  test("moves a group up or down and rejects out-of-bounds moves", () => {
    const storage = memory(seedBoard())
    const store = createBoardStore({ storage, createId: ids() })

    expect(store.moveGroup("g1", "up")).toBe(false)
    expect(store.moveGroup("g2", "down")).toBe(false)
    expect(store.moveGroup("missing", "down")).toBe(false)

    expect(store.moveGroup("g1", "down")).toBe(true)
    expect(store.board.groups.map((group) => group.id)).toEqual(["g2", "g1"])
    expect(JSON.parse(storage.value ?? "{}").groups.map((g: { id: string }) => g.id)).toEqual([
      "g2",
      "g1",
    ])

    expect(store.moveGroup("g1", "up")).toBe(true)
    expect(store.board.groups.map((group) => group.id)).toEqual(["g1", "g2"])
  })
})

describe("board store save limits", () => {
  const longUrl = `https://example.com/${"a".repeat(5000)}`

  function boardWithTiles(count: number): Board {
    return {
      version: 1,
      groups: [
        {
          id: "g1",
          title: "Pinned",
          tiles: Array.from({ length: count }, (_, index) => ({
            id: `t${index}`,
            kind: "link" as const,
            title: `Tile ${index}`,
            url: `https://example.com/${index}`,
          })),
        },
      ],
    }
  }

  function boardWithFolderLinks(count: number): Board {
    return {
      version: 1,
      groups: [
        {
          id: "g1",
          title: "Pinned",
          tiles: [
            {
              id: "f1",
              kind: "folder",
              title: "Dev",
              links: Array.from({ length: count }, (_, index) => ({
                id: `fl${index}`,
                title: `Link ${index}`,
                url: `https://example.com/${index}`,
              })),
            },
          ],
        },
      ],
    }
  }

  function expectRoundTrips(store: ReturnType<typeof createBoardStore>) {
    expect(parseBoard(JSON.stringify(store.board)).ok).toBe(true)
  }

  test("rejects an over-length URL on add and leaves board and storage unchanged", () => {
    const storage = memory(seedBoard())
    const before = storage.value
    const store = createBoardStore({ storage, createId: ids() })

    expect(store.addLink("g1", { title: "Long", url: longUrl })).toBeNull()
    expect(store.addLinks("g1", [{ title: "Long", url: longUrl }])).toBe(0)
    expect(store.addFolderLink("g1", "f1", { title: "Long", url: longUrl })).toBeNull()

    expect(store.board.groups[0].tiles).toHaveLength(2)
    expect(storage.value).toBe(before)
    expect(store.undoEntry).toBeNull()
    expectRoundTrips(store)
  })

  test("rejects an over-length URL on update", () => {
    const storage = memory(seedBoard())
    const before = storage.value
    const store = createBoardStore({ storage, createId: ids() })

    expect(store.updateTile("g1", "l1", { title: "GitHub", url: longUrl })).toBe(false)
    expect(
      store.updateFolderLink("f1", "fl1", { title: "MDN", url: longUrl }),
    ).toBe(false)

    expect(store.board.groups[0].tiles[0]).toMatchObject({
      title: "GitHub",
      url: "https://github.com/",
    })
    expect(storage.value).toBe(before)
    expectRoundTrips(store)
  })

  test("rejects adding a tile past the tile cap, including whole batches", () => {
    const storage = memory(boardWithTiles(MAX_TILES))
    const before = storage.value
    const store = createBoardStore({ storage, createId: ids() })

    expect(store.addLink("g1", { title: "One more", url: "example.com" })).toBeNull()
    expect(store.addFolder("g1", "One more")).toBeNull()
    expect(countTiles(store.board)).toBe(MAX_TILES)
    expect(storage.value).toBe(before)
    expectRoundTrips(store)

    const batchStorage = memory(boardWithTiles(MAX_TILES - 1))
    const batchBefore = batchStorage.value
    const batchStore = createBoardStore({ storage: batchStorage, createId: ids() })
    expect(
      batchStore.addLinks("g1", [
        { title: "One", url: "example.com/one" },
        { title: "Two", url: "example.com/two" },
      ]),
    ).toBe(0)
    expect(countTiles(batchStore.board)).toBe(MAX_TILES - 1)
    expect(batchStore.undoEntry).toBeNull()
    expect(batchStorage.value).toBe(batchBefore)
    expectRoundTrips(batchStore)
  })

  test("rejects a group past the group cap", () => {
    const board: Board = {
      version: 1,
      groups: Array.from({ length: MAX_GROUPS }, (_, index) => ({
        id: `g${index}`,
        title: `Group ${index}`,
        tiles: [],
      })),
    }
    const storage = memory(board)
    const before = storage.value
    const store = createBoardStore({ storage, createId: ids() })

    expect(store.addGroup("One more")).toBeNull()
    expect(store.board.groups).toHaveLength(MAX_GROUPS)
    expect(storage.value).toBe(before)
    expectRoundTrips(store)
  })

  test("rejects a folder link past the folder-link cap", () => {
    const storage = memory(boardWithFolderLinks(MAX_LINKS))
    const before = storage.value
    const store = createBoardStore({ storage, createId: ids() })

    expect(
      store.addFolderLink("g1", "f1", { title: "One more", url: "example.com" }),
    ).toBeNull()

    const folder = store.board.groups[0].tiles[0]
    expect(folder.kind).toBe("folder")
    if (folder.kind !== "folder") return
    expect(folder.links).toHaveLength(MAX_LINKS)
    expect(storage.value).toBe(before)
    expectRoundTrips(store)
  })

  test("rejects replacing the board with an invalid one, with no undo entry", () => {
    const storage = memory(seedBoard())
    const before = storage.value
    const store = createBoardStore({ storage, createId: ids() })
    const invalid: Board = {
      version: 1,
      groups: [
        {
          id: "g1",
          title: "Pinned",
          tiles: [{ id: "l1", kind: "link", title: "Long", url: longUrl }],
        },
      ],
    }

    expect(store.replaceBoard(invalid)).toBe(false)
    expect(store.board.groups.map((group) => group.title)).toEqual(["Pinned", "Work"])
    expect(store.undoEntry).toBeNull()
    expect(storage.value).toBe(before)
    expectRoundTrips(store)
  })
})
