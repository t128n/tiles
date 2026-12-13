# Your data

tiles keeps everything in this browser. There is no account and no server, so a board is not synced between browsers, profiles or devices.

## Where it lives

- The board is JSON in `localStorage` under `tiles:v1`.
- Settings are in `localStorage` under `tiles:settings:v1`.
- Clearing site data for the page, or using a private window and then closing it, removes both.

Nothing is written anywhere else, and no request carries your board.

## Back up and restore

**Settings → Data** exports the whole board as a Markdown file, `tiles-YYYY-MM-DD.md`, and imports one back. The command palette has **Export board** and **Import board** for the same actions.

An import is checked before anything changes: the file must parse as a tiles Markdown board (version `v0.1`) with valid http or https URLs, and the counts are shown for review. Only **Replace board** applies it, and that step can be undone for ten seconds from the toast at the bottom of the page. JSON exports from older versions are no longer imported.

An export is a plain Markdown file, so you can keep it in version control, sync it yourself, or edit it by hand:

```md
---
x-tiles: v0.1
---

# tiles

## Group
- [Label](https://example.com)
- Folder
  - [Link](https://example.org)
```

The frontmatter and `# tiles` heading are optional when importing; groups, links and folders are not. If frontmatter is present it must say `x-tiles: v0.1` — files written for another version are rejected.

The format is strict, so a file either parses exactly as written or is rejected with a line number:

- `## Name` starts a group. A group with no links under it stays an empty group, and two groups may have the same name.
- `- [Label](https://example.com)` adds a link. Escape `[`, `]` and `\` in a label with a backslash. An empty label takes the address's hostname as its name.
- A plain bullet such as `- Folder` starts a folder; indent the folder's links by two spaces. Indented links belong to the folder until the next unindented bullet or group.
- Links before the first `##` group, bare addresses without a label, other headings and any other text are rejected.

### Adding a Markdown board instead of replacing

Pasting the same Markdown into **Add links** (from the palette) adds its groups as new groups at the end of the board and leaves the current board untouched; pasting it into the URL field of Add link opens **Add links** the same way. Unlike pasting plain addresses, a Markdown paste keeps duplicates and links that are already on the board. An invalid paste shows the line number and adds nothing. Either way, one Undo removes the whole paste or import.

## When saved data cannot be read

A board that cannot be parsed is never overwritten. The page shows a recovery screen with two choices: download the raw saved value so nothing is lost, or start fresh, which clears to the empty-board landing. A first visit, with nothing saved yet, also opens on that landing; saving your first link creates a group called Pinned, and nothing is stored in the browser until then.

If the browser blocks storage or is out of space, changes stay in the current tab and a warning appears at the bottom. Export the board before closing the tab.

## Undo

Deleting a group, a tile or a link, resetting the board, importing a file and adding pasted Markdown groups each keep one snapshot. The toast at the bottom offers **Undo** for ten seconds; after that the snapshot is dropped.

## Offline use and updates

A production build caches its app shell with a service worker, so tiles opens without a network connection. The first visit is still online.

The app checks the published `version.json` in the background: shortly after launch, when the tab becomes visible again, when the connection returns and when you ask. Background checks run at most once every 30 minutes. A development build has no service worker and never checks.

When a newer build exists, it installs in the background and the page reloads onto it by itself. If a dialog with unsaved input is open, the reload waits until you close it. There is nothing to click. **Settings → About** shows the running version, build and build date, the check status and the published build when it is known, and its **Check for updates** button forces a check. Your board and settings are never cleared.

## Site icons

Each tile requests the site's own icon in this order: `/apple-touch-icon.png`, `/favicon.svg`, `/favicon.ico`, `/assets/favicon.ico`. If none answers, the tile shows a letter instead. No icon service is involved, so these requests go directly to the sites you save. A site that only offers a small icon shows it at its own size in the middle of the tile, rather than stretched blurry across it.
