import { cn } from "cn"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CONTROL } from "./rows"

export interface SelectOption {
  value: string
  label: string
}

/** A named select with the settings control width. */
export function SelectControl({
  label,
  items,
  value,
  onValueChange,
  className,
}: {
  label: string
  items: readonly SelectOption[]
  value: string
  onValueChange: (value: string) => void
  className?: string
}) {
  return (
    <Select
      items={items as SelectOption[]}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string" && next) onValueChange(next)
      }}
    >
      <SelectTrigger aria-label={label} className={cn(CONTROL, className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
