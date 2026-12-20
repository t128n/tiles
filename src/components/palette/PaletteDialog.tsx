import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import {
  ArrowUpRightIcon,
  CircleHelpIcon,
  ClipboardPasteIcon,
  CopyIcon,
  DownloadIcon,
  FolderIcon,
  FolderPlusIcon,
  LinkIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SettingsIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Kbd } from "@/components/ui/kbd"
import { PaletteSearchInput } from "@/components/palette/PaletteSearchInput"
import { countTiles } from "@/lib/board"
import { useAppActions, useBoardStore, useSettingsStore, type PaletteRequest } from "@/lib/context"
import { captureDialogReturnFocus, dialogFinalFocus, type DialogFinalFocus } from "@/lib/dialogFocus"
import { collectLinks, rankTiles } from "@/lib/palette"
import { matchesPaletteQuery, parsePaletteQuery } from "@/lib/search/keywords"
import { resolveQuery } from "@/lib/search/route"
import { SEARCH_ENGINES, looksLikeUrl, navigate, normalizeUrl } from "@/lib/url"
import { useStore } from "@/lib/useStore"

export interface PaletteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Controlled: the shell mirrors it to the `#/palette?q=` deeplink. */
  query: string
  onQueryChange: (query: string) => void
  /** Deeplink request; only its nonce is read, to dismiss stale suggestions. */
  request?: PaletteRequest | null
  finalFocus?: DialogFinalFocus
}

interface Row {
  value: string
  label: string
  keywords?: string[]
  icon: ReactNode
  meta?: string
}

const iconProps = { "aria-hidden": true } as const

const ACTIONS: Row[] = [
  { value: "add-link", label: "Add link", icon: <PlusIcon {...iconProps} /> },
  { value: "add-folder", label: "Add folder", icon: <FolderPlusIcon {...iconProps} /> },
  { value: "add-links", label: "Add links…", icon: <ClipboardPasteIcon {...iconProps} /> },
  { value: "new-group", label: "New group", icon: <FolderIcon {...iconProps} /> },
  { value: "settings", label: "Settings", icon: <SettingsIcon {...iconProps} /> },
  {
    value: "check-updates",
    label: "Check for updates…",
    keywords: ["update", "version", "about"],
    icon: <RefreshCwIcon {...iconProps} />,
  },
  { value: "help", label: "Help", icon: <CircleHelpIcon {...iconProps} /> },
  { value: "export-board", label: "Export board", icon: <DownloadIcon {...iconProps} /> },
  { value: "import-board", label: "Import board", icon: <UploadIcon {...iconProps} /> },
  {
    value: "reset-board",
    label: "Reset all tiles…",
    keywords: ["reset", "delete", "clear"],
    icon: <Trash2Icon {...iconProps} />,
  },
]

function typing(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    !!target.closest("input, textarea, select, rich-input, [contenteditable='true'], [role='textbox']")
  )
}

function popupOpen(): boolean {
  return !!document.querySelector(
    '[data-slot="dialog-content"], [data-slot="alert-dialog-content"], [data-slot="dropdown-menu-content"], [data-slot="select-content"], [data-slot="popover-content"]',
  )
}

