import { useEffect, useState } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { loadTeam, type Member, type Role } from './team'

/** The team as the page draws it. `at` is when the answer came, the reference for the last access. */
export type TeamListing =
  | { status: 'loading' }
  | { status: 'ready'; members: Member[]; roles: Role[]; at: Date }
  | { status: 'failed'; error: ApiError }

/**
 * The venue's people and roles. A reload asks again; an answer that comes after a newer request has
 * started is ignored, so the list never goes back to an older answer.
 */
export function useTeam(): {
  listing: TeamListing
  reload: () => void
  replace: (member: Member) => void
  forget: (id: string) => void
} {
  const [listing, setListing] = useState<TeamListing>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true
    void loadTeam().then((outcome) => {
      if (!current) return
      setListing(
        outcome.ok
          ? { status: 'ready', members: outcome.members, roles: outcome.roles, at: new Date() }
          : { status: 'failed', error: outcome.error },
      )
    })
    return () => {
      current = false
    }
  }, [version])

  // A person the API has just changed or removed changes in the list at once; the reload then confirms it.
  const replace = (member: Member) =>
    setListing((previous) =>
      previous.status === 'ready'
        ? {
            ...previous,
            members: previous.members.map((item) => (item.id === member.id ? member : item)),
          }
        : previous,
    )

  const forget = (id: string) =>
    setListing((previous) =>
      previous.status === 'ready'
        ? { ...previous, members: previous.members.filter((item) => item.id !== id) }
        : previous,
    )

  return { listing, reload: () => setVersion((value) => value + 1), replace, forget }
}
