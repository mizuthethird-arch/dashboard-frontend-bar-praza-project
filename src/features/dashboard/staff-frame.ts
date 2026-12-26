import { createContext, useContext, useRef } from 'react'
import type { VenueStatus } from './api/contracts'
import { DashboardServices } from './api/services'
import { useLiveResource } from './use-live-resource'
import type { Resource } from './use-resource'

/**
 * The order status the layout above the staff pages holds for the menu and the page. Undefined
 * without that layout; a page then draws its own menu.
 */
export const StaffFrameStatus = createContext<Resource<VenueStatus | undefined> | undefined>(
  undefined,
)

/**
 * Whether orders are paused, asked again every few seconds: the API sends no event when a pause
 * runs out. Every reader under the layout shares one answer, so no two places can disagree.
 */
export function useOrderStatus(): Resource<VenueStatus | undefined> {
  const { api } = useContext(DashboardServices)
  const shared = useContext(StaffFrameStatus)
  const told = useRef<VenueStatus | undefined>(undefined)
  const own = useLiveResource(async () => {
    if (shared) return undefined
    const before = told.current
    const answer = await api.venueStatus()
    // The visitor paused or resumed while this question was under way: its answer is out of date.
    return told.current === before ? answer : told.current
  })
  const update = (next: VenueStatus | undefined) => {
    told.current = next
    own.update(next)
  }
  return shared ?? { ...own, update }
}
