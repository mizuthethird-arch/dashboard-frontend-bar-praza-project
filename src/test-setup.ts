import { beforeEach } from 'vitest'

// A real page always holds the CSRF cookie before it posts. The unit tests start that way
// too; tests that need the cookie missing clear it themselves.
beforeEach(() => {
  if (typeof document !== 'undefined' && !document.cookie.includes('bp_csrf=')) {
    document.cookie = 'bp_csrf=test-csrf; path=/'
  }
})
