import { vi } from 'vitest'

// Stands in for the staff API the router's guards call: GET /me says whether the visitor is
// signed in, refresh is refused, and login answers with whatever the test gives it. A 200
// from login signs the visitor in, the way the API's cookies would.
export function stubStaffApi({
  signedIn = false,
  loginAnswer,
}: {
  signedIn?: boolean
  loginAnswer?: () => Response
} = {}) {
  let inside = signedIn
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path.endsWith('/auth/me')) return new Response(null, { status: inside ? 200 : 401 })
      if (path.endsWith('/auth/refresh')) return new Response(null, { status: 401 })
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
