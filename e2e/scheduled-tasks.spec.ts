import { expect, test } from '@playwright/test'
import { meBody } from './me-body'

const LAST_RUN = '2026-12-24T05:00:00.000Z'
const JOBS = [
  { name: 'close-business-day', runs_at: '06:00', status: 'done', last_run_at: LAST_RUN },
  { name: 'forecast', runs_at: '04:15', status: 'failed', last_run_at: LAST_RUN },
  { name: 'weather-sync', runs_at: '04:00', status: 'running', last_run_at: LAST_RUN },
  { name: 'cost-refresh', runs_at: '05:00', status: 'done', last_run_at: LAST_RUN },
  { name: 'cleanup-unconfirmed-photos', runs_at: '03:00', status: null, last_run_at: null },
]
const ANSWERS = {
  '**/api/v1/staff/auth/me': meBody('owner', 'Ana Ruiz', ['settings.manage']),
  '**/api/v1/feature-flags': { items: [] },
  '**/api/v1/jobs': { items: JOBS },
}

for (const width of [1280, 1440]) {
  test(`the state of every task is in sight at ${width} px`, async ({ page }) => {
    for (const [url, body] of Object.entries(ANSWERS)) {
      await page.route(url, (route) => route.fulfill({ json: body }))
    }
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/ajustes/funciones')
    const table = page.getByRole('region', { name: 'Tarea', exact: true })
    await expect(table.getByText('Sin ejecutar')).toBeVisible()

    const hidden = await table.evaluate((frame) => frame.scrollWidth - frame.clientWidth)

    expect(hidden).toBeLessThanOrEqual(0)
  })
}
