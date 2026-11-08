// The classes every sign-in screen shares for its buttons and text links. Each hover colour
// has its active twin, so a press on a touch screen looks like a hover.
export const CONTROL =
  'flex min-h-[var(--control-min-height)] w-full items-center justify-center gap-3 px-6 py-3 [font:var(--text-price)]'

export const PRIMARY_REST = `${CONTROL} border-[length:var(--line-hair)] border-ink bg-action text-action-text shadow-block`

export const PRIMARY_BUTTON = `${PRIMARY_REST} transition-transform active:translate-[4px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink hover:border-action-invert-text active:border-action-invert-text hover:bg-action-invert active:bg-action-invert hover:text-action-invert-text active:text-action-invert-text hover:shadow-action-invert`

// A disabled link shows no hover or press, and looks disabled.
export const TEXT_ACTION =
  'px-2 py-1 [font:var(--text-price)] enabled:hover:bg-ink enabled:active:bg-ink enabled:hover:text-paper enabled:active:text-paper disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
