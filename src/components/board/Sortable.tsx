import { createContext, useContext, useMemo, useRef, type ReactNode } from "react"
import { Accessibility, defaultPreset } from "@dnd-kit/dom"
import { DragDropProvider } from "@dnd-kit/react"
import { useSortable } from "@dnd-kit/react/sortable"
import { move } from "@dnd-kit/helpers"
import { cn } from "cn"

/** The pure part of a drop: the new id order, or null when nothing moved. */
export function reorderedIds(
  ids: string[],
  event: Parameters<typeof move>[1],
): string[] | null {
  if ("canceled" in event && event.canceled) return null
  const next = move(ids, event)
  return next.some((id, index) => id !== ids[index]) ? next : null
}

type Announcements = NonNullable<
  NonNullable<ConstructorParameters<typeof Accessibility>[1]>["announcements"]
>

interface SortableListProps {
  ids: string[]
  onValueChange: (ids: string[]) => void
  /** Spoken name of an item in drag announcements. */
  label: (id: string) => string
  className?: string
  "aria-label"?: string
  children: ReactNode
}

/**
 * One sortable list with its own drag manager, so nested lists (tiles in a
 * group, links in a folder) never see each other's items. Pointer drags start
 * from the item's handle only; the handle also takes Space, arrows, Space.
 */
export function SortableList({
  ids,
  onValueChange,
  label,
  className,
  children,
  ...rest
}: SortableListProps) {
  const latest = useRef({ ids, label })
  latest.current = { ids, label }

  const plugins = useMemo(() => {
    const name = (id: unknown) => latest.current.label(String(id))
    const where = (id: unknown) => {
      const { ids: all } = latest.current
      return `position ${all.indexOf(String(id)) + 1} of ${all.length}`
    }
    const announcements: Announcements = {
        dragstart: ({ operation }) =>
          operation.source
            ? `Grabbed ${name(operation.source.id)}, ${where(operation.source.id)}.`
            : undefined,
        dragover: ({ operation }) =>
          operation.source && operation.target
            ? `${name(operation.source.id)} over ${name(operation.target.id)}, ${where(operation.target.id)}.`
            : undefined,
        dragend: ({ operation, canceled }) =>
          operation.source
            ? canceled
              ? `Reorder cancelled. ${name(operation.source.id)} stays in ${where(operation.source.id)}.`
              : `Dropped ${name(operation.source.id)}.`
            : undefined,
    }
    const configured = Accessibility.configure({
      announcements,
      screenReaderInstructions: {
        draggable:
          "Press Space to grab, the arrow keys to move, Space to drop and Escape to cancel.",
      },
    })
    return (defaults: typeof defaultPreset.plugins) =>
      defaults.map((plugin) => (plugin === Accessibility ? configured : plugin))
  }, [])

  return (
    <DragDropProvider
      plugins={plugins}
      onDragEnd={(event) => {
        const next = reorderedIds(ids, event)
        if (next) onValueChange(next)
      }}
    >
      <div role="list" className={className} aria-label={rest["aria-label"]}>
        {children}
      </div>
    </DragDropProvider>
  )
}

interface HandleApi {
  ref: (element: Element | null) => void
  isDragging: boolean
}

const HandleContext = createContext<HandleApi | null>(null)

interface SortableItemProps {
  id: string
  index: number
  label: string
  className?: string
  elementId?: string
  children: ReactNode
}

export function SortableItem({
  id,
  index,
  label,
  className,
  elementId,
  children,
}: SortableItemProps) {
  const { ref, handleRef, isDragging } = useSortable({ id, index })
  return (
    <HandleContext.Provider value={{ ref: handleRef, isDragging }}>
      <div
        ref={ref}
        id={elementId}
        role="listitem"
        tabIndex={-1}
        aria-label={label}
        data-slot="sortable-item"
        data-dragging={isDragging ? "" : undefined}
        className={cn(
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-dragging:z-10 data-dragging:opacity-90",
          className,
        )}
      >
        {children}
      </div>
    </HandleContext.Provider>
  )
}

interface SortableHandleProps {
  label: string
  className?: string
  children: ReactNode
}

export function SortableHandle({ label, className, children }: SortableHandleProps) {
  const api = useContext(HandleContext)
  if (!api) throw new Error("SortableHandle must sit inside a SortableItem.")
  return (
    <button
      ref={api.ref}
      type="button"
      aria-label={label}
      title="Drag to reorder. Press Space, use the arrow keys, then Space to drop."
      data-slot="sortable-handle"
      className={cn(
        "inline-grid size-6 cursor-grab touch-none place-items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:-m-2.5 pointer-coarse:size-11 [&_svg]:size-3.5",
        className,
      )}
    >
      {children}
    </button>
  )
}
