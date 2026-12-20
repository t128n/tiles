import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App"
import { installWebMcp } from "./lib/agent"
import { createBoardStore } from "./lib/board.store"

const store = createBoardStore()

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App store={store} />
  </StrictMode>,
)

installWebMcp(store)
