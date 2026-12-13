import { describe, expect, test } from "vitest"
import { folderLinkAccessibleLabel, tileAccessibleLabel } from "./tileLabel"
import type { FolderLink, Tile } from "./types"

const github: Tile = {
  id: "l1",
  kind: "link",
  title: "GitHub",
  url: "https://github.com/",
}
const githubAgain: Tile = { ...github, id: "l2" }
const mdn: Tile = {
  id: "l3",
  kind: "link",
  title: "MDN",
  url: "https://developer.mozilla.org/",
}
const dev: Tile = { id: "f1", kind: "folder", title: "Dev", links: [] }
const devAgain: Tile = { ...dev, id: "f2" }

describe("tile accessible labels", () => {
  test("includes host and group context for links", () => {
    expect(tileAccessibleLabel(github, "Pinned", [github, mdn])).toBe(
      "GitHub, github.com in Pinned",
    )
  })

  test("names folders with their group", () => {
    expect(tileAccessibleLabel(dev, "Pinned", [github, dev])).toBe(
      "Dev folder in Pinned",
    )
  })

  test("distinguishes exact duplicates with an ordinal", () => {
    const siblings = [github, githubAgain, dev, devAgain]
    expect(tileAccessibleLabel(github, "Pinned", siblings)).toBe(
      "GitHub, github.com in Pinned, duplicate 1 of 2",
    )
    expect(tileAccessibleLabel(githubAgain, "Pinned", siblings)).toBe(
      "GitHub, github.com in Pinned, duplicate 2 of 2",
    )
    expect(tileAccessibleLabel(devAgain, "Pinned", siblings)).toBe(
      "Dev folder in Pinned, duplicate 2 of 2",
    )
    // Same title on a different host is not a duplicate.
    const sameTitleOtherHost: Tile = {
      id: "l4",
      kind: "link",
      title: "GitHub",
      url: "https://example.com/",
    }
    expect(
      tileAccessibleLabel(sameTitleOtherHost, "Pinned", [github, sameTitleOtherHost]),
    ).toBe("GitHub, example.com in Pinned")
  })

  test("includes host and folder context for folder links, with ordinals", () => {
    const link: FolderLink = {
      id: "fl1",
      title: "MDN",
      url: "https://developer.mozilla.org/",
    }
    const linkAgain: FolderLink = { ...link, id: "fl2" }
    expect(folderLinkAccessibleLabel(link, "Dev", [link])).toBe(
      "MDN, developer.mozilla.org in Dev",
    )
    expect(folderLinkAccessibleLabel(linkAgain, "Dev", [link, linkAgain])).toBe(
      "MDN, developer.mozilla.org in Dev, duplicate 2 of 2",
    )
  })
})
