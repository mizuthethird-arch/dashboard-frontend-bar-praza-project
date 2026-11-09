import { expect, test, type Page } from '@playwright/test'

const DEVICE = '**/api/v1/staff/auth/device'
const PIN = '**/api/v1/staff/auth/pin'
const ME = '**/api/v1/staff/auth/me'

/** A remembered device whose PIN the API accepts; the visitor is signed in from then on. */
async function mockSignIn(page: Page) {
  const api = { signedIn: false }
  await page.route(ME, (route) =>
    route.fulfill({
      status: api.signedIn ? 200 : 401,
      contentType: 'application/json',
      body: JSON.stringify({
        user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
        staff: { id: 's1', venueId: 'v1', role: 'owner' },
      }),
    }),
  )
  await page.route(DEVICE, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        device: { name: 'Tablet barra · consola' },
        staff: { initials: 'AR', display_name: 'Ana Ruiz', email_masked: 'a***@praza.es' },
      }),
    }),
  )
  await page.route(PIN, (route) => {
    api.signedIn = true
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
  })
}

/** Records the page mark each time the browser starts a view transition. */
async function recordTransitions(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = []
    ;(window as unknown as { transitions: string[] }).transitions = seen
    const start = Document.prototype.startViewTransition
    if (!start) return
    Document.prototype.startViewTransition = function (update) {
      seen.push(document.documentElement.dataset.signIn ?? 'unmarked')
      return start.call(this, update)
    }
  })
}

const transitions = (page: Page) =>
  page.evaluate(() => (window as unknown as { transitions: string[] }).transitions)

async function signInWithPin(page: Page) {
  await page.goto('/api/v1/staff/auth/login')
  await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'pin')
  for (const digit of '1234') await page.getByRole('button', { name: digit }).click()
}

test.describe('sign-in transition', () => {
  test('a successful sign-in plays the transition into the dashboard', async ({ page }) => {
    await recordTransitions(page)
    await mockSignIn(page)

    await signInWithPin(page)

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 })
    expect(await transitions(page)).toEqual([''])
    await expect(page.locator('html')).not.toHaveAttribute('data-sign-in', { timeout: 2000 })
  })

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('the dashboard arrives with no transition', async ({ page }) => {
      await recordTransitions(page)
      await mockSignIn(page)

      await signInWithPin(page)

      await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 })
      expect(await transitions(page)).toEqual([])
    })
  })
})
