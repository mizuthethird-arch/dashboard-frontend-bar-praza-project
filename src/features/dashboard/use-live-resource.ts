import { useEffect, useEffectEvent } from 'react'
import { useResource, type Resource } from './use-resource'

/** How often a live block asks again while the tab is visible. */
export const LIVE_REFRESH_MS = 15_000

/**
 * A block that stays current without the visitor doing anything: it loads again every period
 * and when the tab comes back to the front. Used for what the API can change under the
 * visitor's feet, such as the permissions of their role.
 */
export function useLiveResource<T>(load: () => Promise<T>): Resource<T> {
  const resource = useResource(load)
  const reloadIfVisible = useEffectEvent(() => {
    if (document.visibilityState === 'visible') resource.reload()
  })

  useEffect(() => {
    const timer = setInterval(reloadIfVisible, LIVE_REFRESH_MS)
    document.addEventListener('visibilitychange', reloadIfVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', reloadIfVisible)
    }
  }, [])

  return resource
}
