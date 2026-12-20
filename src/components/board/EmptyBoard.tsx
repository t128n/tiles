import { PlusIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { useAppActions } from "@/lib/context"
import { TilesMark } from "@/components/TilesMark"

/** The landing for a board with no groups: left-aligned, ink and paper only. */
export function EmptyBoard() {
  const actions = useAppActions()
  return (
    <Empty className="empty-board items-start justify-start gap-3.5 p-0 pt-1.5 text-start">
      <EmptyMedia
        className="empty-mark mb-0 size-14"
        role="img"
        aria-label="A grid of pixels in ink and paper"
      >
        <TilesMark />
      </EmptyMedia>
      <EmptyHeader className="max-w-none items-start gap-3.5">
        <p className="empty-kicker m-0 font-mono text-[11px] leading-normal tracking-[0.02em] text-muted-foreground uppercase">
          Local-first start page
        </p>
        <EmptyTitle className="text-[clamp(26px,3.4vw,34px)] leading-[1.12] font-medium" role="heading" aria-level={2}>
          Your start page is empty
        </EmptyTitle>
        <EmptyDescription className="empty-lede max-w-[38ch] text-base leading-relaxed">
          Pin a link to get started, or make a group first. Everything stays in this
          browser.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="empty-actions max-w-none flex-row flex-wrap items-center justify-start gap-3.5">
        <Button onClick={() => actions.openTile({ kind: "link" })}>
          <PlusIcon aria-hidden="true" />
          Add your first link
        </Button>
        <Button variant="link" className="px-0" onClick={() => actions.openGroup({})}>
          Create a group
        </Button>
      </EmptyContent>
    </Empty>
  )
}
