# tiles

A local-first start page built with Svelte 5, Vite and ui-sdk.

## Before changing UI

Read `node_modules/@ui-sdk/svelte/docs/llms.txt` and the page for each component you use. For a custom behavior, read `docs/core.md` by heading and `docs/rendering.md` next to it. Follow the installed `ui-sdk` skill if it is available.

Read the canvas in `taste/claude-dev` first: its `:root` values, its header rules, and the pieces of the kind the work needs. The canvas documents claude.dev's rust; this app deliberately uses ink as its only accent, with one exception: palette keyword syntax highlighting is rust. Do not add rust elsewhere in the app or landing page.

- Import each component from its own entry: `@ui-sdk/svelte/dialog`, not a root import.
- Use `Field`, `Input`, `Select`, `Button`, `Menu` and `Dialog` parts instead of bare controls where an agent should see them.
- Keep every control named, and put `data-agent-confirm` on destructive confirm buttons.
- Do not hand-roll popup, focus, menu or drag behavior that ui-sdk ships.

## Commands

```bash
bun run dev    # http://localhost:5173/tiles/app/
bun run check
bun run test
bun run build
```

## Invariants

- `localStorage` key is `tiles:v1`. Do not overwrite unreadable saved data.
- URLs are http or https only.
- The old `tiles_app_data` key is deliberately not imported.
- The folder hierarchy is one level deep.
- The dashboard has no header. The board is the first of three equal workspace columns: one third board, two thirds feed. A board cell is a 72px site picture with the tile name under it, two lines at most, grouped under an 11px uppercase group label with no rule; the tile menu and drag handle appear on hover and on focus only. Under `@media (pointer: coarse)` the tile/group/folder menus, drag grips and stream refresh buttons have 44px hit areas with unchanged glyphs and layout footprints (negative margins or re-centred absolute offsets in `src/app.css`); desktop sizes stay 20/24px. The `tiles` wordmark is a fixed bottom-left watermark (`.brand-watermark`, pointer-events none); there is no dock — palette, Settings, Help, New group and Reset are reached from the command palette (Ctrl/Cmd+K) and its shortcuts.
- Add link lives in a dashed 72px cell with a single `#ff6600` plus at the end of each group (`Add link to <group>`) and in the command palette. Do not reintroduce a header Add button and do not give the add cell a text label.
- One palette holds search and commands: typing outside a field, `/`, Ctrl/Cmd+F and Ctrl/Cmd+K open it. It lists matching tiles, a web search for the query and commands, and never filters the board behind it. Its field is a `<rich-input>` rendered through a ui-sdk `createParts` Command input (`PaletteSearchInput.svelte`, mediator in `src/lib/richMediator.ts`): board-derived `in:`/`host:`/`folder:` datalists with `-` negation and quoted values filter tiles (`src/lib/search/keywords.ts`, parsed by rich-input itself), and the residual text alone drives web search, addresses and the calculator. The mediator stops Command keys rich-input already handled while its popover owns them, and suppresses the popover outside a keyword value (focus/empty/new-token openings cover the palette list and can land stale). Do not use rich-input in other fields without the same mediation.
- Hash deeplinks (`#/…`) open dialogs two-way: `src/lib/deeplink.ts` is the pure parser/builder for the `DeepLink` union, App.svelte is the only shell that writes or applies hashes, and dialogs report open/close/nav changes via callbacks. Opening pushes a route, Settings/Help nav and palette typing replace it, closing clears it to `#/`, so Back closes. Routes: board, `settings/<section>`, `help/<topic>`, `palette?q=`, `add/{link,folder,group,bulk}`, `edit/{group,tile}/<id>` (tile ids resolve through `resolveTilePayload` in `board.ts`, folder links included). Side effects (export, reset, import, update) are never link-triggered; add/bulk routes only open dialogs, never submit. Routes naming an unknown id fall back to `#/` without opening: `edit-group`/`edit-tile` for unknown group/tile ids, and `add/link`/`add/folder`/`add/bulk` when `?group=` names no group (for `add/link`, also when `?folder=` is not a folder in that group, including a folder without a group). Unknown hashes (including `#group-<id>` anchors) are ignored.
- Site icons try `/apple-touch-icon.png`, `/favicon.svg`, `/favicon.ico`, `/assets/favicon.ico`, then a letter tile. No favicon resolver or third-party icon service. In a 72px frame, hi-res art and vectors fill the frame; an icon narrower than the frame is inset at roughly its own size on `--surface-2` (`data-low-res` in `SiteIcon.svelte`), never upscaled to fill — a 16px favicon at 72px is mush. The letter fallback is centred in its tile.
- The activity feed's Hacker News stream is the front page, read directly from the CORS-open Algolia API (`https://hn.algolia.com/api/v1/search?tags=front_page`). Do not reintroduce feed parsing, a feed worker, a proxy or a list of user feeds. The last good front page is cached under `tiles:hn:v1` (fresh for five minutes) and painted instantly on load, then revalidated in the background.
- Both feed streams are stale-while-revalidate (`feedData.svelte.ts`): the cached stories/session render on the first frame, a stale cache refreshes behind them without blanking the column, and a failed refresh keeps the older stories. Live updates run per cache window (5 min HN, 10 min GitHub) while the tab is visible, on becoming visible again, and on reconnect. GitHub tranches beyond the first stay lazy (scroll sentinel, plus one idle preload after the first load); refresh buttons force a reload past the freshness check.
- Hacker News and GitHub are always on: there are no experiment ids, toggles or gating for either stream. `Settings.githubOwners` holds the owners; an empty list points the stream at Settings → General. Search helpers live in `src/lib/search/` (calculator, paste parsing, routing); there is no experiments registry and no `Settings.experiments`.
- The workspace is three equal columns on desktop: board | Hacker News | GitHub (`repeat(3, minmax(0, 1fr))`, gap 28px). The page does not scroll on desktop: the shell is `100dvh`, and the board and each stream column are their own scroll containers (`overflow-y: auto`, `overscroll-behavior: contain`). Below 1100px the board spans the top with a 38vh cap and the streams sit side by side; below 700px everything stacks and the page scrolls again. This replaced the old one-page-scroll rule: nothing is sticky now, so column bottoms can no longer drift apart.
- The empty board is a left-aligned editorial landing in the board column: mono kicker, display headline, one sentence, an ink primary action, a text link and a square ink-and-paper pixel mark. It never duplicates the stream headers. A true first run (no `tiles:v1`), a stored zero-groups board and Start fresh/reset all start from zero groups and show this landing; nothing is persisted until the first edit, and the first link save creates the `Pinned` group via `ensureGroup()` (#49, landing-first).
- Feed links use the browser's `:visited` for their read state: the row takes a `--surface-2` background and the title drops to the dim `--read` colour. `:visited` cannot animate or dim through opacity, so the difference is colour, not weight.
- Bulk paste and the calculator write nothing outside `BoardStore.addLinks`; pasting a Markdown board into Add links writes only through `BoardStore.appendBoard`. Each method commits once and keeps one undo snapshot for the whole batch.
- A stream row is a 17/20 700 headline, one 14/18 meta line and a 72px picture on the right, separated by 1px hairlines: Hacker News rows use the site icon, GitHub rows the owner avatar from `https://github.com/<owner>.png`. There is no separate source line, no per-stream badge and no stream count. Do not add an og:image resolver, a proxy or any third-party metadata service.
- The GitHub tracker lists repositories through the direct GitHub API
  (`sort=created` and `sort=pushed`, newest first), falling back to the ungh
  list when the direct API fails or is rate-limited; releases come from ungh
  per repository. Candidates are repositories pushed or created within 30
  days, fetched in tranches of fifteen per owner as the reader scrolls — every
  listed non-draft, non-prerelease release is kept (no per-repository
  collapse, no item cap), except that only the newest release per repository
  per day is shown (`collapseSameDayReleases`). GitHub rows headline the
  repository (`owner/repo`); the release name sits in the meta line. The
  ten-minute cache under
  `tiles:github:v2` stores the session (candidates, tranche progress, items),
  owners capped at ten. See `docs/adrs/0003-github-feed-tranches.md`. Do not
  go back to the public events feed; it is too sparse to fill the panel.
- Chrome follows Obsidian's model with ink as the only accent: flat tonal surfaces, hairlines instead of card borders, information first and no decorative chrome. Radius is one scale — `--radius-s` (4px) controls, rows, icons and inputs, `--radius-m` (8px) menus/popovers/toasts, `--radius-l` (12px) dialogs and the palette, `--radius-pill` switches and scrollbars; the empty-board pixel mark is the only square exception. Controls are 32px (28px icon buttons, 32px menu items), type snaps to 11/12/13/14/16px with weights 400/500/600, inputs focus with a soft ring, selected nav uses `--accent-soft`, and only floating chrome (menus, popovers, dialogs, palette) casts a shadow.
- `--accent`, `--accent-hover`, `--focus` and `--ring-soft` are ink-derived in the built-in themes; `--danger` is the only red. Primary and destructive actions are ink fill with paper text; do not use rust for links, marks, underlines or focus. The one warm colour on the dashboard is `#ff6600`, and only as the add cell's plus. Rust (`#c15f3c`, bright `#d97757` in dark) is reserved for palette keyword/operator highlights in the search field — syntax coding only, nowhere else.
- Custom palettes (Settings → Appearance) follow Orbit: `Settings.palette` is `null` (paper follows Theme) or four hex anchors — canvas, panel, selected, accent — in `src/lib/theme-palette.ts`. Every other token is derived there (`readableOn` text, `color-mix` surfaces/borders, `accentOn` to 3:1) or left to the base scheme, whose light/dark branch the canvas luminance picks. Presets are anchor tuples; `serializePalette`/`parsePalette` is the share code. A palette accent may be coloured — the deliberate exception to ink-only; the rust and `#ff6600` rules are unchanged. Never inject raw user CSS; palettes apply as whole-replaced CSS variables from `SettingsStore.applyTheme`.
- The feed's TL;DR links open the provider chosen in Settings → AI, Duck.ai by default, with a prompt rendered by knap. A provider is a deep link with `{{ prompt }}`; ChatGPT, Claude, Mistral and Perplexity prefill their composer, Gemini, Copilot, Grok and a custom link without the placeholder get the prompt copied instead. All three prompts share one bottom-line-first skeleton and stay editable in Settings → AI, so keep their defaults aligned.
- The settings dialog is a two-pane modal (search, sidebar sections, card rows) with General, Appearance, AI, Data and About. Keep new settings as rows with a label and a one-line description; no experimental or feature-toggle rows. Settings and help share the `.panel-*` layout classes; settings-only parts stay in `.settings-*`.
- User documentation is `docs/user/*.md`, imported with `?help`. The `tiles-user-docs` Vite plugin compiles it to HTML at build time with satteri, so no Markdown parser or raw Markdown ships to the browser. Help is the only home for browser setup instructions; the README links to it.
- Help opens with Ctrl/Cmd + ? (`mod+?` and `mod+shift+?`) and with Alt + ? (`alt+?` and `alt+shift+?`), and from the command palette.
- Deletes, reset and import keep a bounded undo stack (up to five snapshots, `MAX_UNDO_ENTRIES`) with a ten-second toast window per displayed entry (`rememberUndo`, `clearUndo`, `undo`); each snapshot pops once (LIFO), and the next ordinary change or dismiss clears the stack. Group, folder and link titles over 120 characters are rejected with an inline FieldError, never silently truncated; whitespace-only group/folder names are rejected the same way, while a whitespace-only link title falls back to the site name from its URL. Import validates with `parseMarkdownBoard`, previews the counts, and replaces only after confirmation in Settings → Data; it stays undoable. The command palette offers **Export board** and **Import board** (the latter opens Settings → Data).
- Import and export wire format is tiles Markdown v0.1 (`src/lib/markdown.ts`): optional `x-tiles: v0.1` frontmatter and `# tiles`, `##` groups, `- [label](url)` links, folders as plain bullets with two-space indented links. Parsing is strict with line-numbered errors and delegates URL, title and cap rules to `validateBoard`. JSON board files are not imported; `localStorage` stays JSON via `parseBoard`, and the recovery download stays raw JSON.
- Dialogs use a light backdrop without blur.
- Updates are silent: the service worker uses `registerType: 'autoUpdate'` (skipWaiting + clientsClaim), and Settings → About shows the running version, build and build date. `version.json` is checked automatically shortly after launch, when the tab becomes visible (at most once every 30 minutes) and when the connection returns; production only. A newer remote build triggers `registration.update()` in the background (`UpdatesStore` → `PwaStore.checkForUpdate`); the new worker installs, activates, takes control and reloads the page by itself via `onNeedReload`, deferred while a dialog with unsaved input is open (`reloadWhenSafe` in `pwa.svelte.ts`). There is no Update pill, no **Update now** and no post-update banner; **Check for updates** (About and the palette command) only forces a check, which starts the same silent path. A failed background check is swallowed and retried at the next passive check. Never clear saved data during an update, and do not reintroduce manual activation, worker unregistration or a post-update Settings reopen.

## WebMCP and prompts

- `src/lib/webmcp.ts` registers `tiles_list` and `tiles_apply_suggestions` when `document.modelContext` exists. `src/lib/agent.ts` also registers ui-sdk's `snapshot`, `act` and `query`. This is optional browser support; the OpenCode history workflow does not depend on it.
- `tiles_apply_suggestions` defaults to a dry run. Keep the `dryRun: false` path behind `window.confirm`, and never make it delete or reorder.
- `src/lib/prompts/suggest-tiles.md` is the single source for the agent prompt. Only Help → Agent prompts shows and copies it; Settings has no prompts section. There are no `.opencode` command files; do not add them back.
- The prompt reads history with bash or PowerShell and one Node reader on the built-in `node:sqlite`. It asks for the browser and the profiles, copies the SQLite database to a temporary folder, ranks hosts, asks me to cut and name the headings, and ends with a tiles Markdown board (`x-tiles: v0.1`) to paste into **Add links…**, which adds its groups as new groups. Do not reintroduce the removed `scripts/chrome-history.ts`, and do not let the prompt write to the board.
- This machine has no `sqlite3` or Python, so keep one reader in the prompt. Do not add fallbacks or reader variants.
- Never default to the most recently used browser profile in the prompt. Find the installed browsers, ask, then list profiles and ask again.
- The prompt reports hosts and visits, never page titles or full paths, and leaves sensitive domains out while keeping internal links opt-in and capped.


## Structure

- `src/lib/search/` - calculator, pasted URL parsing, query routing and their shared `SearchResolution` type.
- `src/lib/markdown.ts` - tiles Markdown v0.1 serialization and strict parsing for import/export; `src/lib/backup.ts` - export download and board summary.
- `src/lib/github.ts` - ungh repository and release fetch, mapping and the ten-minute cache.
- `src/lib/components/ActivityFeed.svelte` - host for the always-on Hacker News and GitHub columns; `FeedHnStream.svelte` and `FeedGithubStream.svelte` are the streams, `FeedRefresh.svelte` the refresh control.
- `src/lib/feedData.svelte.ts` - the feed's independent HN and GitHub loaders, owner changes and ungh repository metadata. `src/lib/feedMeta.ts` - star formatting. `src/lib/ai.ts` - provider deep links, the default knap prompts and the variables each stream offers; `components/AiLink.svelte` renders one TL;DR link.
- Each dashboard column scrolls itself inside the fixed shell; nothing is sticky. The old rule made the page the only scroll container to stop the columns' bottoms drifting apart, and it was replaced by per-column scroll with `overscroll-behavior: contain`. Below 700px the page scrolls again and the columns stop scrolling.
- `src/lib/components/PaletteDialog.svelte` - the single search and command palette.
- `src/lib/components/BulkAddDialog.svelte` and `BulkAddForm.svelte` - bulk paste.
- `landing/` - plain HTML marketing page served at `/tiles/`; the app lives at `/tiles/app/` and builds into `dist/app/`.
- `media/` - promo film and poster, copied to `/tiles/media/`.
- `scripts/build-site.mjs` - copies the landing page, its assets and `media/` into `dist/` after `vite build`.
- `docs/specs/`, `docs/plans/`, `docs/adrs/`, `docs/user/`.
