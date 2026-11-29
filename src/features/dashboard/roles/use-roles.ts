import { useEffect, useState } from 'react'
import type { ApiError } from '../../../shared/api/errors'
import { loadRoles, type Permission, type RoleEntry } from './roles'

/** The roles as the page draws them, with the permission catalogue they are read against. */
export type RolesListing =
  | { status: 'loading' }
  | { status: 'ready'; roles: RoleEntry[]; permissions: Permission[] }
  | { status: 'failed'; error: ApiError }

/**
 * The venue's roles. A reload asks again; an answer that comes after a newer request has started is
 * ignored, so the list never goes back to an older answer.
 */
export function useRoles(): {
  listing: RolesListing
  reload: () => void
  replace: (updated: RoleEntry[]) => void
} {
  const [listing, setListing] = useState<RolesListing>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true
    void loadRoles().then((outcome) => {
      if (!current) return
      setListing(
        outcome.ok
          ? { status: 'ready', roles: outcome.roles, permissions: outcome.permissions }
          : { status: 'failed', error: outcome.error },
      )
    })
    return () => {
      current = false
    }
  }, [version])

  // A role the API has just saved shows its new keys at once; the reload is not needed for it.
  const replace = (updated: RoleEntry[]) =>
    setListing((previous) =>
      previous.status === 'ready'
        ? {
            ...previous,
            roles: previous.roles.map(
              (role) => updated.find((item) => item.id === role.id) ?? role,
            ),
          }
        : previous,
    )

  return { listing, reload: () => setVersion((value) => value + 1), replace }
}
