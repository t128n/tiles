import { Button } from "@/components/ui/button"
import { hnVariables } from "@/lib/ai"
import { useSettingsStore } from "@/lib/context"
import type { FeedData } from "@/lib/feedData"
import { hnRowMeta } from "@/lib/feedRow"
import { useStore } from "@/lib/useStore"
import { SiteIcon } from "@/components/board/SiteIcon"
import { AiLink } from "./AiLink"
import { FeedRefresh } from "./FeedRefresh"
import { FeedSkeletonRows } from "./FeedSkeletonRows"
import {
  rowClass,
  rowMetaClass,
  rowPicClass,
  rowRetryClass,
  rowsClass,
  rowTitleClass,
  rowWaitClass,
  streamClass,
  streamHeadClass,
  streamLabelClass,
} from "./feedClasses"

interface FeedHnStreamProps {
  feed: FeedData
}

const LIMIT = 18
const SEP = (
  <span className="row-sep text-xs" aria-hidden="true">
    ·
  </span>
)

export function FeedHnStream({ feed }: FeedHnStreamProps) {
  const settings = useStore(useSettingsStore())
  const stories = feed.stories.slice(0, LIMIT)
  const loading = feed.hnStatus === "loading"
  const target = feed.newTab ? "_blank" : undefined
  const rel = feed.newTab ? "noreferrer" : undefined

  return (
    <section className={streamClass} aria-label="Hacker News" aria-busy={loading}>
      <div className={streamHeadClass}>
        <h2 className={streamLabelClass}>Hacker News</h2>
        <FeedRefresh
          label="Refresh Hacker News"
          loading={loading}
          onClick={() => void feed.refreshHn()}
        />
      </div>

      {stories.length > 0 ? (
        <>
          {feed.hnStatus === "error" && (
            <p className={rowWaitClass} role="status">
              Couldn’t refresh Hacker News. Showing older stories.{" "}
              <Button variant="link" className={rowRetryClass} onClick={() => void feed.refreshHn()}>
                Try again
              </Button>
            </p>
          )}
          <ul className={rowsClass}>
            {stories.map((story) => {
              const meta = hnRowMeta(story)
              return (
                <li key={story.id} className={rowClass}>
                  <div className="row-text min-w-0">
                    <a className={rowTitleClass} href={story.url} target={target} rel={rel}>
                      {story.title}
                    </a>
                    <p className={rowMetaClass}>
                      <span className="row-host max-w-[20ch] truncate">{meta.host}</span>
                      {SEP}
                      <span>{meta.points}</span>
                      {SEP}
                      <a
                        className="row-link text-inherit no-underline hover:text-foreground hover:underline hover:underline-offset-2"
                        href={`https://news.ycombinator.com/item?id=${story.id}`}
                        target={target}
                        rel={rel}
                      >
                        {meta.comments}
                      </a>
                      <span className="row-ai inline-flex items-baseline gap-1">
                        <AiLink
                          template={settings.value.aiPrompts.hn}
                          variables={hnVariables(story)}
                        />
                      </span>
                    </p>
                  </div>
                  <span className={rowPicClass}>
                    <SiteIcon url={story.url} title={story.title} size={72} />
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      ) : feed.hnStatus === "error" ? (
        <p className={rowWaitClass} role="status">
          Couldn’t load Hacker News.{" "}
          <Button variant="link" className={rowRetryClass} onClick={() => void feed.refreshHn()}>
            Try again
          </Button>
        </p>
      ) : (
        <FeedSkeletonRows />
      )}
    </section>
  )
}
