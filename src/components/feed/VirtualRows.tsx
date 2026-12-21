import {
  measureElement,
  useVirtualizer,
  useWindowVirtualizer,
  type Virtualizer,
} from "@tanstack/react-virtual"
import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { cn } from "cn"
import { rowClass, rowsClass } from "./feedClasses"

/**
 * A row is a 72px picture with 12px and 13px padding and a 1px rule: 98px,
 * unless a long meta line wraps. Rows are measured as they mount, so the
 * estimate only sizes the scrollbar before then.
 */
const ROW_ESTIMATE = 98
const OVERSCAN = 6

/**
 * A mounted row is never 0px tall (it holds the 72px picture). A 0 only comes
 * from an engine without layout, such as jsdom; size that row by the estimate
 * so the range stays sane instead of collapsing every row onto one offset.
 */
const measureRow: typeof measureElement = (element, entry, instance) =>
  measureElement(element, entry, instance) || ROW_ESTIMATE

/** Below 700px the streams stop scrolling themselves and the page scrolls (`streamClass`). */
const PAGE_SCROLLS = "(width < 700px)"

function subscribePageScrolls(onChange: () => void) {
  const query = window.matchMedia(PAGE_SCROLLS)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

function usePageScrolls(): boolean {
  return useSyncExternalStore(
    subscribePageScrolls,
    () => window.matchMedia(PAGE_SCROLLS).matches,
    () => false,
  )
}

interface VirtualRowsProps<T> {
  items: T[]
  getKey: (item: T) => string
  /** The stream's own scroll container, used while the page does not scroll. */
  scrollElement: HTMLElement | null
  /** The contents of one `<li>`; the item wrapper and row classes come from here. */
  renderRow: (item: T) => ReactNode
}

/**
 * Renders only the stream rows near the viewport. The list keeps its full
 * height, so the scrollbar, the skip link and the load-more sentinel after it
 * behave as if every row were there.
 */
export function VirtualRows<T>(props: VirtualRowsProps<T>) {
  return usePageScrolls() ? <WindowRows {...props} /> : <ElementRows {...props} />
}

function ElementRows<T>({ items, getKey, scrollElement, renderRow }: VirtualRowsProps<T>) {
  const listRef = useRef<HTMLUListElement>(null)
  const [scrollMargin, setScrollMargin] = useState(0)

  // The column head (and an error line) sit above the list inside the same
  // scroll container; they re-render with the stream, so re-measure each render.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list || !scrollElement) return
    const offset =
      list.getBoundingClientRect().top -
      scrollElement.getBoundingClientRect().top +
      scrollElement.scrollTop
    setScrollMargin(Math.round(offset))
  })

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => ROW_ESTIMATE,
    getItemKey: (index) => getKey(items[index]),
    overscan: OVERSCAN,
    scrollMargin,
    measureElement: measureRow,
  })

  return <RowList listRef={listRef} virtualizer={virtualizer} items={items} renderRow={renderRow} />
}

function WindowRows<T>({ items, getKey, renderRow }: VirtualRowsProps<T>) {
  const listRef = useRef<HTMLUListElement>(null)
  const [scrollMargin, setScrollMargin] = useState(0)

  // In the stacked layout the board and the Hacker News column sit above this
  // list and change height on their own, so follow the page's size as well.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const measure = () =>
      setScrollMargin(Math.round(list.getBoundingClientRect().top + window.scrollY))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    return () => observer.disconnect()
  }, [])

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => ROW_ESTIMATE,
    getItemKey: (index) => getKey(items[index]),
    overscan: OVERSCAN,
    scrollMargin,
    measureElement: measureRow,
  })

  return <RowList listRef={listRef} virtualizer={virtualizer} items={items} renderRow={renderRow} />
}

interface RowListProps<T> {
  listRef: RefObject<HTMLUListElement | null>
  virtualizer: Virtualizer<HTMLElement, Element> | Virtualizer<Window, Element>
  items: T[]
  renderRow: (item: T) => ReactNode
}

function RowList<T>({ listRef, virtualizer, items, renderRow }: RowListProps<T>) {
  const margin = virtualizer.options.scrollMargin
  return (
    <ul
      ref={listRef}
      // The stream is a flex column; without shrink-0 the list would shrink to
      // the viewport and pull the sentinel and the results end up with it.
      className={cn(rowsClass, "relative shrink-0")}
      style={{ height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((row) => (
        <li
          key={row.key}
          ref={virtualizer.measureElement}
          data-index={row.index}
          aria-setsize={items.length}
          aria-posinset={row.index + 1}
          // Only the real first row drops its rule, not the first one mounted.
          className={cn(rowClass, "absolute inset-x-0 top-0", row.index > 0 && "first:border-t")}
          style={{ transform: `translateY(${row.start - margin}px)` }}
        >
          {renderRow(items[row.index])}
        </li>
      ))}
    </ul>
  )
}
