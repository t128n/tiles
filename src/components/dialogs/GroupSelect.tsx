import { useId } from "react"

import { Field, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Group } from "@/lib/types"

interface GroupSelectProps {
  groups: Group[]
  value: string
  onValueChange: (groupId: string) => void
  children?: React.ReactNode
}

/** The "Group" picker shared by the tile and bulk-add forms. */
export function GroupSelect({ groups, value, onValueChange, children }: GroupSelectProps) {
  const labelId = useId()
  const items = groups.map((group) => ({ value: group.id, label: group.title }))
  return (
    <Field>
      <FieldLabel id={labelId}>Group</FieldLabel>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next) onValueChange(next)
        }}
      >
        <SelectTrigger className="w-full" aria-labelledby={labelId}>
          <SelectValue placeholder="Choose a group" />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {children}
    </Field>
  )
}
