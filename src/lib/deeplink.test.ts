import { describe, expect, test } from "vitest"
import { resolveTilePayload } from "./board"
import {
  buildDeepLink,
  parseDeepLink,
  type DeepLink,
} from "./deeplink"
import type { Board } from "./types"

describe("parseDeepLink", () => {
  test("empty hashes are the board", () => {
    expect(parseDeepLink("")).toEqual({ type: "board" })
    expect(parseDeepLink("#")).toEqual({ type: "board" })
    expect(parseDeepLink("#/")).toEqual({ type: "board" })
  })

  test("settings and help default their second segment", () => {
    expect(parseDeepLink("#/settings")).toEqual({
      type: "settings",
      section: "general",
    })
    expect(parseDeepLink("#/help")).toEqual({
      type: "help",
      topic: "getting-started",
    })
  })

  test("palette query, add params and edit ids", () => {
    expect(parseDeepLink("#/palette?q=hello%20world")).toEqual({
      type: "palette",
      query: "hello world",
    })
    expect(parseDeepLink("#/add/link?group=g1")).toEqual({
      type: "add-link",
      groupId: "g1",
      folderId: undefined,
    })
    expect(
      parseDeepLink("#/add/bulk?group=g1&seed=https%3A%2F%2Fx.dev%0Ay.dev"),
    ).toEqual({
      type: "add-bulk",
      groupId: "g1",
      seed: "https://x.dev\ny.dev",
    })
    expect(parseDeepLink("#/edit/group/g1")).toEqual({
      type: "edit-group",
      groupId: "g1",
    })
    expect(parseDeepLink("#/edit/tile/l1")).toEqual({
      type: "edit-tile",
      tileId: "l1",
    })
  })

  test("unknown and malformed hashes parse to null", () => {
    for (const hash of [
      "#group-g1",
      "#/nope",
      "#/settings/nope",
      "#/help/nope",
      "#/settings/ai/extra",
      "#/edit/tile",
      "#/edit/other/l1",
      "#/add/nope",
      "#/edit/tile/%E0%A4%A",
    ]) {
      expect(parseDeepLink(hash), hash).toBeNull()
    }
  })
})

describe("buildDeepLink round-trips through parseDeepLink", () => {
  const links: DeepLink[] = [
    { type: "board" },
    { type: "settings", section: "general" },
    { type: "settings", section: "about" },
    { type: "help", topic: "getting-started" },
    { type: "help", topic: "prompts" },
    { type: "palette", query: "" },
    { type: "palette", query: "git hub — “x” + y & z?" },
    { type: "add-link" },
    { type: "add-link", groupId: "g1", folderId: "f1" },
    { type: "add-folder", groupId: "g1" },
    { type: "add-group" },
    { type: "add-bulk" },
    {
      type: "add-bulk",
      groupId: "g1",
      seed: "https://a.dev\nhttps://b.dev?q=1&r=2",
    },
    { type: "edit-group", groupId: "g 1/x" },
    { type: "edit-tile", tileId: "l1" },
  ]

  test.each(links)("%o", (link) => {
    expect(parseDeepLink(buildDeepLink(link))).toEqual(link)
  })
})

describe("resolveTilePayload", () => {
  const board: Board = {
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
            title: "Docs",
            links: [
              { id: "fl1", title: "MDN", url: "https://developer.mozilla.org/" },
            ],
          },
        ],
      },
    ],
  }

  test("link tile, folder tile, folder link and missing id", () => {
    expect(resolveTilePayload(board, "l1")).toEqual({
      kind: "link",
      groupId: "g1",
      tileId: "l1",
    })
    expect(resolveTilePayload(board, "f1")).toEqual({
      kind: "folder",
      groupId: "g1",
      tileId: "f1",
    })
    expect(resolveTilePayload(board, "fl1")).toEqual({
      kind: "link",
      groupId: "g1",
      folderId: "f1",
      tileId: "fl1",
    })
    expect(resolveTilePayload(board, "nope")).toBeNull()
  })
})
