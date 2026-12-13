# ADR 0003: The GitHub feed discovers repositories directly and loads in tranches

Status: accepted · 2026-12-13 · Supersedes [0002](0002-github-tracker-uses-ungh.md)

## Context

ADR 0002 read everything from ungh.cc. Measured against the default owners
(`vercel-labs`, `anomalyco`), the funnel lost most releases and all new
repositories:

- ungh's repository list is the owner's **oldest 100** repositories
  (created-ascending, no pagination, query parameters ignored — verified).
  Any repository created after an owner's first hundred is invisible:
  vercel-labs' newest visible repository was created 2025-10-10, vercel's in
  2022. This is why newer repositories never appeared.
- Only the eight most recently pushed repositories per owner were asked for
  releases. In 30 days vercel-labs published 129 releases across 31
  repositories; the top-8 gate missed 104 of them.
- The fetched releases were then filtered to 30 days, collapsed to the newest
  per repository (`latestPerRepo`), capped at 40 items and sliced to 12 rows
  for display, so roughly 328 releases became 12 rows. Drafts could also leak
  in (`publishedAt` falls back to `createdAt`; the `draft` flag was ignored).

## Decision

- **Repository discovery** reads the direct GitHub API: two lists per owner
  (`sort=created` newest-first and `sort=pushed` newest-first,
  `per_page=100`, org endpoint then user endpoint). The lists merge and
  dedupe. When either direct list fails (network, rate limit), the ungh list
  from ADR 0002 is the fallback instead of a silently partial view, and ungh's
  error strings remain the user-facing ones. Releases still come from ungh per
  repository; a failed release request does not count as fetched, so the next
  tranche retries that repository instead of skipping it for the session.
- **Candidates** are repositories pushed or created within 30 days, ordered
  by most recent activity. Releases are fetched in **tranches of fifteen
  candidates per owner**: the first tranche renders immediately, and an
  IntersectionObserver sentinel at the column bottom fetches the next
  tranche while scrolling. Repository creations inside the window render
  from the first load.
- **No depth or count caps.** Every listed release is kept except drafts and
  prereleases — with one display rule: only the newest release per repository
  per UTC day is shown, later same-day releases are filtered out
  (`collapseSameDayReleases` in `feedRow.ts`). There is no other
  per-repository collapse and no display limit; the column scrolls.
- **Repository-first rows.** GitHub rows headline the repository
  (`owner/repo`); the release name or tag sits in the meta line.
- **Cache** `tiles:github:v2` (ten minutes) stores the whole session —
  candidates, per-owner tranche progress, items and errors — so a reload
  within the window resumes the same feed, including how far it was
  extended, with no requests. Stale-fallback and error-caching semantics from
  ADR 0002 carry over. Nothing persists between sessions beyond this cache.

## Why

- The direct API is CORS-open and offers both sort orders in two requests per
  owner; newest-first is the only way to see new repositories at all on
  owners with more than 100 repositories. The cost is the unauthenticated
  60 requests/hour/IP quota, shared with other apps behind the same NAT:
  discovery is two requests per owner per refresh, cached for ten minutes,
  and a 403 degrades to the ungh list instead of breaking the column.
  Releases stay on ungh, whose server-side cache absorbs the per-repository
  fan-out.
- Tranches keep first paint at one tranche per owner while making the feed
  effectively endless within a session: ungh ignores release pagination, so
  depth comes from more candidate repositories, each contributing its latest
  thirty releases, fetched only when the reader scrolls there.
- Keeping every non-prerelease release across days and repositories trades
  the old top-8 latest-per-repo summary for a complete, scannable record:
  same-day patch floods show only their newest release instead of one row
  per patch.

## Consequences

- A repository outside the created/pushed newest-100 lists (created long ago,
  pushed recently but beyond the hundredth most recent push) is still missed
  until the ungh fallback or a future cursor change widens discovery. The
  panel remains a recent-activity window, not a complete archive.
- Under a shared-IP rate limit the feed silently falls back to ungh's oldest
  100 repositories: new repositories disappear again until the quota resets,
  with no UI signal beyond the usual per-owner errors on total failure.
- Prereleases are excluded by policy, including repositories that only ship
  prereleases between stable versions.
- The cached session can be larger than the old cache (candidates plus all
  fetched releases); storage failures degrade to a re-fetch, as before.
