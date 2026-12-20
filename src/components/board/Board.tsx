import { useBoardStore } from "@/lib/context"
import { useStore } from "@/lib/useStore"
import { EmptyBoard } from "./EmptyBoard"
import { GroupsList } from "./GroupsList"
import { Recovery } from "./Recovery"

/**
 * The first workspace column. Recovery replaces the whole page in the old app;
 * the shell may render `<Recovery />` itself, otherwise this shows it in place.
 */
export function Board() {
  const store = useStore(useBoardStore())
  if (store.loadError) return <Recovery />
  return store.board.groups.length === 0 ? <EmptyBoard /> : <GroupsList />
}
