import {
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  FolderPlusIcon,
  GripVerticalIcon,
  LinkIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { countGroupTiles } from "@/lib/board"
import { useAppActions, useBoardStore } from "@/lib/context"
import { useStore } from "@/lib/useStore"
import { SortableHandle, SortableItem, SortableList } from "./Sortable"
import { TileCard } from "./TileCard"
import { groupToolsClass, menuTriggerClass } from "./cell"

interface GroupSectionProps {
  groupId: string
  index: number
}

export function GroupSection({ groupId, index }: GroupSectionProps) {
  const store = useStore(useBoardStore())
  const actions = useAppActions()

  const groups = store.board.groups
  const group = groups.find((entry) => entry.id === groupId)
  if (!group) return null
  const isFirst = index <= 0
  const isLast = index >= groups.length - 1
  const tileIds = group.tiles.map((tile) => tile.id)

  function deleteGroup() {
    if (!group) return
    const count = countGroupTiles(group)
    const title = group.title
    actions.confirm({
      title: `Delete “${title}”?`,
      description:
        count === 0
          ? "This removes the empty group."
          : `This deletes the group and its ${count} ${count === 1 ? "tile" : "tiles"}.`,
      confirmLabel: `Delete ${title}`,
      agentConfirm: `Deletes the group "${title}" and its ${count} ${count === 1 ? "tile" : "tiles"}`,
      onConfirm: () => store.removeGroup(groupId),
    })
  }

  return (
    <SortableItem
      id={group.id}
      index={index}
      label={group.title}
      elementId={`group-${group.id}`}
      className="grp group/grp flex min-w-0 flex-col gap-[11px]"
    >
      <div className="grp-head relative flex min-h-3.5 items-center gap-1.5">
        <h2 className="grp-title m-0 min-w-0 truncate text-[11px] leading-3.5 font-normal tracking-[0.05em] text-muted-foreground uppercase">
          {group.title}
        </h2>

        <div className={cn("grp-tools ml-auto flex items-center gap-0.5", groupToolsClass)}>
          <SortableHandle label={`Reorder group ${group.title}`} className="grp-grip">
            <GripVerticalIcon aria-hidden="true" />
          </SortableHandle>

          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn("grp-menu", menuTriggerClass)}
              aria-label={`Actions for ${group.title}`}
            >
              <EllipsisIcon aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-auto min-w-48">
              <DropdownMenuItem onClick={() => actions.openTile({ kind: "link", groupId })}>
                <LinkIcon aria-hidden="true" />
                Add link
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.openTile({ kind: "folder", groupId })}>
                <FolderPlusIcon aria-hidden="true" />
                Add folder
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={isFirst}
                onClick={() => store.moveGroup(groupId, "up")}
              >
                <ArrowUpIcon aria-hidden="true" />
                Move up
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={isLast}
                onClick={() => store.moveGroup(groupId, "down")}
              >
                <ArrowDownIcon aria-hidden="true" />
                Move down
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => actions.openGroup({ groupId })}>
                <PencilIcon aria-hidden="true" />
                Rename group
              </DropdownMenuItem>
              <DropdownMenuItem onClick={deleteGroup}>
                <Trash2Icon aria-hidden="true" />
                Delete group…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <SortableList
        ids={tileIds}
        onValueChange={(ids) => store.reorderTiles(groupId, ids)}
        label={(id) => group.tiles.find((tile) => tile.id === id)?.title ?? "tile"}
        className="cell-grid grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] items-start gap-x-3 gap-y-[18px]"
        aria-label={`Tiles in ${group.title}`}
      >
        {tileIds.map((id, tileIndex) => (
          <TileCard key={id} tileId={id} groupId={groupId} index={tileIndex} />
        ))}
        <div className="add-cell grid justify-items-start" role="listitem">
          <Button
            variant="ghost"
            className="add-link size-[72px] rounded-sm border border-dashed border-border bg-transparent p-0 text-[#ff6600] hover:border-muted-foreground hover:bg-transparent dark:hover:bg-transparent [&_svg:not([class*='size-'])]:size-5"
            aria-label={`Add link to ${group.title}`}
            onClick={() => actions.openTile({ kind: "link", groupId })}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </div>
      </SortableList>
    </SortableItem>
  )
}
