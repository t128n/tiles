import { useState } from "react"
import { FolderIcon, PlusIcon, XIcon } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { findFolder } from "@/lib/board"
import { useAppActions, useBoardStore } from "@/lib/context"
import { useStore } from "@/lib/useStore"
import { FolderLinkRow } from "./FolderLinkRow"
import { SortableList } from "./Sortable"
import { cellLinkClass, cellNameClass, cellPicClass } from "./cell"

interface FolderPopoverProps {
  folderId: string
  groupId: string
}

export function FolderPopover({ folderId, groupId }: FolderPopoverProps) {
  const store = useStore(useBoardStore())
  const actions = useAppActions()
  const [open, setOpen] = useState(false)

  const folder = findFolder(store.board.groups, folderId)
  if (!folder) return null
  const ids = folder.links.map((link) => link.id)
  const count = `${folder.links.length} ${folder.links.length === 1 ? "link" : "links"}`

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn("cell-link", cellLinkClass)}>
        <span
          className={cn(cellPicClass, "folder-pic bg-muted text-muted-foreground")}
          aria-hidden="true"
        >
          <FolderIcon className="size-[26px]" />
        </span>
        <span className={cellNameClass}>
          <span className="sr-only">Open folder</span> {folder.title}
        </span>
      </PopoverTrigger>

      <PopoverContent
        className="folder-popover w-[min(360px,calc(100vw-24px))] gap-2 p-3"
        side="bottom"
        align="start"
        sideOffset={8}
      >
        <div className="flex items-center gap-2 px-0.5 pt-0.5 pb-1.5">
          <PopoverTitle className="folder-title m-0 text-base font-medium">
            {folder.title}
          </PopoverTitle>
          <PopoverDescription className="folder-count m-0 font-mono text-[11px] whitespace-nowrap">
            {count}
          </PopoverDescription>
          <Button
            variant="ghost"
            size="icon-sm"
            className="folder-close ms-auto"
            aria-label="Close folder"
            onClick={() => setOpen(false)}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>

        {folder.links.length === 0 ? (
          <p className="folder-empty m-0 px-2 py-3 text-center text-sm text-muted-foreground">
            This folder is empty.
          </p>
        ) : (
          <SortableList
            ids={ids}
            onValueChange={(next) => store.reorderFolderLinks(folderId, next)}
            label={(id) => folder.links.find((link) => link.id === id)?.title ?? "link"}
            className="folder-links flex max-h-[min(52vh,420px)] flex-col gap-0.5 overflow-y-auto overscroll-contain"
            aria-label={`Links in ${folder.title}`}
          >
            {ids.map((id, index) => (
              <FolderLinkRow
                key={id}
                folderId={folderId}
                linkId={id}
                groupId={groupId}
                index={index}
              />
            ))}
          </SortableList>
        )}

        <div className="folder-footer flex border-t pt-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="text-button"
            onClick={() => actions.openTile({ kind: "link", groupId, folderId })}
          >
            <PlusIcon aria-hidden="true" />
            Add link
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
