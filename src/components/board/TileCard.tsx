import {
  EllipsisIcon,
  GripVerticalIcon,
  LinkIcon,
  MoveRightIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react"
import { cn } from "cn"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAppActions, useBoardStore, useSettingsStore } from "@/lib/context"
import { useStore } from "@/lib/useStore"
import { tileAccessibleLabel } from "@/lib/tileLabel"
import { FolderPopover } from "./FolderPopover"
import { SiteIcon } from "./SiteIcon"
import { SortableHandle, SortableItem } from "./Sortable"
import {
  cellLinkClass,
  cellNameClass,
  cellPicClass,
  cellToolsClass,
  menuTriggerClass,
} from "./cell"

interface TileCardProps {
  tileId: string
  groupId: string
  index: number
}

export function TileCard({ tileId, groupId, index }: TileCardProps) {
  const store = useStore(useBoardStore())
  const settings = useStore(useSettingsStore())
  const actions = useAppActions()

  const group = store.board.groups.find((entry) => entry.id === groupId)
  const tile = group?.tiles.find((entry) => entry.id === tileId)
  if (!tile || !group) return null

  const tileLabel = tileAccessibleLabel(tile, group.title, group.tiles)
  const targetGroups = store.board.groups.filter((entry) => entry.id !== groupId)
  const newTab = settings.value.openLinksInNewTab

  function deleteTile() {
    if (!tile) return
    const isFolder = tile.kind === "folder"
    const count = isFolder ? tile.links.length : 0
    const title = tile.title
    actions.confirm({
      title: `Delete “${title}”?`,
      description: isFolder
        ? `This deletes the folder and its ${count} ${count === 1 ? "link" : "links"}.`
        : "This removes the link from your start page.",
      confirmLabel: `Delete ${title}`,
      agentConfirm: isFolder
        ? `Deletes the folder "${title}" and its ${count} ${count === 1 ? "link" : "links"}`
        : `Deletes the link "${title}"`,
      onConfirm: () => store.removeTile(groupId, tileId),
    })
  }

  return (
    <SortableItem
      id={tile.id}
      index={index}
      label={tileLabel}
      className="cell group/cell relative grid min-w-0 content-start"
    >
      {tile.kind === "link" ? (
        <a
          className={cn("cell-link", cellLinkClass)}
          href={tile.url}
          target={newTab ? "_blank" : undefined}
          rel={newTab ? "noreferrer" : undefined}
        >
          <span className={cellPicClass}>
            <SiteIcon url={tile.url} title={tile.title} size={72} />
          </span>
          <span className={cellNameClass}>
            <span className="sr-only">Open</span> {tile.title}
          </span>
        </a>
      ) : (
        <FolderPopover folderId={tile.id} groupId={groupId} />
      )}

      <div
        className={cn(
          "cell-tools absolute top-0.5 right-0.5 z-[2] flex items-center gap-0.5",
          cellToolsClass,
        )}
      >
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn("cell-menu", menuTriggerClass)}
            aria-label={`Actions for ${tileLabel}`}
          >
            <EllipsisIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-auto min-w-48">
            <DropdownMenuItem
              onClick={() =>
                actions.openTile({ kind: tile.kind, groupId, tileId: tile.id })
              }
            >
              <PencilIcon aria-hidden="true" />
              Edit {tile.kind}…
            </DropdownMenuItem>
            {tile.kind === "folder" ? (
              <DropdownMenuItem
                onClick={() =>
                  actions.openTile({ kind: "link", groupId, folderId: tileId })
                }
              >
                <LinkIcon aria-hidden="true" />
                Add link…
              </DropdownMenuItem>
            ) : null}
            {targetGroups.length > 0 ? (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <MoveRightIcon aria-hidden="true" />
                  Move to group
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {targetGroups.map((target) => (
                    <DropdownMenuItem
                      key={target.id}
                      onClick={() => store.moveTile(groupId, tileId, target.id)}
                    >
                      Move to {target.title}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={deleteTile}>
              <Trash2Icon aria-hidden="true" />
              Delete {tile.kind}…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <SortableHandle label={`Reorder ${tileLabel}`} className="cell-grip">
          <GripVerticalIcon aria-hidden="true" />
        </SortableHandle>
      </div>
    </SortableItem>
  )
}
