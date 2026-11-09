// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { routes } from './router'
import { RESET_ROUTE } from '../features/auth/routes'

// The reset link is a public route: it reads its token before anything is drawn, and draws
// nothing while it waits.
describe('the reset route', () => {
  const reset = routes.find((route) => route.path === RESET_ROUTE)

  it('is registered, with the token loader and an empty fallback', () => {
    expect(reset).toBeDefined()
    expect(reset?.loader).toBeTypeOf('function')
    const fallback = reset?.HydrateFallback as () => null
    expect(fallback()).toBeNull()
  })
})
