# Your data

tiles keeps everything in this browser. There is no account and no server, so a board is not synced between browsers, profiles or devices.

## Where it lives

- The board is JSON in `localStorage` under `tiles:v1`.
- Settings are in `localStorage` under `tiles:settings:v1`.
- Clearing site data for the page, or using a private window and then closing it, removes both.

Nothing is written anywhere else, and no request carries your board.

## Back up and restore

**Settings → Data** exports the whole board as `tiles-YYYY-MM-DD.json` and imports a backup file. The command palette has **Export board** and **Import board** for the same actions.

An import is checked before anything changes: the file must parse as a board with valid http or https URLs, and the counts are shown for review. Only **Replace board** applies it, and that step can be undone for ten seconds from the toast at the bottom of the page.

An export is a plain JSON file, so you can keep it in version control, sync it yourself, or edit it by hand.

## When saved data cannot be read

A board that cannot be parsed is never overwritten. The page shows a recovery screen with two choices: download the raw saved value so nothing is lost, or start fresh with an empty board.

If the browser blocks storage or is out of space, changes stay in the current tab and a warning appears at the bottom. Export the board before closing the tab.

## Undo

Deleting a group, a tile or a link, resetting the board and importing a backup each keep one snapshot. The toast at the bottom offers **Undo** for ten seconds; after that the snapshot is dropped.

## Offline use and updates

A production build caches its app shell with a service worker, so tiles opens without a network connection. The first visit is still online.

The app checks the published `version.json` in the background: shortly after launch, when the tab becomes visible again, when the connection returns and when you ask. Background checks run at most once every 30 minutes. A development build has no service worker and never checks.

When a newer build exists, an **Update** pill appears in the bottom dock. **Settings → About** shows the running version, build and build date, the check status and the published build when it is known. **Update now** refreshes the service worker, activates a waiting one, or removes the app's cached worker and reloads so the browser fetches fresh HTML. Your board and settings are never cleared.

After the reload, Settings → About reopens: it confirms the build you came from, or says that you are still on the same build and offers **Try again**.

## Site icons

Each tile requests the site's own icon in this order: `/apple-touch-icon.png`, `/favicon.svg`, `/favicon.ico`, `/assets/favicon.ico`. If none answers, the tile shows a letter instead. No icon service is involved, so these requests go directly to the sites you save. A site that only offers a small icon shows it at its own size in the middle of the tile, rather than stretched blurry across it.
