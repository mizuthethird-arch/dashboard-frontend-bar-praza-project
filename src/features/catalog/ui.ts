const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40'

const BUTTON_BASE = `inline-flex items-center justify-center gap-2 border-[length:var(--line-ui)] border-ink ${FOCUS}`

/** The outlined button: no fill, inverts on hover. */
export const BUTTON = `${BUTTON_BASE} text-ink min-h-[var(--control-min-height)] px-5 [font:var(--text-price)] enabled:hover:bg-ink enabled:hover:text-paper`

/** The small outlined button, for rows inside a card. */
export const BUTTON_SMALL = `${BUTTON_BASE} text-ink min-h-9 max-md:min-h-11 px-3 [font:var(--text-small)] enabled:hover:bg-ink enabled:hover:text-paper`

/** The orange block button: the one main action of a screen. */
export const BUTTON_PRIMARY = `${BUTTON_BASE} min-h-[var(--control-min-height)] bg-action px-5 text-action-text shadow-block [font:var(--text-price)] transition-transform active:translate-[4px] active:shadow-none enabled:hover:border-action-invert-text enabled:hover:bg-action-invert enabled:hover:text-action-invert-text enabled:hover:shadow-action-invert`

/** A switch-like button: olive when pressed. */
export const BUTTON_TOGGLE = `${BUTTON_SMALL} aria-pressed:bg-olive aria-pressed:text-on-band`

/** The sunken paper card with the block shadow. */
export const CARD =
  'flex min-w-0 flex-col gap-4 border-[length:var(--line-ui)] border-ink bg-paper-deep p-6 text-ink shadow-block'

/** A card title. */
export const CARD_TITLE = '[font:var(--text-subheading)]'

/** The page title: display type in capitals. */
export const PAGE_TITLE = '[font:var(--text-display-m)] uppercase'

/** A label wrapping its field. */
export const FIELD = 'flex flex-col gap-2 [font:var(--text-small)]'

/** Text fields, selects and text areas. */
export const INPUT =
  'min-h-[var(--control-min-height)] w-full rounded-s border-[length:var(--line-ui)] border-ink-muted bg-paper px-3.5 text-ink [font:var(--text-body)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

/** A checkbox row. */
export const CHECK = 'flex min-h-11 items-center gap-3 [font:var(--text-small)]'

/** A failure or a field error. */
export const ERROR_TEXT = 'text-vino [font:var(--text-small)]'

/** A calm status line. */
export const NOTE_TEXT = 'text-ink-muted [font:var(--text-small)]'

/** A small pill: the dish badge, the hidden mark. */
export const TAG =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border-[length:var(--line-ui)] border-ink bg-paper px-2.5 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'

/** The caption above a field, in capitals. */
export const EYEBROW =
  'text-ink-muted [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'

/** A text link in the highlighted colour. */
export const LINK =
  'text-left text-naranja-text underline underline-offset-4 [font:var(--text-price)]'

/** The warm banner for a warning. */
export const BANNER =
  'flex items-center gap-3 border-[length:var(--line-ui)] border-ink bg-naranja/25 px-4 py-3 [font:var(--text-small)]'

/** The on and off switch of a dish. The knob moves with aria-checked. */
export const SWITCH =
  'relative h-[30px] w-[52px] flex-none before:absolute before:-inset-2 before:content-[""] rounded-pill border-[length:var(--line-ui)] border-ink bg-paper-deep aria-checked:bg-olive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink after:absolute after:top-0.5 after:left-0.5 after:size-[22px] after:rounded-pill after:bg-ink after:transition-transform aria-checked:after:translate-x-[22px] aria-checked:after:bg-paper'
