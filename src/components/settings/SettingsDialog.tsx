import { useEffect, useRef, useState, type RefObject } from "react"
import {
  DatabaseIcon,
  InfoIcon,
  PaletteIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { DialogClose } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  isSettingsSectionId,
  type SettingsSectionId,
} from "../../lib/deeplink"
import {
  useAppActions,
  useSettingsStore,
  type SettingsRequest,
} from "../../lib/context"
import type { DialogFinalFocus } from "../../lib/dialogFocus"
import type { PwaStore } from "../../lib/pwa.store"
import type { UpdatesStore } from "../../lib/updates.store"
import { AboutSection } from "./AboutSection"
import { AiSection } from "./AiSection"
import { AppearanceSection } from "./AppearanceSection"
import { DataSection } from "./DataSection"
import { GeneralSection, useOwnerDraft } from "./GeneralSection"
import {
  PanelDialog,
  PanelFooter,
  PanelNav,
  PanelNavGroup,
  PanelNavItem,
  PanelPane,
} from "./panel"

export interface SettingsDialogProps {
  open: boolean
  /** `section` is the section showing when the dialog opens or closes. */
  onOpenChange: (open: boolean, section: string) => void
  /** The reader picked another section while the dialog is open. */
  onSectionChange?: (section: string) => void
  finalFocus?: DialogFinalFocus
  pwa: PwaStore
  updates: UpdatesStore
  /** Selects a section on open; `forceCheck` makes About bypass the throttle. */
  request?: SettingsRequest | null
}

interface SectionDef {
  id: SettingsSectionId
  label: string
  group: "Options" | "System"
  icon: LucideIcon
  terms: string[]
}

const SECTIONS: SectionDef[] = [
  {
    id: "general",
    label: "General",
    group: "Options",
    icon: SlidersHorizontalIcon,
    terms: [
      "general",
      "search engine",
      "google",
      "duckduckgo",
      "brave",
      "links",
      "new tab",
      "github",
      "owners",
      "users",
      "organisations",
    ],
  },
  {
    id: "appearance",
    label: "Appearance",
    group: "Options",
    icon: PaletteIcon,
    terms: [
      "appearance",
      "theme",
      "palette",
      "color",
      "colour",
      "preset",
      "custom",
      "light",
      "dark",
      "system",
    ],
  },
  {
    id: "ai",
    label: "AI",
    group: "Options",
    icon: SparklesIcon,
    terms: [
      "ai",
      "tldr",
      "summary",
      "prompt",
      "provider",
      "duck.ai",
      "chatgpt",
      "claude",
      "gemini",
      "mistral",
      "perplexity",
      "grok",
      "copilot",
      "deep link",
      "knap",
      "template",
      "variables",
    ],
  },
  {
    id: "data",
    label: "Data",
    group: "Options",
    icon: DatabaseIcon,
    terms: ["data", "export", "import", "backup", "restore", "markdown", "md"],
  },
  {
    id: "about",
    label: "About",
    group: "System",
    icon: InfoIcon,
    terms: ["about", "version", "update", "offline", "cache", "service worker"],
  },
]

export function SettingsDialog({
  open,
  onOpenChange,
  onSectionChange,
  finalFocus,
  pwa,
  updates,
  request = null,
}: SettingsDialogProps) {
  const [active, setActive] = useState<SettingsSectionId>("general")
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (request?.section && isSettingsSectionId(request.section)) {
      setActive(request.section)
    }
  }, [request])

  return (
    <PanelDialog
      open={open}
      onOpenChange={(next) => onOpenChange(next, active)}
      initialFocus={searchRef}
      finalFocus={finalFocus}
    >
      {/* The body mounts per open, so search, import and drafts start fresh. */}
      <SettingsBody
        active={active}
        searchRef={searchRef}
        onChoose={(section) => {
          setActive(section)
          onSectionChange?.(section)
        }}
        onClose={() => onOpenChange(false, active)}
        pwa={pwa}
        updates={updates}
        request={request}
      />
    </PanelDialog>
  )
}

