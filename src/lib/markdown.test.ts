import { describe, expect, test } from "vitest"
import {
  looksLikeMarkdownBoard,
  parseMarkdownBoard,
  serializeBoard,
} from "./markdown"
import type { Board } from "./types"

function ids() {
  let value = 0
  return () => `id-${++value}`
}

function seed(): Board {
  return {
    version: 1,
    groups: [
      {
        id: "g1",
        title: "Pinned",
        tiles: [
          { id: "l1", kind: "link", title: "GitHub", url: "https://github.com/" },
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
          {
            id: "l2",
            kind: "link",
            title: "CI",
            url: "https://ci.example.com/",
          },
        ],
      },
      { id: "g2", title: "Work", tiles: [] },
    ],
  }
}

function shape(board: Board) {
  return board.groups.map((group) => ({
    title: group.title,
    tiles: group.tiles.map((tile) =>
      tile.kind === "folder"
        ? {
            kind: tile.kind,
            title: tile.title,
            links: tile.links.map((link) => ({
              title: link.title,
              url: link.url,
            })),
          }
        : { kind: tile.kind, title: tile.title, url: tile.url },
    ),
  }))
}

const FULL = `---
x-tiles: v0.1
---

# tiles

## Pinned
- [GitHub](https://github.com/)
- Dev
  - [MDN](https://developer.mozilla.org/)
- [CI](https://ci.example.com/)

## Work
`

describe("markdown serialization", () => {
  test("writes frontmatter, groups, links, nested folders and empty groups", () => {
    expect(serializeBoard(seed())).toBe(FULL)
  })

  test("escapes brackets and backslashes in labels", () => {
    const board: Board = {
      version: 1,
      groups: [
        {
          id: "g",
          title: "G",
          tiles: [
            {
              id: "l",
              kind: "link",
              title: "a]b [c] \\",
              url: "https://example.com/",
            },
          ],
        },
      ],
    }
    const text = serializeBoard(board)
    expect(text).toContain("- [a\\]b \\[c\\] \\\\](https://example.com/)")
    const parsed = parseMarkdownBoard(text, ids())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(shape(parsed.board)).toEqual(shape(board))
  })

  test("round-trips a board modulo regenerated ids", () => {
    const parsed = parseMarkdownBoard(serializeBoard(seed()), ids())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(shape(parsed.board)).toEqual(shape(seed()))
    expect(serializeBoard(parsed.board)).toBe(serializeBoard(seed()))
  })

  test("writes only the header for an empty board", () => {
    const empty: Board = { version: 1, groups: [] }
    expect(serializeBoard(empty)).toBe("---\nx-tiles: v0.1\n---\n\n# tiles\n")
  })
})

describe("markdown parsing", () => {
  test("parses a full document with folders and empty groups", () => {
    const parsed = parseMarkdownBoard(FULL, ids())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(shape(parsed.board)).toEqual(shape(seed()))
  })

  test("accepts a document without frontmatter or title", () => {
    const parsed = parseMarkdownBoard(
      "## Dev\n- [Svelte](https://svelte.dev/)\n",
      ids(),
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(shape(parsed.board)).toEqual([
      {
        title: "Dev",
        tiles: [
          { kind: "link", title: "Svelte", url: "https://svelte.dev/" },
        ],
      },
    ])
  })

  test("accepts header-only documents as an empty board", () => {
    for (const raw of ["---\nx-tiles: v0.1\n---\n\n# tiles\n", "# tiles\n"]) {
      const parsed = parseMarkdownBoard(raw, ids())
      expect(parsed.ok).toBe(true)
      if (parsed.ok) expect(parsed.board.groups).toEqual([])
    }
  })

  test("accepts CRLF, duplicate group names, empty folders and URLs with parens", () => {
    const parsed = parseMarkdownBoard(
      FULL.replaceAll("\n", "\r\n") +
        "\n## Pinned\n- Empty folder\n- [Wiki](https://en.wikipedia.org/wiki/Foo_(bar))\n",
      ids(),
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.board.groups.map((group) => group.title)).toEqual([
      "Pinned",
      "Work",
      "Pinned",
    ])
    expect(parsed.board.groups[2].tiles[0]).toMatchObject({
      kind: "folder",
      title: "Empty folder",
      links: [],
    })
    expect(parsed.board.groups[2].tiles[1]).toMatchObject({
      title: "Wiki",
      url: "https://en.wikipedia.org/wiki/Foo_(bar)",
    })
  })

  test("falls back to the hostname for an empty label", () => {
    const parsed = parseMarkdownBoard(
      "## G\n- [](https://example.com/path)\n",
      ids(),
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.board.groups[0].tiles[0]).toMatchObject({ title: "example.com" })
  })

  test("rejects empty files and wrong or missing versions", () => {
    expect(parseMarkdownBoard("", ids()).ok).toBe(false)
    const wrongVersion = parseMarkdownBoard("---\nx-tiles: v0.2\n---\n\n## G\n", ids())
    expect(wrongVersion.ok).toBe(false)
    if (!wrongVersion.ok) expect(wrongVersion.error).toContain("v0.1")
    expect(parseMarkdownBoard("---\ntitle: x\n---\n\n## G\n", ids()).ok).toBe(false)
    expect(parseMarkdownBoard("---\nx-tiles: v0.1\n\n## G\n", ids()).ok).toBe(false)
    expect(
      parseMarkdownBoard("---\nx-tiles: v0.1\nextra: 1\n---\n\n## G\n", ids()).ok,
    ).toBe(false)
  })

  test("rejects anything outside the strict v0.1 shape, with a line number", () => {
    const invalid = [
      "## G\njust prose\n",
      "## G\n### Folder\n",
      "## G\n- https://example.com\n",
      "## G\n- [x](https://example.com \"title\")\n",
      "## G\n- [x](https://example.com) trailing\n",
      "## G\n- [x](javascript:alert(1))\n",
      "- [x](https://example.com/)\n## G\n",
      "## G\n  - [x](https://example.com/)\n",
      "## G\n- Folder\n  - not a link\n",
      "## G\n- [a](https://a.example/)\n  - [b](https://b.example/)\n",
      "## G\n* [x](https://example.com/)\n",
      "## G\n   - [x](https://example.com/)\n",
      "# Other\n## G\n",
      "# tiles\n# tiles\n## G\n",
      "##\n",
      "## G\n- [unclosed](https://example.com/\n",
      "## G\n- [a]b](https://example.com/)\n",
    ]
    for (const raw of invalid) {
      const parsed = parseMarkdownBoard(raw, ids())
      expect(parsed.ok, raw).toBe(false)
      if (!parsed.ok) expect(parsed.error, raw).toMatch(/^Line \d+:/)
    }
  })
})

describe("markdown detection", () => {
  test("recognizes board markdown and leaves URL lists alone", () => {
    expect(looksLikeMarkdownBoard(FULL)).toBe(true)
    expect(looksLikeMarkdownBoard("## Dev\n- [Svelte](https://svelte.dev/)\n")).toBe(
      true,
    )
    expect(looksLikeMarkdownBoard("# tiles\n")).toBe(true)
    expect(looksLikeMarkdownBoard("github.com\nhttps://vite.dev\n")).toBe(false)
    expect(looksLikeMarkdownBoard("some prose")).toBe(false)
  })
})
