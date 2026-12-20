import { useEffect, useRef } from "react"
import { DownloadIcon, TriangleAlertIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { useBoardStore } from "@/lib/context"
import { downloadText } from "@/lib/download"
import { useStore } from "@/lib/useStore"

export function Recovery() {
  const store = useStore(useBoardStore())
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  return (
    <Empty className="empty-board recovery min-h-dvh">
      <EmptyMedia
        variant="icon"
        className="empty-mark warning size-14 bg-destructive text-white"
        aria-hidden="true"
      >
        <TriangleAlertIcon className="size-6" />
      </EmptyMedia>
      <EmptyHeader>
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-medium outline-none">
          Couldn’t read your saved tiles
        </h1>
        <EmptyDescription>
          {store.loadError?.message} Your saved data has not been overwritten.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="empty-actions flex-row flex-wrap justify-center">
        <Button
          variant="outline"
          onClick={() => downloadText("tiles-unreadable.json", store.exportRaw())}
        >
          <DownloadIcon aria-hidden="true" />
          Download raw data
        </Button>
        <Button
          variant="destructive"
          data-agent-confirm="Replaces the unreadable saved data with a fresh start page"
          onClick={() => store.startFresh()}
        >
          Start fresh
        </Button>
      </EmptyContent>
    </Empty>
  )
}
