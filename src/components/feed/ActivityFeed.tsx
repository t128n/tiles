import { useEffect } from "react"
import { useSettingsStore } from "@/lib/context"
import { useFeedData } from "@/lib/feedData"
import { useStore } from "@/lib/useStore"
import { FeedGithubStream } from "./FeedGithubStream"
import { FeedHnStream } from "./FeedHnStream"

/**
 * Renders two sibling `<section>`s (Hacker News, GitHub) with no wrapper, so
 * they are the shell's second and third grid columns. Each section scrolls
 * itself (`h-full overflow-y-auto`), so the grid cell must have a definite
 * height.
 */
export function ActivityFeed() {
  const settings = useStore(useSettingsStore())
  const feed = useFeedData(settings)

  useEffect(() => {
    feed.startHn()
    feed.startGithub()
  }, [feed])

  return (
    <>
      <FeedHnStream feed={feed} />
      <FeedGithubStream feed={feed} />
    </>
  )
}
