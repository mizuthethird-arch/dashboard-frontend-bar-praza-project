import { vi } from 'vitest'
import { meBody } from './me-body'
import { ALL_PERMISSIONS } from '../features/dashboard/api/permissions'

// Stands in for the staff API the router's guards call: GET /me says whether the visitor is
// signed in and what they may open, and login answers with whatever the test gives it. A 200 from
// login signs the visitor in, the way the API's cookies would.
export function stubStaffApi({
  signedIn = false,
  permissions = ALL_PERMISSIONS,
  loginAnswer,
}: {
  signedIn?: boolean
  permissions?: readonly string[]
  loginAnswer?: () => Response
} = {}) {
  let inside = signedIn
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path.endsWith('/auth/me')) {
        return inside
          ? Response.json(meBody({ permissions: [...permissions] }))
          : new Response(null, { status: 401 })
      }
      if (path.endsWith('/auth/login') && loginAnswer) {
        const answer = loginAnswer()
        if (answer.status === 200) inside = true
        return answer
      }
      return new Response(null, { status: 404 })
    }),
  )

  return {
    setSignedIn(next: boolean) {
      inside = next
    },
  }
}
