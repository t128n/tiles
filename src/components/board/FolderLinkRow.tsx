import { EllipsisIcon, GripVerticalIcon, PencilIcon, Trash2Icon } from "lucide-react"
import { cn } from "cn"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { findFolder } from "@/lib/board"
import { useAppActions, useBoardStore, useSettingsStore } from "@/lib/context"
import { useStore } from "@/lib/useStore"
import { folderLinkAccessibleLabel } from "@/lib/tileLabel"
import { hostnameOf } from "@/lib/url"
import { SiteIcon } from "./SiteIcon"
import { SortableHandle, SortableItem } from "./Sortable"

interface FolderLinkRowProps {
  folderId: string
  linkId: string
  groupId: string
  index: number
}

const rowToolClass =
  "absolute z-[2] opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 [@media(hover:none)]:opacity-100"

export function FolderLinkRow({ folderId, linkId, groupId, index }: FolderLinkRowProps) {
  const store = useStore(useBoardStore())
  const settings = useStore(useSettingsStore())
  const actions = useAppActions()

  const folder = findFolder(store.board.groups, folderId)
  const link = folder?.links.find((entry) => entry.id === linkId)
  if (!link || !folder) return null
  const linkLabel = folderLinkAccessibleLabel(link, folder.title, folder.links)
  const newTab = settings.value.openLinksInNewTab

  function removeLink() {
    if (!link || !folder) return
    const title = link.title
    const folderTitle = folder.title
    actions.confirm({
      title: `Remove “${title}”?`,
      description: `This removes the link from “${folderTitle}”.`,
      confirmLabel: `Remove ${title}`,
      agentConfirm: `Removes "${title}" from the folder "${folderTitle}"`,
      onConfirm: () => store.removeFolderLink(folderId, linkId),
    })
  }

  return (
    <SortableItem
      id={link.id}
      index={index}
      label={linkLabel}
      className="folder-link-row group/row relative flex min-h-8 items-center gap-0.5 rounded-sm hover:bg-muted focus-within:bg-muted"
    >
      <a
        className="folder-link-main flex min-w-0 flex-1 items-center gap-2 rounded-sm py-[7px] ps-[7px] pe-[54px] text-start text-sm text-foreground no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        href={link.url}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noreferrer" : undefined}
      >
        <SiteIcon url={link.url} title={link.title} size={18} />
        <span className="folder-link-title truncate">
          <span className="sr-only">Open link</span> {link.title}
        </span>
        <span
          className="folder-link-host ms-auto truncate font-mono text-[11px] text-muted-foreground"
          aria-hidden="true"
        >
          {hostnameOf(link.url)}
        </span>
      </a>

      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "folder-link-menu top-[5px] right-[27px] inline-grid size-[26px] place-items-center rounded-sm text-muted-foreground outline-none hover:bg-background hover:text-foreground data-popup-open:opacity-100 pointer-coarse:-top-1 pointer-coarse:right-[18px] pointer-coarse:size-11 [&_svg]:size-3.5",
            rowToolClass,
          )}
          aria-label={`Actions for link ${linkLabel}`}
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto min-w-48">
          <DropdownMenuItem
            onClick={() =>
              actions.openTile({ kind: "link", groupId, folderId, tileId: link.id })
            }
          >
            <PencilIcon aria-hidden="true" />
            Edit link…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={removeLink}>
            <Trash2Icon aria-hidden="true" />
            Remove link…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SortableHandle
        label={`Reorder link ${linkLabel}`}
        className={cn(
          "row-grip top-1.5 right-[3px] !m-0 pointer-coarse:-top-1 pointer-coarse:-right-[7px]",
          rowToolClass,
        )}
      >
        <GripVerticalIcon aria-hidden="true" />
      </SortableHandle>
    </SortableItem>
  )
}