function SettingsBody({
  active,
  searchRef,
  onChoose,
  onClose,
  pwa,
  updates,
  request,
}: {
  active: SettingsSectionId
  searchRef: RefObject<HTMLInputElement | null>
  onChoose: (section: SettingsSectionId) => void
  onClose: () => void
  pwa: PwaStore
  updates: UpdatesStore
  request: SettingsRequest | null
}) {
  const settings = useSettingsStore()
  const actions = useAppActions()
  const [search, setSearch] = useState("")
  const owners = useOwnerDraft()
  const paneRef = useRef<HTMLDivElement>(null)
  const checkedThisOpen = useRef(false)

  const query = search.trim().toLowerCase()
  const visible = SECTIONS.filter(
    (section) => !query || section.terms.some((term) => term.includes(query)),
  )
  const current = visible.find((section) => section.id === active) ?? visible[0] ?? null
  const currentId = current?.id

  const show = (...terms: string[]) =>
    !query || terms.some((term) => term.includes(query))

  useEffect(() => {
    if (currentId && paneRef.current) paneRef.current.scrollTop = 0
  }, [currentId])

  useEffect(() => {
    if (currentId === "about" && !checkedThisOpen.current) {
      checkedThisOpen.current = true
      void updates.check({ force: request?.forceCheck === true })
    }
  }, [currentId, updates, request])

  function resetSettings() {
    actions.confirm({
      title: "Reset settings to defaults?",
      description:
        "This replaces your theme, search engine, GitHub owners, AI provider, custom URL and prompts with the defaults. You can undo this for 10 seconds.",
      confirmLabel: "Reset to defaults",
      agentConfirm: "Resets all settings to the defaults",
      onConfirm: () => {
        settings.reset()
        owners.setOwnerInput("")
        owners.setOwnerError(null)
        onClose()
      },
    })
  }

  const navItem = (section: SectionDef) => {
    const Icon = section.icon
    return (
      <PanelNavItem
        key={section.id}
        current={current?.id === section.id}
        onClick={() => onChoose(section.id)}
      >
        <Icon aria-hidden="true" />
        {section.label}
      </PanelNavItem>
    )
  }
  const options = visible.filter((section) => section.group === "Options")
  const system = visible.filter((section) => section.group === "System")

  return (
    <>
      <PanelNav
        title="Settings"
        label="Settings sections"
        header={
          <div className="settings-search relative flex items-center">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
            />
            <Input
              id="settings-search"
              ref={searchRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              type="text"
              autoComplete="off"
              spellCheck={false}
              aria-label="Search settings"
              placeholder="Search settings…"
              className="pl-7.5 text-[13px] md:text-[13px]"
            />
          </div>
        }
      >
        {options.length > 0 && <PanelNavGroup>Options</PanelNavGroup>}
        {options.map(navItem)}
        {system.length > 0 && <PanelNavGroup>System</PanelNavGroup>}
        {system.map(navItem)}
      </PanelNav>

      <PanelPane
        title={current?.label ?? "Settings"}
        closeLabel="Close settings"
        paneRef={paneRef}
        footer={
          <PanelFooter>
            <Button variant="ghost" onClick={resetSettings}>
              Reset to defaults
            </Button>
            <DialogClose render={<Button variant="ghost" />}>Done</DialogClose>
          </PanelFooter>
        }
      >
        {!current ? (
          <p className="panel-empty px-2 py-10 text-center text-[13px] text-muted-foreground">
            No settings match “{search.trim()}”.
          </p>
        ) : current.id === "general" ? (
          <GeneralSection
            show={show}
            ownerInput={owners.ownerInput}
            onOwnerInput={owners.setOwnerInput}
            ownerError={owners.ownerError}
            onOwnerError={owners.setOwnerError}
          />
        ) : current.id === "appearance" ? (
          <AppearanceSection show={show} />
        ) : current.id === "ai" ? (
          <AiSection show={show} />
        ) : current.id === "data" ? (
          <DataSection show={show} onReplaced={onClose} />
        ) : (
          <AboutSection show={show} pwa={pwa} updates={updates} />
        )}
      </PanelPane>
    </>
  )
}
