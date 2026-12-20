import type { ComponentProps, ReactNode } from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { XIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * The two-pane layout Settings and Help share: a navigation sidebar and a
 * titled pane. Stock shadcn Dialog parts, with the popup rebuilt only to
 * size the panel.
 */

type PopupProps = DialogPrimitive.Popup.Props

export function PanelDialog({
  open,
  onOpenChange,
  children,
  className,
  ...popup
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
} & Omit<PopupProps, "children">) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Popup
          data-slot="dialog-content"
          className={cn(
            "panel-dialog fixed top-1/2 left-1/2 z-50 h-[min(700px,calc(100dvh-3.5rem))] w-[min(980px,calc(100vw-2.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-popover text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 max-[720px]:h-[calc(100dvh-2rem)] max-[720px]:w-[calc(100vw-1.5rem)]",
            className,
          )}
          {...popup}
        >
          <div className="panel-shell grid h-full min-h-0 grid-cols-[236px_minmax(0,1fr)] max-[720px]:grid-cols-1 max-[720px]:grid-rows-[auto_minmax(0,1fr)]">
            {children}
          </div>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  )
}

export function PanelNav({
  title,
  label,
  children,
  header,
}: {
  title: string
  /** Accessible name of the navigation landmark. */
  label: string
  children: ReactNode
  /** Extra controls under the title, such as the settings search. */
  header?: ReactNode
}) {
  return (
    <aside className="panel-nav flex min-h-0 flex-col gap-3.5 overflow-y-auto border-r bg-background p-3 max-[720px]:border-r-0 max-[720px]:border-b">
      <DialogTitle className="mx-2 mt-0.5 text-sm font-semibold tracking-tight">
        {title}
      </DialogTitle>
      {header}
      <nav
        className="panel-nav-list flex flex-col gap-px max-[720px]:flex-row max-[720px]:flex-wrap"
        aria-label={label}
      >
        {children}
      </nav>
    </aside>
  )
}

export function PanelNavGroup({ children }: { children: ReactNode }) {
  return (
    <p className="panel-nav-group mx-2 mt-2.5 mb-0.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:mt-0 max-[720px]:hidden">
      {children}
    </p>
  )
}

export function PanelNavItem({
  current,
  className,
  children,
  ...props
}: { current: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      className={cn(
        "panel-nav-item h-8 justify-start gap-2 px-2.5 text-left text-[13px] font-normal text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-accent-foreground",
        className,
      )}
      aria-current={current ? "page" : undefined}
      {...props}
    >
      {children}
    </Button>
  )
}

export function PanelPane({
  title,
  closeLabel,
  paneRef,
  children,
  footer,
}: {
  title: string
  closeLabel: string
  /** The scrolling body, so the owner can reset its scroll on a topic change. */
  paneRef?: React.Ref<HTMLDivElement>
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <section
      className="panel-pane flex min-h-0 min-w-0 flex-col bg-popover"
      aria-label={title}
    >
      <header className="panel-pane-header flex items-center gap-2 border-b px-5 py-3">
        <h2 className="panel-pane-title m-0 text-sm font-semibold tracking-tight">
          {title}
        </h2>
        <DialogClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="panel-close ml-auto"
              aria-label={closeLabel}
            />
          }
        >
          <XIcon aria-hidden="true" />
        </DialogClose>
      </header>
      <div
        ref={paneRef}
        className="panel-pane-body flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 pt-4.5 pb-5.5"
      >
        {children}
      </div>
      {footer}
    </section>
  )
}

export function PanelFooter({ children }: { children: ReactNode }) {
  return (
    <footer className="panel-footer flex items-center justify-between gap-2 border-t px-5 py-3">
      {children}
    </footer>
  )
}
