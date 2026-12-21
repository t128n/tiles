import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import FeedApp from "./FeedApp"

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <FeedApp />
  </StrictMode>,
)
