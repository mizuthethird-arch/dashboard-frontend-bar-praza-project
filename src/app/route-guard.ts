import { NAV_ITEMS } from '../features/dashboard/nav'
import { requireSession } from '../features/auth/session'

/** The permissions that open a page: those of the sidebar item it sits under, or none. */
export function permissionsFor(path: string): readonly string[] {
  const item = NAV_ITEMS.find((entry) => (entry.pages ?? [entry.href]).includes(path))
  return item?.anyOf ?? []
}

/** True when the page asks nothing, or the visitor holds one of its permissions. */
export function canOpen(path: string, held: readonly string[]): boolean {
  const needed = permissionsFor(path)
  return needed.length === 0 || needed.some((key) => held.includes(key))
}

/** Loader of every protected page: the sign-in guard, then the page's permission guard. */
export async function guardRoute(args: { request: Request }) {
  const { permissions } = await requireSession(args)
  return { allowed: canOpen(new URL(args.request.url).pathname, permissions) }
}
