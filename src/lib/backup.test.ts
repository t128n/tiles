import { afterEach, describe, expect, test, vi } from "vitest"
import { boardFileName, exportBoard } from "./backup"
import { createBoardStore, type StorageLike } from "./board.svelte"
import { serializeBoard } from "./markdown"
import type { Board } from "./types"

function storage(initial: string | null): StorageLike {
  return {
    getItem: () => initial,
    setItem: () => {},
  }
}

const seed: Board = {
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

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function captureDownload() {
  const downloads: { filename: string; blob: Blob }[] = []
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => {
        downloads.push({ filename: "", blob })
        return "blob:test"
      },
      revokeObjectURL: () => {},
    }),
  )
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
    function (this: HTMLAnchorElement) {
      const download = downloads[downloads.length - 1]
      if (download) download.filename = this.download
    },
  )
  return downloads
}

describe("board export", () => {
  test("names Markdown exports by date", () => {
    expect(boardFileName(new Date("2026-12-13T10:00:00Z"))).toBe(
      "tiles-2026-12-13.md",
    )
  })

  test("downloads the board as Markdown", async () => {
    const downloads = captureDownload()
    const store = createBoardStore({ storage: storage(JSON.stringify(seed)) })

    exportBoard(store)

    expect(downloads).toHaveLength(1)
    expect(downloads[0].filename).toMatch(/^tiles-\d{4}-\d{2}-\d{2}\.md$/)
    expect(downloads[0].blob.type).toBe("text/markdown")
    expect(await downloads[0].blob.text()).toBe(serializeBoard(seed))
  })

  test("downloads unreadable saved data raw instead of the fallback board", async () => {
    const downloads = captureDownload()
    const store = createBoardStore({ storage: storage("{broken") })
    expect(store.loadError).not.toBeNull()

    exportBoard(store)

    expect(downloads).toHaveLength(1)
    expect(downloads[0].filename).toBe("tiles-unreadable.json")
    expect(downloads[0].blob.type).toBe("application/json")
    expect(await downloads[0].blob.text()).toBe("{broken")
  })
})
