/**
 * The tiles mark: two tiles beside two feed rows, the dashboard in miniature.
 * `public/favicon.svg` draws the same geometry; change the two together.
 */
export function TilesMark({ size = 56, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" className={className}>
      <rect width="16" height="16" rx="3.5" className="fill-foreground" />
      <rect x="3" y="3" width="4" height="4" rx="1" className="fill-background" />
      <rect x="3" y="9" width="4" height="4" rx="1" className="fill-background" />
      <rect x="9" y="4" width="4" height="2" rx="1" className="fill-background" />
      <rect x="9" y="10" width="3" height="2" rx="1" className="fill-background" />
    </svg>
  )
}
