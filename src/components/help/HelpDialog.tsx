import { Fragment, useEffect, useRef, useState } from "react"
import {
  BookOpenIcon,
  BotIcon,
  DatabaseIcon,
  KeyboardIcon,
  MonitorIcon,
  type LucideIcon,
} from "lucide-react"

import { isHelpTopicId, type HelpTopicId } from "../../lib/deeplink"
import type { HelpRequest } from "../../lib/context"
import type { DialogFinalFocus } from "../../lib/dialogFocus"
import { HELP_DOCS } from "../../lib/help"
import {
  PanelDialog,
  PanelNav,
  PanelNavGroup,
  PanelNavItem,
  PanelPane,
} from "../settings/panel"
import { PromptList } from "./PromptList"

export interface HelpDialogProps {
  open: boolean
  /** `topic` is the topic showing when the dialog opens or closes. */
  onOpenChange: (open: boolean, topic: string) => void
  /** The reader picked another topic while the dialog is open. */
  onTopicChange?: (topic: HelpTopicId) => void
  finalFocus?: DialogFinalFocus
  /** Selects a topic on open. */
  request?: HelpRequest | null
}

const TOPICS = [
  ...HELP_DOCS.map((doc) => ({ id: doc.id, title: doc.title, html: doc.html })),
  { id: "prompts", title: "Agent prompts", html: "" },
]

const NAV: { group: string; items: { id: HelpTopicId; label: string; icon: LucideIcon }[] }[] = [
  {
    group: "Guide",
    items: [
      { id: "getting-started", label: "Getting started", icon: BookOpenIcon },
      { id: "browser-setup", label: "Browser setup", icon: MonitorIcon },
      { id: "keyboard", label: "Keyboard", icon: KeyboardIcon },
      { id: "your-data", label: "Your data", icon: DatabaseIcon },
    ],
  },
  {
    group: "For agents",
    items: [{ id: "prompts", label: "Agent prompts", icon: BotIcon }],
  },
]

/** Prose from the build-time compiled docs/user/*.md; trusted, never user input. */
const PROSE = [
  "help-doc text-[13px] leading-relaxed text-foreground",
  "[&>:first-child]:mt-0 [&>:last-child]:mb-0",
  "[&_h2]:mt-5.5 [&_h2]:mb-2 [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:tracking-tight",
  "[&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-[13px] [&_h3]:font-semibold",
  "[&_p]:mb-3 [&_ul]:mb-3 [&_ol]:mb-3",
  "[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:ps-5 [&_ol]:ps-5",
  "[&_li]:mb-1 [&_li>p]:m-0",
  "[&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_a:hover]:text-muted-foreground",
  "[&_strong]:font-semibold",
  "[&_code]:rounded-sm [&_code]:border [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-px [&_code]:font-mono [&_code]:text-[11px] [&_code]:wrap-anywhere",
  "[&_kbd]:rounded-sm [&_kbd]:border [&_kbd]:bg-muted [&_kbd]:px-1.5 [&_kbd]:py-px [&_kbd]:font-mono [&_kbd]:text-[11px]",
  "[&_pre]:mb-3 [&_pre]:overflow-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:bg-muted [&_pre]:p-2.5",
  "[&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_blockquote]:mb-3 [&_blockquote]:border-s-2 [&_blockquote]:ps-3 [&_blockquote]:text-muted-foreground",
  "[&_table]:mb-3.5 [&_table]:w-full [&_table]:border-collapse [&_table]:text-[13px]",
  "[&_th]:border-b [&_td]:border-b [&_th]:py-1.5 [&_td]:py-1.5 [&_th]:pe-3 [&_td]:pe-3 [&_th]:text-start [&_td]:text-start [&_th]:align-top [&_td]:align-top",
  "[&_th]:text-[11px] [&_th]:font-semibold [&_th]:tracking-wider [&_th]:text-muted-foreground [&_th]:uppercase",
  "[&_tr:last-child_td]:border-b-0",
].join(" ")

export function HelpDialog({
  open,
  onOpenChange,
  onTopicChange,
  finalFocus,
  request = null,
}: HelpDialogProps) {
  const [active, setActive] = useState<HelpTopicId>("getting-started")
  const paneRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (request && isHelpTopicId(request.topic)) setActive(request.topic)
  }, [request])

  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = 0
  }, [active, open])

  const current = TOPICS.find((topic) => topic.id === active) ?? TOPICS[0]

  return (
    <PanelDialog
      open={open}
      onOpenChange={(next) => onOpenChange(next, active)}
      finalFocus={finalFocus}
    >
      <PanelNav title="Help" label="Help topics">
        {NAV.map((section) => (
          <Fragment key={section.group}>
            <PanelNavGroup>{section.group}</PanelNavGroup>
            {section.items.map(({ id, label, icon: Icon }) => (
              <PanelNavItem
                key={id}
                current={active === id}
                onClick={() => {
                  setActive(id)
                  onTopicChange?.(id)
                }}
              >
                <Icon aria-hidden="true" />
                {label}
              </PanelNavItem>
            ))}
          </Fragment>
        ))}
      </PanelNav>

      <PanelPane title={current.title} closeLabel="Close help" paneRef={paneRef}>
        {active === "prompts" ? (
          <>
            <p className="help-lede m-0 text-[13px] leading-snug text-muted-foreground">
              Copy the prompt into an agent session. It reads your local browser
              history with shell commands and ends with a tiles Markdown board
              that you paste into Add links yourself.
            </p>
            <PromptList />
          </>
        ) : (
          <article
            className={PROSE}
            dangerouslySetInnerHTML={{ __html: current.html }}
          />
        )}
      </PanelPane>
    </PanelDialog>
  )
}
