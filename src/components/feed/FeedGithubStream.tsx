import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { githubVariables } from "@/lib/ai"
import { useSettingsStore } from "@/lib/context"
import type { FeedData } from "@/lib/feedData"
import { formatStars, summarizeGithubErrors } from "@/lib/feedMeta"
import { collapseSameDayReleases, githubRowMeta } from "@/lib/feedRow"
import type { GithubItem } from "@/lib/github"
import { useStore } from "@/lib/useStore"
import { AiLink } from "./AiLink"
import { FeedRefresh } from "./FeedRefresh"
import { FeedSkeletonRows } from "./FeedSkeletonRows"
import {
  rowMetaClass,
  rowPicClass,
  rowRetryClass,
  rowTitleClass,
  rowWaitClass,
  streamClass,
  streamHeadClass,
  streamLabelClass,
} from "./feedClasses"
import { VirtualRows } from "./VirtualRows"

interface FeedGithubStreamProps {
  feed: FeedData
}

const SEP = (
  <span className="row-sep text-xs" aria-hidden="true">
    ·
  </span>
)

function RowPic({ item }: { item: GithubItem }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <img
      className={rowPicClass}
      src={`https://github.com/${item.owner}.png?size=144`}
      alt=""
      width={72}
      height={72}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

export function FeedGithubStream({ feed }: FeedGithubStreamProps) {
  const settings = useStore(useSettingsStore())
  const items = collapseSameDayReleases(feed.githubItems)
  const loading = feed.githubStatus === "loading"
  const target = feed.newTab ? "_blank" : undefined
  const rel = feed.newTab ? "noreferrer" : undefined

  // A failed refresh is announced once at the column head, above any stale
  // rows, instead of one generic sentence per owner buried at the end.
  const errorText =
    summarizeGithubErrors(feed.githubErrors) ||
    (feed.githubStatus === "error" ? "Couldn’t load GitHub." : "")

  const [section, setSection] = useState<HTMLElement | null>(null)
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null)
  const itemCount = feed.githubItems.length
  const extending = feed.githubExtending

  // Re-armed whenever the item count changes: a fresh observer reports the
  // sentinel's current intersection immediately, so extension keeps chaining
  // while the sentinel stays near the viewport instead of stalling after a
  // tranche that added only a few rows.
  useEffect(() => {
    if (!sentinel || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void feed.loadMoreGithub()
      },
      { rootMargin: "400px" },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [feed, sentinel, itemCount, extending])

  function templateFor(item: GithubItem): string {
    return item.kind === "release"
      ? settings.value.aiPrompts.release
      : settings.value.aiPrompts.repo
  }

  return (
    <section ref={setSection} className={streamClass} aria-label="GitHub" aria-busy={loading}>
      {items.length > 0 && (
        <a
          className="skip-link sr-only text-sm leading-[18px] text-foreground focus-visible:not-sr-only focus-visible:mb-2"
          href="#github-results-end"
        >
          Skip GitHub results
        </a>
      )}
      <div className={streamHeadClass}>
        <h2 className={streamLabelClass}>GitHub</h2>
        <FeedRefresh
          label="Refresh GitHub"
          loading={loading}
          onClick={() => void feed.refreshGithub()}
        />
      </div>

      {errorText && (
        <p className={rowWaitClass} role="status">
          {errorText}{" "}
          <Button
            variant="link"
            className={rowRetryClass}
            disabled={loading}
            onClick={() => void feed.refreshGithub()}
          >
            Try again
          </Button>
        </p>
      )}

      {feed.owners.length === 0 ? (
        <p className={rowWaitClass}>
          No GitHub accounts yet. Add one in <SettingsLink />.
        </p>
      ) : items.length > 0 ? (
        <VirtualRows
          items={items}
          getKey={(item) => item.id}
          scrollElement={section}
          renderRow={(item) => {
            const meta = githubRowMeta(item)
            const stars = feed.starsFor(item)
            return (
              <>
                <div className="row-text min-w-0">
                  <a className={rowTitleClass} href={item.url} target={target} rel={rel}>
                    {/* The repository is the headline; the release name sits in the meta line. */}
                    {`${item.owner}/${item.repo}`}
                  </a>
                  <p className={rowMetaClass}>
                    {meta.label && (
                      <>
                        <span className="row-repo max-w-[24ch] truncate">{meta.label}</span>
                        {SEP}
                      </>
                    )}
                    <span>{meta.age}</span>
                    {stars > 0 && (
                      <>
                        {SEP}
                        <span className="row-stars tabular-nums" aria-label={`${stars} stars`}>
                          ★ {formatStars(stars)}
                        </span>
                      </>
                    )}
                    <span className="row-ai inline-flex items-baseline gap-1">
                      <AiLink template={templateFor(item)} variables={githubVariables(item)} />
                    </span>
                  </p>
                </div>
                <RowPic item={item} />
              </>
            )
          }}
        />
      ) : loading ? (
        <FeedSkeletonRows />
      ) : feed.githubStatus === "ready" &&
        feed.githubErrors.length === 0 &&
        !feed.githubHasMore ? (
        <p className={rowWaitClass}>
          Nothing recent. Follow an account in <SettingsLink />.
        </p>
      ) : null}

      {extending && (
        <p className={rowWaitClass} role="status">
          Loading more…
        </p>
      )}

      {feed.githubHasMore && (
        <div ref={setSentinel} className="stream-sentinel h-px" aria-hidden="true" />
      )}

      {items.length > 0 && (
        <div
          id="github-results-end"
          className="stream-end h-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          tabIndex={-1}
        />
      )}
    </section>
  )
}

/**
 * Settings → General on the dashboard. The deeplink opens the dialog in place
 * there, and leads the feed-only app (which has no settings) to the dashboard.
 */
function SettingsLink() {
  return (
    <a className="text-foreground underline underline-offset-2" href={`${import.meta.env.BASE_URL}#/settings/general`}>
      Settings → General
    </a>
  )
}
