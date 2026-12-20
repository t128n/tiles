/** Class strings shared by both streams so the row shape stays in one place. */

/** Per-column scroll container; below 700px the page scrolls again. */
export const streamClass =
  "stream dashboard-stream flex h-full min-w-0 flex-col overflow-y-auto overscroll-contain px-3.5 pt-6 pb-8 [scrollbar-width:thin] last:pr-7 max-[700px]:h-auto max-[700px]:overflow-visible max-[700px]:px-3.5 max-[700px]:pt-4 max-[700px]:pb-0"

export const streamHeadClass =
  "stream-head flex items-center justify-between gap-3 pb-[9px]"

export const streamLabelClass =
  "stream-label m-0 text-[11px] leading-3.5 font-normal tracking-[0.05em] text-muted-foreground uppercase"

export const rowsClass = "rows m-0 list-none p-0"

/** 72px picture block shared by real rows and skeletons. */
export const rowPicClass = "row-pic block size-[72px] overflow-hidden rounded-md bg-muted object-cover"

export const rowClass =
  "row grid grid-cols-[minmax(0,1fr)_72px] items-start gap-x-3.5 border-t border-border pt-3 pb-[13px] first:border-t-0"

/**
 * Read state: a visited title drops to the muted colour. That is all browsers
 * allow: a :visited background keeps the unvisited (transparent) alpha, so it
 * never paints.
 */
export const rowTitleClass =
  "row-title line-clamp-2 text-[17px] leading-5 font-bold tracking-[-0.02em] text-foreground no-underline visited:text-muted-foreground hover:text-muted-foreground"

export const rowMetaClass =
  "row-meta m-0 mt-1 flex flex-wrap items-baseline gap-1 text-sm leading-[18px] text-muted-foreground"

export const rowWaitClass =
  "row-wait m-0 mt-2 text-sm leading-[18px] text-muted-foreground"

export const rowRetryClass =
  "row-retry inline h-auto rounded-sm p-0 text-sm font-normal text-foreground underline underline-offset-2 disabled:cursor-default"
