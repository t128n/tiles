# ADR 0004: The app is React with shadcn/ui and the t128n theme

Status: accepted · 2026-12-20

## Context

Until this change tiles was a Svelte 5 app built on ui-sdk (`@ui-sdk/svelte`,
`@ui-sdk/core`). ui-sdk supplied the dialogs, menus, fields and command
input. It also supplied the sortable and roving-focus behavior behind drag
reorder, and an agent bridge with the `snapshot`, `act` and `query` tools.
The look came from a hand-written token system in `src/app.css`, based on the
`taste/claude-dev` canvas: ink as the only accent, Obsidian-style flat
surfaces, a 4/8/12px radius scale, and Instrument Sans with IBM Plex Mono.

The owner asked for a rebuild on React 19 and shadcn/ui, themed by the t128n
design registry (github.com/t128n/design).

## Decision

Rebuild the UI layer in React 19 and keep the app's behavior and the pure
TypeScript in `src/lib`.

- **Components.** shadcn/ui in the `base-nova` style on Base UI
  (`components.json`), with Tailwind CSS v4. Components live in
  `src/components/ui/` as the CLI writes them, and app components wrap them.
- **Theme.** The t128n registry item `@t128n/t128n` replaces the ink chrome.
  It sets stock shadcn neutral tokens with a graphite primary, Geist and Geist
  Mono, and `--radius: 0.3125rem` in `src/index.css`. The theme was installed
  from a local `shadcn build` of the registry. AGENTS.md explains how to redo
  that install.
- **Stores.** `BoardStore`, `SettingsStore`, `UpdatesStore` and the PWA store
  are plain classes that extend `Observable` (`src/lib/observable.ts`). They
  call `changed()` after each mutation. `useStore` (`src/lib/useStore.ts`)
  subscribes through `useSyncExternalStore` on the store's `version`.
  `BoardProvider`, `SettingsProvider` and `ActionsProvider` in
  `src/lib/context.tsx` hand out the instances.
- **Drag reorder.** `@dnd-kit/react` through
  `src/components/board/Sortable.tsx`, with one drag manager per list. A drag
  starts from the handle, and the handle takes Space, the arrow keys and Space
  for keyboard moves.
- **Palette.** The shadcn `Command` (cmdk) holds the list. Its field is still
  the `<rich-input>` web component (`PaletteSearchInput.tsx`), so keyword
  parsing and highlighting are unchanged. `src/lib/richMediator.ts` was carried
  over without changes.
- **Undo toast.** A small fixed toast of our own
  (`src/components/dialogs/UndoToast.tsx`) shows the top undo entry for ten
  seconds. It does not use sonner.
- **Agent tools.** The ui-sdk `snapshot`, `act` and `query` tools are
  dropped with ui-sdk. WebMCP still registers `tiles_list` and
  `tiles_apply_suggestions`.
- **Custom palettes.** The four anchors (canvas, panel, selected, accent) now
  map onto shadcn tokens in `paletteVariables` (`src/lib/theme-palette.ts`):
  `--background`, `--card`, `--popover`, `--accent`, `--primary`, `--ring`,
  the sidebar tokens, and derived text, muted, border and input colors. Dark
  mode is the `.dark` class on `<html>`.

## Why

- The owner requested this stack.
- shadcn components are source files with stock behavior from Base UI and
  cmdk, so popups, focus and menus need no app code.
- A registry theme can be updated by running `shadcn add` again, instead of
  editing a hand-written token file.
- `useSyncExternalStore` keeps the stores free of React. The store logic and
  its tests carried over from the Svelte runes stores with few changes.
- rich-input already does the keyword grammar, and cmdk's keyboard handling
  sees its keydowns through the shadow root. Keeping it avoids writing a
  second parser.

## Consequences

- The old tokens are gone: `--surface-2`, `--read`, `--accent-soft`,
  `--radius-s`, `--radius-m`, `--radius-l` and the ink variables. Code uses
  shadcn tokens through Tailwind utilities, and `src/styles/*.css` holds only
  what utilities cannot express.
- Destructive buttons use the stock `destructive` variant, a red tint, not the
  old ink fill.
- The stock dialog overlay blurs the page. `src/styles/dialogs.css` turns the
  blur off for `Dialog` and `AlertDialog` and dims the page with one overlay
  colour for every dialog.
- Two warm colors survive as exceptions to the neutral theme: `#ff6600` for
  the add cell's plus and rust for palette keyword highlights.
- Agents that used `snapshot`, `act` or `query` lose them. `data-agent-confirm`
  stays on destructive confirm buttons.
- The specs, plans and `docs/agents/wiki` notes from before this change name
  Svelte files and ui-sdk parts. They are kept as history.