export function PaletteDialog({
  open,
  onOpenChange,
  query,
  onQueryChange,
  request = null,
  finalFocus,
}: PaletteDialogProps) {
  const store = useStore(useBoardStore())
  const settingsStore = useStore(useSettingsStore())
  const actions = useAppActions()
  const settings = settingsStore.value
  const { board } = store

  const pending = useRef<(() => void) | null>(null)
  const [selected, setSelected] = useState("")

  const groups = board.groups
  const links = useMemo(() => collectLinks(board), [board])
  const groupNames = useMemo(() => groups.map((group) => group.title), [groups])
  const hosts = useMemo(() => [...new Set(links.map((link) => link.host))], [links])
  const folders = useMemo(
    () => [...new Set(links.flatMap((link) => (link.folder ? [link.folder] : [])))],
    [links],
  )

  // Keyword filters (`in:`/`host:`/`folder:`) narrow the list; the residual
  // free text alone drives web search, addresses and the calculator.
  const trimmed = parsePaletteQuery(query).residual
  const resolution = resolveQuery(trimmed, settings)
  const address = looksLikeUrl(trimmed) && normalizeUrl(trimmed) !== null
  const engine = SEARCH_ENGINES.find((entry) => entry.value === settings.searchEngine) ?? SEARCH_ENGINES[0]
  const mode: "none" | "copy" | "address" | "search" =
    !trimmed || !resolution ? "none" : resolution.kind === "copy" ? "copy" : address ? "address" : "search"

  const sections = useMemo(() => {
    const keep = (rows: Row[]) => rows.filter((row) => matchesPaletteQuery(row, query))

    const web: Row[] = []
    if (mode !== "none" && resolution) {
      const label =
        mode === "copy" && resolution.kind === "copy"
          ? `Copy ${resolution.value}`
          : mode === "address"
            ? `Open ${trimmed}`
            : `Search ${engine.label} for “${trimmed}”`
      web.push({
        value: "web",
        label,
        icon:
          mode === "copy" ? (
            <CopyIcon {...iconProps} />
          ) : mode === "address" ? (
            <ArrowUpRightIcon {...iconProps} />
          ) : (
            <SearchIcon {...iconProps} />
          ),
        meta: mode === "copy" ? (resolution.hint ?? undefined) : undefined,
      })
    }

    const matched = keep(
      links.map((link) => ({
        value: `link:${link.id}`,
        label: link.title,
        keywords: [
          link.url,
          link.group,
          link.folder ?? "",
          link.host,
          `group:${link.group}`,
          `host:${link.host}`,
          ...(link.folder ? [`folder:${link.folder}`] : []),
        ],
        icon: <LinkIcon {...iconProps} />,
        meta: link.folder ?? link.host,
      })),
    )
    const { items: tiles, titleLed } = rankTiles(
      matched.map((row) => ({ title: row.label, row })),
      trimmed,
    )
    const commands = keep(ACTIONS)
    const goTo = keep(
      groups.map((group) => ({
        value: `group:${group.id}`,
        label: `Go to ${group.title}`,
        keywords: [group.title, `group:${group.title}`],
        icon: <FolderIcon {...iconProps} />,
      })),
    )

    const heading = mode === "address" ? "Address" : "Web"
    const webSection = { heading, rows: web }
    const tileSection = { heading: "Tiles", rows: tiles.map((entry) => entry.row) }
    // A tile whose title matches leads the list, so Enter opens it; calculator
    // results and pasted addresses keep first place.
    const head = titleLed && (mode === "search" || mode === "none") ? [tileSection, webSection] : [webSection, tileSection]
    return [
      ...head,
      { heading: "Actions", rows: commands },
      { heading: "Groups", rows: goTo },
    ].filter((section) => section.rows.length > 0)
  }, [query, mode, resolution, trimmed, engine.label, links, groups])

  // cmdk selects the first item only on its own search changes, which never
  // fire here (the field is ours), so the highlight follows the list head.
  const firstValue = sections[0]?.rows[0]?.value ?? ""
  useEffect(() => {
    setSelected(firstValue)
  }, [query, firstValue, open])

  const latest = useRef({ open, query, onOpenChange, onQueryChange })
  useEffect(() => {
    latest.current = { open, query, onOpenChange, onQueryChange }
  })

  function close() {
    onOpenChange(false)
  }

  /** Run a command after the dialog has closed, so two dialogs never overlap. */
  function later(action: () => void) {
    pending.current = action
    close()
  }

  function openLink(url: string) {
    if (settings.openLinksInNewTab) {
      window.open(url, "_blank", "noreferrer")
      return
    }
    navigate(url)
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // Nothing to copy when the clipboard is blocked.
    }
  }

  function resetAll() {
    actions.confirm({
      title: "Reset all tiles?",
      description: `This deletes all ${store.board.groups.length} groups and ${countTiles(store.board)} tiles in this browser.`,
      confirmLabel: "Reset everything",
      agentConfirm: "Deletes every group and tile on the start page",
      onConfirm: () => store.startFresh(),
    })
  }

  function run(value: string) {
    if (value.startsWith("link:")) {
      const link = links.find((entry) => entry.id === value.slice(5))
      if (!link) return
      close()
      openLink(link.url)
      return
    }
    if (value === "web") {
      if (!resolution) return
      close()
      if (resolution.kind === "copy") void copy(resolution.value)
      else openLink(resolution.href)
      return
    }
    if (value.startsWith("group:")) {
      const id = value.slice(6)
      close()
      document.getElementById(`group-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
      return
    }
    switch (value) {
      case "export-board":
        actions.exportBoard()
        close()
        return
      case "add-link":
        return later(() => actions.openTile({ kind: "link", groupId: groups[0]?.id }))
      case "add-folder":
        return later(() => actions.openTile({ kind: "folder", groupId: groups[0]?.id }))
      case "add-links":
        return later(() => actions.openBulkAdd())
      case "new-group":
        return later(() => actions.openGroup({}))
      case "settings":
        return later(() => actions.openSettings())
      case "help":
        return later(() => actions.openHelp())
      case "import-board":
        return later(() => actions.openSettings("data"))
      case "reset-board":
        return later(() => resetAll())
      case "check-updates":
        return later(() => actions.openSettings("about", true))
    }
  }

  // Global shortcuts belong to the palette: Ctrl/Cmd+K and Ctrl/Cmd+F toggle
  // it, and a printable key typed outside any field opens it with that key.
  useEffect(() => {
    function openWith(value: string) {
      captureDialogReturnFocus("palette")
      latest.current.onQueryChange(value)
      latest.current.onOpenChange(true)
    }

    function onKeydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return
      if (event.metaKey || event.ctrlKey) {
        if (event.altKey) return
        const key = event.key.toLowerCase()
        if (key !== "k" && key !== "f") return
        if (latest.current.open) {
          event.preventDefault()
          latest.current.onOpenChange(false)
          return
        }
        // Any other popup or dialog (e.g. Settings) owns the shortcut,
        // so never stack over it.
        if (popupOpen()) return
        event.preventDefault()
        openWith("")
        return
      }
      if (event.altKey) return
      if (popupOpen()) return
      if (typing(event.target)) return
      if (event.key.length !== 1) return
      if (event.key === " ") return
      event.preventDefault()
      openWith(event.key === "/" ? "" : event.key)
    }

    window.addEventListener("keydown", onKeydown)
    return () => window.removeEventListener("keydown", onKeydown)
  }, [])

  const resolvedFinalFocus = useMemo(() => finalFocus ?? dialogFinalFocus("palette"), [finalFocus])

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        // The first Escape clears the query; the next one closes.
        if (!next && details.reason === "escape-key" && latest.current.query) {
          details.cancel()
          onQueryChange("")
          return
        }
        onOpenChange(next)
      }}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen || !pending.current) return
        const action = pending.current
        pending.current = null
        action()
      }}
    >
      <DialogContent
        showCloseButton={false}
        initialFocus={() => document.getElementById("tiles-palette-input")}
        finalFocus={resolvedFinalFocus}
        className="top-[12dvh] w-[min(620px,calc(100vw-24px))] max-w-none translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <Command
          shouldFilter={false}
          value={selected}
          onValueChange={setSelected}
          className="rounded-none! bg-transparent p-0"
        >
          <div className="flex items-center gap-2.5 border-b px-4 py-3">
            <SearchIcon aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
            <PaletteSearchInput
              id="tiles-palette-input"
              aria-label="Search tiles, the web, or run a command"
              placeholder="Search tiles, the web, or run a command"
              value={query}
              onValueChange={onQueryChange}
              groups={groupNames}
              hosts={hosts}
              folders={folders}
              syncKey={request?.nonce}
            />
            <Kbd aria-hidden="true">esc</Kbd>
          </div>
          <CommandList className="max-h-[min(420px,60vh)] p-1.5">
            <CommandEmpty>No results.</CommandEmpty>
            {sections.map((section, index) => (
              <Fragment key={section.heading}>
                {index > 0 ? <CommandSeparator /> : null}
                <CommandGroup heading={section.heading}>
                  {section.rows.map((row) => (
                    <CommandItem key={row.value} value={row.value} onSelect={run} className="[&>svg]:hidden">
                      <span className="grid w-4 flex-none place-items-center text-muted-foreground">
                        {row.icon}
                      </span>
                      <span className="truncate">{row.label}</span>
                      {row.meta ? (
                        <span className="command-meta ml-auto truncate font-mono text-xs text-muted-foreground">
                          {row.meta}
                        </span>
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </Fragment>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
