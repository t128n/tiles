import { RefreshCwIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

interface FeedRefreshProps {
  label: string
  loading: boolean
  onClick: () => void
}

/** 20px quiet icon button; coarse pointers get a 44px hit area, same footprint. */
export function FeedRefresh({ label, loading, onClick }: FeedRefreshProps) {
  return (
    <Button
      variant="ghost"
      className="stream-refresh size-5 flex-none p-0 pointer-coarse:-m-3 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
      aria-label={label}
      title={label}
      disabled={loading}
      onClick={onClick}
    >
      <RefreshCwIcon
        aria-hidden="true"
        className={cn(
          "size-[13px] opacity-50 group-hover/button:opacity-100 group-focus-visible/button:opacity-100 group-disabled/button:opacity-100",
          loading && "feed-refresh-spin",
        )}
      />
    </Button>
  )
}
