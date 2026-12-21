# Getting started

tiles is a start page for the links you keep close. It is a static app: your board lives in this browser, with no account, no server and no sync.

## Groups, links and folders

- **Groups** are the sections of the page. Each group has a title and a grid of tiles.
- **Links** are cells showing the site icon with the title underneath.
- **Folders** are tiles that open a few links in a popover, or as a sheet on touch screens.

Create the first group from the empty board or from the command palette. Every group ends with a dashed add cell carrying a single orange plus: click it, or tab to it and press Enter, to add a link straight into that group.

## Find things

Start typing anywhere outside a field, press <kbd>/</kbd>, or use <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> to open the palette. It lists the tiles that match by title or address, a web search for the query, and the commands below. The board behind it stays as it is. <kbd>Enter</kbd> runs the highlighted result, and <kbd>Escape</kbd> closes the palette.

## Change things

Drag a group or a tile by its grip handle to reorder it. With the keyboard, focus a grip handle, press <kbd>Space</kbd>, use the arrow keys, then press <kbd>Space</kbd> again.

Rename or delete a tile from its actions button. A delete, a reset, an import and a pasted Markdown board can each be undone for ten seconds from the toast at the bottom of the page.

## Search, paste and streams

The palette evaluates arithmetic: type `18*3` or `sqrt(144)` and the result appears as the first action; choosing it copies the number.

Paste a list of addresses into the URL field of Add link, or choose Add links in the palette, to add them all to one group at once. Paste tiles Markdown there instead and its groups are added as new groups. Undo removes the whole batch.

Hacker News and GitHub are always on. Hacker News shows rank, domain, points, comments and a TL;DR link. GitHub shows recent releases and new repositories for the owners you follow; add or remove owners inline in the stream, or enter users or organisations such as `vercel-labs` in Settings. Up to ten owners, separated by commas.

Every TL;DR link asks a chat provider for the same five-part answer: bottom line first, then facts, context, risk and a decision. Choose the provider in Settings → AI: Duck.ai, ChatGPT, Claude, Mistral, Perplexity, Gemini, Copilot, Grok, or a custom deep link. Providers that cannot prefill a chat (Gemini, Copilot, Grok, or a custom link without the prompt placeholder) get the prompt copied to the clipboard instead. The three prompts are knap templates; edit them with variables such as `{{ url }}`, `{{ title }}` and `{{ compare }}`, then use Reset prompts to return to the defaults. Clearing a prompt leaves it empty — its TL;DR links then show an empty-template error until you write a template again or reset that prompt to its default.

The board and the two streams share the page as three equal columns. Narrow screens put the board on top and the streams below it.

Links you have already opened are dimmed, so the unread ones stand out.

The streams also come as their own app, without the board: open `https://t128n.github.io/tiles/app/feed/` and install it from the browser (Install app, or Add to Home Screen on a phone). It installs as **tiles feed**, next to tiles itself, and uses the same settings, GitHub owners and cached stories. It has no settings of its own; its Settings → General link opens the dashboard.

## Settings

<kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>,</kbd> opens Settings. It has General, Appearance, AI, Data and About: the search engine, link target and GitHub owners; the theme and color palettes; the chat provider and the TL;DR prompts; export and import; and the version. Help, at <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>?</kbd> or <kbd>Alt</kbd> + <kbd>?</kbd>, holds the guide and the agent prompt.

## Deeplinks

Dialogs put their address in the URL after `#`, so you can bookmark or copy a link straight to them: `#/settings/data`, `#/help/keyboard`, `#/palette?q=git`, `#/add/link?group=…`, `#/add/bulk?seed=…` (opens Add links prefilled, never submits), `#/edit/group/…` and `#/edit/tile/…`, where `…` is the group's or tile's id. Opening a dialog adds the link to your history, switching sections inside Settings or Help updates it in place, and closing the dialog clears it, so the browser Back button closes an open dialog. Actions such as export, reset and import are never behind a link; their Settings pages are.
