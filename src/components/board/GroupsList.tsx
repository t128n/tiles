import { useBoardStore } from "@/lib/context"
import { useStore } from "@/lib/useStore"
import { GroupSection } from "./GroupSection"
import { SortableList } from "./Sortable"

export function GroupsList() {
  const store = useStore(useBoardStore())
  const groups = store.board.groups
  const ids = groups.map((group) => group.id)
  return (
    <SortableList
      ids={ids}
      onValueChange={(next) => store.reorderGroups(next)}
      label={(id) => groups.find((group) => group.id === id)?.title ?? "group"}
      className="groups flex flex-col gap-[34px]"
      aria-label="Groups"
    >
      {ids.map((id, index) => (
        <GroupSection key={id} groupId={id} index={index} />
      ))}
    </SortableList>
  )
}
