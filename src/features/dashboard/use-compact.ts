import { useSyncExternalStore } from 'react'

/** The width from which the sidebar sits beside the content. Below it the layout is the phone one. */
export const DESKTOP_QUERY = '(min-width: 768px)'

function desktopQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP_QUERY) : null
}

function subscribe(onChange: () => void) {
  const query = desktopQuery()
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

/**
 * True below the desktop breakpoint, where the menu is a drawer and orders are cards. Where the
 * browser cannot answer the query, the desktop layout is drawn.
 */
export function useCompactLayout(): boolean {
  return useSyncExternalStore(subscribe, () => desktopQuery()?.matches === false)
}
