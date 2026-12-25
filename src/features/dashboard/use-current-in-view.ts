import { useEffect, useRef } from 'react'

/** A ref for a nav whose current link is scrolled into view once, as soon as the link is there. */
export function useCurrentInView(current: string) {
  const nav = useRef<HTMLElement>(null)
  const shown = useRef('')

  useEffect(() => {
    if (shown.current === current) return
    const link = nav.current?.querySelector('[aria-current="page"]')
    if (!link) return
    shown.current = current
    link.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  })

  return nav
}
