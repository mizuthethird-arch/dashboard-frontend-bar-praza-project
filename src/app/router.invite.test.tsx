// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { routes } from './router'
import { INVITE_ROUTE } from '../features/auth/routes'

// The invitation link is a public route, as the reset link is: it reads its token before
// anything is drawn, and draws nothing while it waits.
describe('the invitation route', () => {
  const invite = routes.find((route) => route.path === INVITE_ROUTE)

  it('is registered at /auth/invite, with the token loader and an empty fallback', () => {
    expect(INVITE_ROUTE).toBe('/auth/invite')
    expect(invite).toBeDefined()
    expect(invite?.loader).toBeTypeOf('function')
    const fallback = invite?.HydrateFallback as () => null
    expect(fallback()).toBeNull()
  })
})
