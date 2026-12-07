import { configure } from '@testing-library/react'
import { beforeEach } from 'vitest'

/** Waits for the first render of a page can pass one second when the whole suite runs in parallel. */
configure({ asyncUtilTimeout: 5000 })

// A real page always holds the CSRF cookie before it posts. The unit tests start that way
// too; tests that need the cookie missing clear it themselves.
beforeEach(() => {
  if (typeof document !== 'undefined' && !document.cookie.includes('bp_csrf=')) {
    document.cookie = 'bp_csrf=test-csrf; path=/'
  }
})

// jsdom does not scroll; the menu's scroll lock restores the position through this call.
if (typeof window !== 'undefined') window.scrollTo = () => undefined
