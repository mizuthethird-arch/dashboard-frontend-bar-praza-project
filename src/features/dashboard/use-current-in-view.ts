import { useLayoutEffect, useRef } from 'react'

/** A ref for a nav whose current link is scrolled into view once, as soon as the link is there. */
export function useCurrentInView(current: string) {
  const nav = useRef<HTMLElement>(null)
  const shown = useRef('')

  useLayoutEffect(() => {
    if (shown.current === current) return
    const link = nav.current?.querySelector('[aria-current="page"]')
    if (!link) return
    shown.current = current
    // A link the visitor just pressed is in view already: the menu stays where it is.
    if (link.contains(document.activeElement)) return
    link.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  })

  return nav
}
