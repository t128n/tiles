# Split dashboard: one third board, two thirds feed

Status: draft · 2026-12-13
Origin: prototype in `src/lib/prototype` (`?variant=C`) and the taste canvas `taste/hn-stories`

## Problem Statement

The dashboard currently gives the board one of three equal columns and splits the
other two between Hacker News and GitHub, but every column is detailed the same
way: group headings with rules, tiles as cards with a menu button, stream rows with
a source line, an AI line and their own header. The result reads as three busy
panels. Nothing tells the eye where to start, the board is as loud as the feeds, and
the page is one long scroll in which a board and a feed can never be compared
without scrolling past each other.

The user wants the board to be a compact picture index on one third of the screen
and the feeds to take the other two thirds, each scrolling on its own, with far
less interface chrome around them.

## Solution

The dashboard becomes a fixed three-column surface: the board on the first third,
Hacker News and GitHub on the remaining two thirds. The page itself does not
scroll; each column scrolls independently. The board shows each tile as a 72 px
picture with a two-line name and a dashed add cell, grouped under a small
uppercase group label. Each stream shows rows of headline, one grey meta line and
the site's own 72 px icon. The only colour is a single orange used as a glyph.

Visually it follows the `taste/hn-stories` canvas: white paper, black headlines,
grey meta, hairline rules, no cards, no shadows, no accent fills.

## User Stories

1. As someone opening their start page, I want the board on one third of the screen
   and the feeds on two thirds, so that I can see my links and the news at once.
2. As someone with a long board, I want the board column to scroll on its own, so
   that reading it never moves the streams.
3. As someone reading the streams, I want each stream to scroll on its own, so that
   a long Hacker News list never pushes my board out of view.
4. As someone with few links, I want the three columns to keep their proportions, so
   that the layout does not jump when a group is short.
5. As someone scanning quickly, I want each tile as a 72 px picture with its name
   under it, so that I recognise a site before reading its name.
6. As someone adding a link, I want an add cell at the end of every group, so that I
   can add without hunting for a header button.
7. As someone with no links at all, I want the empty board state to keep its
   editorial voice without inventing a fourth column.
8. As someone with many groups, I want small uppercase group labels instead of
   headings with rules, so that the board stays quiet.
9. As someone reading Hacker News, I want each story as a headline, one meta line
   and the site's icon, so that I can scan without the extra source line.
10. As someone reading GitHub, I want releases with the repository, age and owner
    avatar, so that I can tell which project shipped what.
11. As someone who cares about open tabs, I want every row to open the story or link
    exactly as it does today.
12. As someone without a network, I want each stream to show a quiet line or a
    placeholder row instead of an empty column.
13. As someone with no GitHub owners configured, I want the GitHub column to say so
    instead of looking broken.
14. As someone who follows a different set of repositories, I want the GitHub column
    to follow my owners setting as it does today.
15. As someone using a small window, I want the board to move above the two streams
    rather than squeezing to unreadable width.
16. As someone on a phone, I want one page scroll rather than three tiny scrolling
    columns.
17. As someone who drags tiles, I want to keep reordering them within a group.
18. As someone who renames or deletes a group, I want to reach those actions from
    the group label as before.
19. As someone who edits or removes a tile, I want its menu still available from the
    tile.
20. As someone who opens a folder tile, I want its links still reachable.
21. As someone who uses the command palette, I want it to keep working and to stay
    the fastest way to add a link.
22. As someone who wants a summary of a story, I want the TL;DR link to still be
    reachable from a stream row.
23. As someone who refreshes the feed, I want the refresh control to remain, placed
    beside the stream label.
24. As someone who reads in a dark interface, I want the adapter to keep honouring
    the theme the app already has.
25. As someone who adds a link and gets it wrong, I want undo to keep working
    exactly as it does today.
26. As someone who imports or resets a board, I want the restyled board to render the
    same data with no migration.
27. As someone who prints or screenshots the page, I want the wordmark to stay the
    only mark on the surface.

## Implementation Decisions

- **Layout.** The workspace keeps three equal columns at desktop widths, one third
  each: board, Hacker News, GitHub. The board is the first column, so the feeds get
  two thirds together. Below 1100 px the board spans the top row and the streams
  sit side by side beneath it; below 700 px the columns stack and the page scrolls.
- **Scroll ownership.** The page stops scrolling on desktop; the shell is viewport
  height and each column is its own scroll container. This reverses the current
  invariant "the page is the only scroll container", which existed to keep the
  three columns' bottom edges aligned. That invariant and its reasoning are
  rewritten in `AGENTS.md` as part of this change. Overscroll is contained per
  column so a finished column does not scroll the page.
- **No header.** The centred page title, the stream headers with their rules and the
  group heading rules are removed. A stream is identified by its small uppercase
  label only; a group by its uppercase label only. The `tiles` wordmark stays as a
  fixed bottom-right watermark, in the dock.
