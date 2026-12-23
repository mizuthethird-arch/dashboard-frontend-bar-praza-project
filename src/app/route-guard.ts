import { canOpen } from '../features/dashboard/nav'
import { requireSession } from '../features/auth/session'

/** Loader of every protected page: the sign-in guard, then the page's permission guard. */
export async function guardRoute(args: { request: Request }) {
  const { permissions } = await requireSession(args)
  return { allowed: canOpen(new URL(args.request.url).pathname, permissions) }
}
