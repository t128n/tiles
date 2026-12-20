import type { ComponentProps, ReactNode } from "react"
import { cn } from "cn"

/** A card of settings rows: one label and one-line description per row. */
export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="settings-card divide-y divide-border rounded-lg bg-muted px-4">
      {children}
    </div>
  )
}

export function RowText({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("settings-row-text flex min-w-0 flex-col gap-0.5", className)}
      {...props}
    />
  )
}

export function RowLabel({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn("settings-row-label text-sm font-medium", className)}
      {...props}
    />
  )
}

export function RowDescription({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "settings-row-description text-xs leading-snug text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

/** A label, a description and a control on the right. */
export function SettingsRow({
  label,
  description,
  children,
  className,
  align = "center",
}: {
  label: ReactNode
  description?: ReactNode
  children?: ReactNode
  className?: string
  align?: "center" | "start"
}) {
  return (
    <div
      className={cn(
        "settings-row flex justify-between gap-4 py-3.5",
        align === "center" ? "items-center" : "items-start",
        className,
      )}
    >
      <RowText>
        <RowLabel>{label}</RowLabel>
        {description ? <RowDescription>{description}</RowDescription> : null}
      </RowText>
      {children}
    </div>
  )
}

export function RowActions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("settings-row-actions flex flex-none gap-1.5", className)}
      {...props}
    />
  )
}

/** Width of the right-hand controls (selects, short inputs). */
export const CONTROL = "settings-control w-44 flex-none"
