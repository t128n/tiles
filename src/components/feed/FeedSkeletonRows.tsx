import { Skeleton } from "@/components/ui/skeleton"
import { rowClass, rowPicClass, rowsClass } from "./feedClasses"

const SKELETON_ROWS = [0, 1, 2, 3, 4, 5, 6, 7]

export function FeedSkeletonRows() {
  return (
    <ul className={rowsClass} aria-hidden="true">
      {SKELETON_ROWS.map((row) => (
        <li key={row} className={`${rowClass} row-skeleton`}>
          <div className="row-text min-w-0">
            <Skeleton className="mt-[3px] mb-2 h-[13px] w-[92%] rounded-md" />
            <Skeleton className="h-2.5 w-[58%] rounded-md" />
          </div>
          <Skeleton className={rowPicClass} />
        </li>
      ))}
    </ul>
  )
}
