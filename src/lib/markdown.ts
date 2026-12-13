import {
  createId,
  MAX_TITLE,
  MAX_URL,
  validateBoard,
  type Result,
} from "./board"
import type { FolderTile, Group } from "./types"
import { looksLikeUrl, normalizeUrl, titleFromUrl } from "./url"

const VERSION = "v0.1"

function singleLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim()
}

function escapeLabel(value: string): string {
  return singleLine(value)
    .replace(/\\/g, "\\\\")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
}

function escapeFolder(value: string): string {
  const escaped = singleLine(value).replace(/\\/g, "\\\\")
  return escaped.startsWith("[") ? `\\${escaped}` : escaped
}

function unescape(value: string): string {
  return value.replace(/\\([\\[\]])/g, "$1")
}

export function serializeBoard(board: { groups: Group[] }): string {
  const lines = ["---", `x-tiles: ${VERSION}`, "---", "", "# tiles"]
  for (const group of board.groups) {
    lines.push("", `## ${singleLine(group.title) || "Untitled"}`)
    for (const tile of group.tiles) {
      if (tile.kind === "folder") {
        lines.push(`- ${escapeFolder(tile.title)}`)
        for (const link of tile.links) {
          lines.push(
            `  - [${escapeLabel(link.title || titleFromUrl(link.url))}](${link.url})`,
          )
        }
      } else {
        lines.push(
          `- [${escapeLabel(tile.title || titleFromUrl(tile.url))}](${tile.url})`,
        )
      }
    }
  }
  return `${lines.join("\n")}\n`
}

export function looksLikeMarkdownBoard(text: string): boolean {
  const trimmed = text.replace(/^\uFEFF/, "").trimStart()
  if (trimmed.startsWith("---") && /^x-tiles[ \t]*:/m.test(text)) return true
  if (/^#[ \t]+tiles[ \t]*$/m.test(text)) return true
  return /^##[ \t]+\S/m.test(text)
}

function parseLink(content: string, lineNo: number): { title: string; url: string } {
  const match = /^\[(.*)\]\((.*)\)$/.exec(content)
  if (!match) {
    throw new Error(`Line ${lineNo}: links look like - [Label](https://example.com).`)
  }
  const [, rawLabel, rawUrl] = match
  for (let i = 0; i < rawLabel.length; i += 1) {
    if (rawLabel[i] === "\\") i += 1
    else if (rawLabel[i] === "[" || rawLabel[i] === "]") {
      throw new Error(`Line ${lineNo}: escape brackets in a label with a backslash.`)
    }
  }
  const url = rawUrl.trim()
  if (!url || /\s/.test(url)) {
    throw new Error(`Line ${lineNo}: links look like - [Label](https://example.com).`)
  }
  if (url.length > MAX_URL) {
    throw new Error(`Line ${lineNo}: URL is too long.`)
  }
  const normalized = normalizeUrl(url)
  if (!normalized) {
    throw new Error(`Line ${lineNo}: URL must be an http or https URL.`)
  }
  const title = unescape(rawLabel).trim()
  if (title.length > MAX_TITLE) {
    throw new Error(`Line ${lineNo}: label is too long.`)
  }
  return { title, url: normalized }
}

export function parseMarkdownBoard(
  raw: string,
  create: () => string = createId,
): Result {
  try {
    return parseBoard(raw, create)
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "The file is invalid.",
    }
  }
}

function parseBoard(raw: string, create: () => string): Result {
  if (!raw.replace(/^\uFEFF/, "").trim()) {
    throw new Error("The file is empty.")
  }
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/)
  let start = 0

  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---")
    if (end === -1) throw new Error("Line 1: frontmatter is not closed.")
    let seen = false
    for (let index = 1; index < end; index += 1) {
      const line = lines[index].trim()
      if (!line) continue
      const version = /^x-tiles[ \t]*:[ \t]*(.*)$/.exec(line)
      if (!version) {
        throw new Error(`Line ${index + 1}: unknown frontmatter line.`)
      }
      if (seen) throw new Error(`Line ${index + 1}: duplicate x-tiles version.`)
      seen = true
      if (version[1].trim() !== VERSION) {
        throw new Error(
          `Line ${index + 1}: this file needs x-tiles: ${VERSION}.`,
        )
      }
    }
    if (!seen) throw new Error(`Line 1: frontmatter is missing "x-tiles: ${VERSION}".`)
    start = end + 1
  }

  const groups: Group[] = []
  let group: Group | null = null
  let folder: FolderTile | null = null
  let seenTitle = false

  for (let index = start; index < lines.length; index += 1) {
    const lineNo = index + 1
    const line = lines[index]
    if (!line.trim()) continue

    if (line.startsWith("###")) {
      throw new Error(
        `Line ${lineNo}: use an indented bullet for a folder, not a ### heading.`,
      )
    }

    if (line.startsWith("#") && !line.startsWith("##")) {
      if (/^#[ \t]+tiles[ \t]*$/.test(line) && !seenTitle && groups.length === 0) {
        seenTitle = true
        continue
      }
      throw new Error(`Line ${lineNo}: the only heading allowed is "# tiles", once, before any group.`)
    }

    if (line.startsWith("##")) {
      const heading = /^##[ \t]+(.+?)[ \t]*$/.exec(line)
      const title = heading?.[1].trim() ?? ""
      if (!title) {
        throw new Error(`Line ${lineNo}: groups look like ## Name.`)
      }
      if (title.length > MAX_TITLE) {
        throw new Error(`Line ${lineNo}: group name is too long.`)
      }
      group = { id: create(), title, tiles: [] }
      groups.push(group)
      folder = null
      continue
    }

    const child = /^  -[ \t]+(.*)$/.exec(line)
    const top = /^- [ \t]*(.*)$/.exec(line) ?? /^-$/.exec(line)
    if (!child && !top) {
      throw new Error(
        `Line ${lineNo}: expected "# tiles", a ## group, or a - [Label](url) link.`,
      )
    }
    if (!group) {
      throw new Error(`Line ${lineNo}: links must come under a ## group.`)
    }

    if (child) {
      const content = child[1].trim()
      if (!folder) {
        throw new Error(`Line ${lineNo}: indented links must follow a folder bullet.`)
      }
      if (!content.startsWith("[")) {
        throw new Error(`Line ${lineNo}: folder links look like - [Label](https://example.com).`)
      }
      const link = parseLink(content, lineNo)
      folder.links.push({ id: create(), title: link.title, url: link.url })
      continue
    }

    const content = (top?.[1] ?? "").trim()
    if (!content) throw new Error(`Line ${lineNo}: empty bullet.`)
    if (content.startsWith("[")) {
      const link = parseLink(content, lineNo)
      group.tiles.push({ id: create(), kind: "link", title: link.title, url: link.url })
      folder = null
      continue
    }
    if (looksLikeUrl(content) || /^<\/?https?:\/\//i.test(content)) {
      throw new Error(`Line ${lineNo}: links look like - [Label](https://example.com).`)
    }
    const title = unescape(content).trim()
    if (title.length > MAX_TITLE) {
      throw new Error(`Line ${lineNo}: folder name is too long.`)
    }
    folder = { id: create(), kind: "folder", title, links: [] }
    group.tiles.push(folder)
  }

  return validateBoard({ version: 1, groups })
}
