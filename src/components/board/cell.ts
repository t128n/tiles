/** Class strings shared by the board cell, the folder trigger and the quiet chrome. */
export const cellLinkClass =
  "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)] items-start justify-items-stretch gap-[7px] rounded-sm p-0 text-start text-inherit no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&:hover_.cell-name]:underline [&:focus-visible_.cell-name]:underline [&_.cell-name]:underline-offset-[3px]"

export const cellPicClass =
  "cell-pic grid size-[72px] place-items-center overflow-hidden rounded-sm [&_.site-icon]:size-full [&_.site-icon]:object-contain"

export const cellNameClass =
  "cell-name line-clamp-2 w-full text-sm leading-[18px] [overflow-wrap:anywhere]"

/** Quiet chrome shows on hover and focus only; touch has no hover, so it stays. */
export const cellToolsClass =
  "opacity-0 transition-opacity group-hover/cell:opacity-100 group-focus-within/cell:opacity-100 has-[[data-popup-open]]:opacity-100 [@media(hover:none)]:opacity-100"

export const groupToolsClass =
  "opacity-0 transition-opacity group-hover/grp:opacity-100 group-focus-within/grp:opacity-100 has-[[data-popup-open]]:opacity-100 [@media(hover:none)]:opacity-100"

/** 20px menu trigger, 44px hit area under a coarse pointer with an unchanged footprint. */
export const menuTriggerClass =
  "inline-grid size-5 cursor-pointer place-items-center rounded-sm text-muted-foreground outline-none hover:text-foreground data-popup-open:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:-m-3 pointer-coarse:size-11 [&_svg]:size-3.5"