- **Board cell.** One cell is a 72 px site picture with 6 px radius, the tile title at
  14/18 in ink with a two-line clamp, and the same picture-and-name pairing for
  folder tiles (folder icon, folder name). The cell is the tile's link. The add cell
  is a dashed 72 px square with a single orange plus and no label, announced to
  assistive technology as "Add link to <group>".
- **Board ordering and actions.** Drag ordering, the tile menu, the group menu, the
  folder popover and the dialogs are kept. Menu entry points appear on the cell on
  hover and on keyboard focus, in ink only, never as a bordered card.
- **Stream row.** A row is a headline, one grey meta line and a 72 px site picture on
  the right, separated by a hairline. Hacker News meta reads
  `host · points · comments`, then the TL;DR link; GitHub meta reads
  `owner/repo · age · stars`, then the TL;DR link. The GitHub picture is the owner
  avatar from `github.com/<owner>.png?size=144`, hidden when it fails to load. No
  third-party resolver, no og:image, no proxy. The row text itself comes from one
  pure mapping module so it can be tested without rendering.
- **Stream states.** While a stream is loading its rows are hairline-separated
  placeholder rows with no animation and the column is marked busy. A stream that
  fails outright shows one quiet line, with a retry on Hacker News. Per-owner
  GitHub failures keep surfacing in a status line beside the rows, as today. A
  GitHub column with no owners says to set them in Settings. An empty ready stream
  says so in one line.
- **TL;DR and refresh.** Each stream keeps its AI TL;DR affordance per story and a
  refresh control beside the stream label. Both are glyph-first and ink-only; the
  accent appears as an arrow glyph at most.
- **Tokens.** The canvas literals (paper `#ffffff`, ink `#000000`) are the
  reference for proportion and rhythm, not a second theme: the dashboard keeps the
  app's existing light-dark tokens (`--bg`, `--text`, `--muted`, `--border`,
  `--surface-2`, `--read`) so dialogs, settings and the board stay one surface. The
  one addition is `--accent-warm: #ff6600`, used only as the add cell's plus —
  never a filled button, never a text link. Type: headline 17/20 at 700 with
  -0.02em, meta 14/18, caps labels 11/14 at .05em, radius 6.
- **Interactions preserved.** Palette, dock, settings, help, undo, bulk add, import
  and export are untouched and keep their entry points. Board writes still go
  through `BoardStore`.
- **Modules.** The board column replaces the current groups list and tile card
  rendering; the feed columns replace the current activity feed host and the two
  stream components; `feedData`, `hn`, `github` and `board` keep their contracts.
  The two stream components become presentational rows fed by `feedData`.

## Testing Decisions

A good test drives the rendered app the way a person does, asserts what is on
screen and what happened when they clicked, and never reaches into component
state or CSS. Layout proportions and scroll containers are asserted through the
semantic structure that carries them (roles, labels, the counts of tiles and rows
per region), not through computed styles, which jsdom does not do.

One seam: the existing app-level render. Tests mount the app with a seeded board
and a stubbed network, then assert the three regions, the board cells, the add
cells, the stream rows and their states.

Modules tested:
- App-level render and interaction: three regions appear, each tile has its picture
  and name, each group ends with an add cell, each stream shows rows with a meta
  line and stops at its cap, loading shows placeholders, error shows the quiet line,
  no owners shows the settings hint, group and tile menus still open, drag order
  still persists, palette still adds a link.
- The row mapping for the new row shape (host, points, comments, age) lives in one
  pure module and is tested without rendering: host without `www`, `discuss` at zero
  comments, `owner/repo` and a relative age.
- The rewritten `AGENTS.md` invariant is a documentation change, not a test.

Prior art: the app render tests already seed `localStorage` and stub fetch, and the
board and feed modules already have focused unit tests. No new test harness is
required.

## Out of Scope

- og:image resolution of any kind; no proxy, no third-party resolver, no metadata
  service.
- New data sources, a web search stream, or changes to the Hacker News and ungh
  fetch contracts.
- Restyling settings, help, the palette, the dock, the landing page or the promo
  media.
- Mobile-specific interaction changes beyond the responsive stack.
- Syncing, accounts, or server-side storage.

## Further Notes

- The direction was chosen from three prototyped renderings of the board and is
  documented in the taste canvas `taste/hn-stories`; the canvas stays the reference
  for values, not for content.
- The prototype lives only under `src/lib/prototype` and behind a dev-only
  `?variant=` switch; it is removed once this spec lands.
- Removing the page-level scroll removes the reason for the old no-inner-scroll
  invariant, so the rewrite in `AGENTS.md` should say why the rule existed and what
  replaced it, not just delete it.
