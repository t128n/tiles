import type { BoardStore } from "./board.store"
import { registerTilesTools } from "./webmcp"

export function installWebMcp(store: BoardStore) {
  return registerTilesTools(store)
}
