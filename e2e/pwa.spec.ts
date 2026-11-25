import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Ana Ruiz' },
  staff: { id: 's-1', venueId: 'v-1', role: 'owner' },
}
const PRIVATE_PATHS = ['/api/', '/auth/magic', '/auth/reset']

// Routed on the context, not the page: requests the service worker makes are seen there too.
async function answerSignedIn(context: BrowserContext) {
  await context.route('**/api/v1/staff/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SESSION) }),
  )
}

/** Waits until a service worker is active and controls the page. */
async function waitForWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (navigator.serviceWorker.controller) return
    await new Promise((resolve) =>
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
    )
  })
}

async function cachedUrls(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      const requests = await (await caches.open(name)).keys()
      urls.push(...requests.map((request) => request.url))
    }
    return urls
  })
}

test('after sign-in and dashboard use, Cache Storage holds no API or auth response', async ({
  page,
  context,
}) => {
  await answerSignedIn(context)
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeVisible()
  await waitForWorker(page)

  await page.reload()
  await expect(page.getByText('71,50 €')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar pedidos' }).click()
  await page.keyboard.press('Escape')
  await page.goto('/auth/magic#token=abc')
  await page.goto('/auth/reset#token=abc')
  await page.goto('/dashboard')
  await expect(page.getByText('71,50 €')).toBeVisible()

  const urls = await cachedUrls(page)
  expect(urls.length).toBeGreaterThan(0)
  for (const url of urls) {
    const path = new URL(url).pathname
    for (const forbidden of PRIVATE_PATHS) expect(path).not.toContain(forbidden)
  }
})
