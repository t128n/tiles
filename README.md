# tiles

A local-first start page for the links you keep close.

**[t128n.github.io/tiles](https://t128n.github.io/tiles/)** is the landing page. The app lives at **[t128n.github.io/tiles/app](https://t128n.github.io/tiles/app/)**.

tiles is a small static React app. Everything you add stays in your browser: no account, no server, no sync. Groups keep related links together, folders hold a few links behind one tile, and the whole board is reordered by dragging or from the keyboard.

To make tiles your browser's new tab page, open **Help → Browser setup** in the app (<kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>?</kbd>).

## Film

[![tiles in 30 seconds](media/tiles-promo.jpg)](media/tiles-promo.mp4)

A 30 second spot, rendered with Remotion from screenshots of the app. Open the MP4 if the embed does not play.

## What it does

- **Groups** are sections of the page, reordered by their grip handle.
- **Links** are tiles with a site icon, title and hostname.
- **Folders** are tiles that open their links in a popover.
- **Search on type**: just start typing. One palette lists matching tiles, a web search for the query and commands; Enter runs the highlighted result. The board itself never changes.
- **Palette**: <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> opens the same palette for Add link, Add folder, Add links, New group, Settings, Help, Export/Import and group jumps.
- **Settings**: <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>,</kbd> for the search engine, theme, link target and GitHub owners.
- **Help**: <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>?</kbd> or <kbd>Alt</kbd> + <kbd>?</kbd> opens the user guide with browser setup, keyboard shortcuts, data notes and the agent prompt.
- **Search and paste**: the palette evaluates arithmetic (`18*3` offers to copy `54`), and a multi-address paste opens the bulk-link dialog. Both are always available.
- **Activity feed**: Hacker News and GitHub are always-on workspace columns beside the board. The page is three equal columns; owners can be added or removed inline.
- **Three-column workspace**: the board is the first of three equal columns, with the `tiles` wordmark fixed as a watermark in the bottom-left. Below 1100px the board takes the top and streams sit below it.
- **Add cell**: each group ends with a dashed cell with a plus that opens Add link.
- **Drag and keyboard reordering** is built with dnd-kit: focus a grip handle, press Space, use the arrows, and press Space again.
- **Offline app shell**: a generated service worker precaches the app. In production the app quietly checks the published `version.json` shortly after launch, when the tab becomes visible and when the connection returns; a newer build installs in the background and reloads the page silently. Settings → About shows the running build and build date.
- **Backup**: Settings → Data, or **Export board** / **Import board** in the command palette, exports the board as tiles Markdown (`tiles-<date>.md`, format `x-tiles: v0.1`) and imports it back behind a validation preview and a confirmation. Pasting the same Markdown into Add links adds its groups as new groups.
- **Undo**: deleting a tile, group or folder link, resetting the board, or importing a backup can be undone for ten seconds from the toast.
- **Destructive actions ask first**, and are marked with `data-agent-confirm` for agents.
- **Agent ready**: the app registers WebMCP tools when the browser supports them.
- **Prompts**: Help → Agent prompts holds the history prompt with one-click copy.

### WebMCP

When `document.modelContext` is available, the app registers:

- `tiles_list`, which returns the current groups, tiles, folder links and URLs;
- `tiles_apply_suggestions`, which previews or adds suggested groups and links.

`tiles_apply_suggestions` defaults to a dry run. Writing requires `dryRun: false`, skips duplicate and invalid URLs, merges into existing groups by title, and asks the person in the page to confirm. It never deletes or reorders anything.

WebMCP is still experimental. If `document.modelContext` is missing, enable the WebMCP feature in the browser and, in some Chrome builds, restart it.

### Suggesting tiles from history

Open **Help → Agent prompts** (<kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>?</kbd> or <kbd>Alt</kbd> + <kbd>?</kbd>), copy **Suggest tiles**, and paste it into your agent with any constraints. The prompt lives in [`src/lib/prompts/suggest-tiles.md`](src/lib/prompts/suggest-tiles.md); there are no `.opencode` command files.

It asks which browser and which profiles to read before touching history, finds them with PowerShell or bash, and scans a temporary copy of the profile's `History` SQLite database with a small Node reader on the built-in `node:sqlite`, so nothing has to be installed. It ranks hosts by visits, looks at subdomains and the busiest paths, and asks you to cut the list and name the groups before any list is written. Internal links are opt-in, at most three, and only for sites you use daily; admin, status and dev-server pages are left out.

The run ends with a grouped list of URLs. Use **Add links…** in the palette once per group. Duplicates already on the board are skipped, and the agent never writes to the board itself. It reports hosts and visits, not page titles or paths, and leaves banking, health and similar private URLs out.

### Keyboard

| Keys | Action |
| --- | --- |
| Any letter | Open the palette and type |
| <kbd>/</kbd> | Open the palette |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>F</kbd> | Open the palette instead of browser find |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> | Open the palette |
| <kbd>Enter</kbd> | Run the highlighted result |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>,</kbd> | Open settings |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>?</kbd> | Open help |
| <kbd>Alt</kbd> + <kbd>?</kbd> | Open help |
| <kbd>Space</kbd> | Pick up or drop a focused grip handle |
| <kbd>Arrow keys</kbd> | Move a picked-up tile or group |
| <kbd>Escape</kbd> | Cancel a move, close a popup |

## Local data

The board is stored as JSON in `localStorage` under `tiles:v1`.

- A corrupt saved board is not overwritten. The app offers to download the raw value or start fresh.
- Export and import move the board between browsers and between `localhost` and the deployed origin, which keep separate storage.
- If the browser blocks storage or is out of space, changes stay in the current tab and a warning appears.
- Site icons try `/apple-touch-icon.png`, `/favicon.svg`, `/favicon.ico`, then `/assets/favicon.ico`, and finally a letter tile; no favicon resolver or third-party icon service is used. Small icons are shown inset at their own size rather than stretched to fill the tile.
- The previous bits-ui version stored notes and tiles under `tiles_app_data`. This is a clean rebuild and does not import that key.
- Settings live under `tiles:settings:v1`.

## Search, paste and streams

- **Calculator**: type an expression into the palette, like `18*3` or `sqrt(144)`. The result becomes the first action; choosing it copies the number. Bare numbers are left alone, so `2026` still searches.
- **Paste links**: paste several addresses into the URL field of Add link, or choose **Add links…** in the palette, and they become tiles in one group in a single undoable step. Duplicates and addresses already on the board are skipped.
- **Hacker News**: the front page as a workspace column. It reads `https://hn.algolia.com/api/v1/search?tags=front_page`, the same stories hnrss.org publishes, from the Algolia API. That API is CORS-open, so the browser fetches it directly: no feed parsing, no worker, no proxy. Stories without an external URL link to their comment thread.
- **GitHub**: a second workspace column with recent releases and new repositories for the users and organisations listed in the owners field. Only the newest release per repository per day is listed. It finds repositories through the GitHub API, falls back to ungh.cc when that fails, and reads releases from ungh.cc. It keeps the last 30 days, loads more repositories as you scroll, caches for ten minutes and reports failures per owner. See [ADR 0003](docs/adrs/0003-github-feed-tranches.md).

The board and the two streams share the page as three equal columns. Links you have already opened are dimmed, so unread items stand out.

## Development

Requires [Bun](https://bun.sh/).

```bash
bun install
bun run dev
```

The dev server runs at `http://localhost:5173/tiles/app/` because the app's production base path is `/tiles/app/`. The landing page is served in dev at `http://localhost:5173/tiles/` too, through the same `vite.landing.config.ts` the build uses.

```bash
bun run check   # TypeScript
bun run test    # Vitest, jsdom and Testing Library
bun run build   # landing page and media at the dist root, then the app in dist/app/
```

## Deployment

`.github/workflows/ci.yml` runs the type check, the tests and a production build on every pull request and every non-`main` branch. `.github/workflows/deploy.yml` runs the same checks on every push to `main` and then publishes `dist/` to GitHub Pages. Both pin Bun to the version in development, pass the commit SHA as `TILES_BUILD_ID`, and use the Vite `base` `/tiles/app/`. The build prerenders the landing page and copies `media/` to the site root, then writes the app to `dist/app/`, so `t128n.github.io/tiles/` is the landing page and `t128n.github.io/tiles/app/` is the app.

## Structure

```text
landing/                     marketing page, React prerendered to static HTML at the site root
media/                       promo film and poster
vite.landing.config.ts       builds the landing page and copies media into dist/
docs/user/                   user guide, compiled into the help dialog at build time
components.json              shadcn/ui configuration (base-nova style, Base UI)
src/
  main.tsx                   creates the board store, renders the app, installs WebMCP
  App.tsx                    layout, shortcuts, deeplinks and shared dialogs
  index.css                  Tailwind, the t128n theme tokens and Geist fonts
  styles/                    CSS that Tailwind utilities cannot express
  components/
    ui/                      shadcn/ui components, as the CLI wrote them
    board/                   groups, tiles, folders, site icons, drag reorder (dnd-kit)
    feed/                    Hacker News and GitHub columns
    dialogs/                 tile, group, bulk add and confirm dialogs, undo toast
    palette/                 search and command palette with its rich-input field
    settings/                settings dialog and the panel layout Help shares
    help/                    help dialog and agent prompts
  lib/
    observable.ts            change notification the stores extend
    useStore.ts              re-renders a component when a store changes
    context.tsx              board, settings and action providers
    board.ts                 schema validation, URL checks, helpers
    board.store.ts           board store and localStorage persistence
    settings.store.ts        settings store and theme application
    updates.store.ts         version.json checks
    pwa.store.ts             service worker registration and silent reload
    theme-palette.ts         custom palettes mapped onto shadcn tokens
    agent.ts                 WebMCP setup
    webmcp.ts                tiles_list and tiles_apply_suggestions tools
    suggestions.ts           preview and apply logic for suggested links
    hn.ts                    Hacker News front page fetch, mapping and cache
    github.ts                repository and release fetch, mapping and ten-minute cache
    feedData.ts              independent HN and GitHub stream loaders, useFeedData
    feedMeta.ts              star formatting
    ai.ts                    provider deep links, knap prompts, prompt variables
    richMediator.ts          key and popover arbitration for the palette field
    search/
      calculator.ts          expr-eval based calculation for the palette
      keywords.ts            in:, host: and folder: palette filters
      paste.ts               pasted URL list parsing
      route.ts               URL, then calculation, then the search engine
      types.ts               shared SearchResolution type
    help.ts                  help topics from docs/user
    prompts/
      suggest-tiles.md       browser history to a tiles Markdown board
  test/setup.ts              jsdom setup for rich-input and dnd-kit
```

The UI is [shadcn/ui](https://ui.shadcn.com) on Base UI, themed by the [t128n design registry](https://github.com/t128n/design). Add a component with `bunx shadcn@latest add <name>`. [AGENTS.md](AGENTS.md) explains how to refresh the theme.

