import { useRef } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type { DialogFinalFocus } from "@/lib/dialogFocus"
import type { ConfirmPayload } from "@/lib/types"

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Kept through the close animation; null before the first open. */
  payload: ConfirmPayload | null
  finalFocus?: DialogFinalFocus
}

export function ConfirmDialog({ open, onOpenChange, payload, finalFocus }: ConfirmDialogProps) {
  const last = useRef<ConfirmPayload | null>(payload)
  if (payload) last.current = payload
  const current = last.current
  const label = current?.confirmLabel ?? "Delete"
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent finalFocus={finalFocus} className="sm:max-w-sm [overflow-wrap:anywhere]">
        <AlertDialogHeader>
          <AlertDialogTitle>{current?.title ?? "Are you sure?"}</AlertDialogTitle>
          <AlertDialogDescription>{current?.description ?? ""}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            className="min-w-0 max-w-full"
            data-agent-confirm={current?.agentConfirm}
            title={label}
            aria-label={label}
            onClick={() => {
              current?.onConfirm()
              onOpenChange(false)
            }}
          >
            <span className="min-w-0 truncate">{label}</span>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
