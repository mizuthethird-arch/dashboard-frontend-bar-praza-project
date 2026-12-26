import { expect, test, type Locator, type Page } from '@playwright/test'
import { meBody } from './me-body'
import { ALL_PERMISSIONS } from '../src/features/dashboard/api/permissions'

const ME_API = '**/api/v1/staff/auth/me'
const WIDTHS = [320, 390, 768, 1280, 1440]

test.beforeEach(async ({ page }) => {
  await page.route(ME_API, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(meBody('owner', 'Ana Ruiz', ['stock.manage'])),
    }),
  )
})

async function openDashboard(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeVisible()
  await expect(page.getByText('71,50 €')).toBeVisible()
}

async function sidewaysOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
}

for (const width of WIDTHS) {
  test(`the dashboard fits ${width} px with no sideways scroll, and is captured`, async ({
    page,
  }) => {
    await openDashboard(page, width)

    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/dashboard-${width}.png`, fullPage: true })
  })
}

const SIDEBAR_HEIGHTS = [660, 720, 768, 900, 1000, 1080, 1200, 1300]

for (const height of SIDEBAR_HEIGHTS) {
  test(`the sidebar never overflows its frame on a ${height} px tall desktop`, async ({ page }) => {
    await page.route(ME_API, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(meBody('owner', 'Ana Ruiz', [...ALL_PERMISSIONS])),
      }),
    )
    await page.setViewportSize({ width: 1366, height })
    await page.goto('/dashboard')
    const sidebar = page.getByRole('complementary')
    await expect(sidebar.getByRole('link', { name: 'Anuncios' })).toBeVisible()

    const overflow = await sidebar.evaluate((aside) => aside.scrollHeight - aside.clientHeight)

    expect(overflow).toBeLessThanOrEqual(0)
    await expect(sidebar.getByRole('link', { name: 'Consola en vivo' })).toBeInViewport()
    await expect(sidebar.getByRole('button', { name: 'Cerrar sesión' })).toBeInViewport()
  })
}

test('every sidebar item is built, so none is announced as unavailable and Stock opens its page', async ({
  page,
}) => {
  await openDashboard(page, 1440)
  expect(await page.locator('aside [aria-disabled="true"]').count()).toBe(0)

  await page.getByRole('link', { name: 'Stock' }).click()

  await expect(page).toHaveURL(/\/stock$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Stock' })).toBeVisible()
})

test('pausing orders changes the badge and the button, and resuming restores them', async ({
  page,
}) => {
  await openDashboard(page, 1440)

  await page.getByRole('button', { name: 'Pausar pedidos' }).click()
  await page
    .getByRole('dialog', { name: 'Pausar pedidos' })
    .getByRole('button', { name: '15 min' })
    .click()

  await expect(page.locator('main').getByText(/PEDIDOS PAUSADOS · hasta/)).toBeVisible()
  await page.getByRole('button', { name: 'Reanudar pedidos' }).click()

  await expect(page.locator('main').getByText('PEDIDOS ABIERTOS')).toBeVisible()
})

test('the phone layout keeps the pause control whole and full width at the bottom', async ({
  page,
}) => {
  await openDashboard(page, 390)

  const control = page.getByRole('button', { name: 'Pausar pedidos' })
  await expect(control).toHaveCount(1)
  const box = await control.boundingBox()
  const viewport = page.viewportSize()
  expect(box && viewport && box.width >= viewport.width - 40).toBe(true)
})

test('the backdrop of a page dialog covers the whole window, the menu included', async ({
  page,
}) => {
  await openDashboard(page, 1280)
  await page.setViewportSize({ width: 1280, height: 800 })
  // The visitor has arrived: the enter motion of the page is over.
  await page
    .locator('[data-motion="enter"]')
    .evaluateAll((elements) =>
      Promise.all(elements.flatMap((el) => el.getAnimations().map((motion) => motion.finished))),
    )

  await page.getByRole('button', { name: 'Pausar pedidos' }).click()
  await expect(page.getByRole('dialog', { name: 'Pausar pedidos' })).toBeVisible()

  const backdrop = page.locator('[data-motion="backdrop"]')
  expect(await backdrop.boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 800 })
  const menu = await page.getByRole('complementary').boundingBox()
  if (!menu) throw new Error('The menu is not drawn')
  const covered = await backdrop.evaluate(
    (element, [x, y]) => element.contains(document.elementFromPoint(x, y)),
    [menu.x + menu.width / 2, menu.y + menu.height / 2],
  )
  expect(covered, 'the backdrop lies over the menu').toBe(true)
})

/** The filled block around the order status inside `area`. */
const statusBlock = (area: Locator) =>
  area
    .getByText(/pedidos (abiertos|pausados)/i)
    .locator(
      'xpath=ancestor-or-self::*[contains(@class,"bg-olive") or contains(@class,"bg-vino")][1]',
    )

async function boxOf(element: Locator) {
  const box = await element.boundingBox()
  if (!box) throw new Error('The element is not drawn')
  return box
}

async function pauseOrders(page: Page) {
  await page.getByRole('button', { name: 'Pausar pedidos' }).click()
  const dialog = page.getByRole('dialog', { name: 'Pausar pedidos' })
  await dialog.getByRole('button', { name: '15 min' }).click()
  await expect(dialog).toHaveCount(0)
}

/** The WCAG contrast of an element's text on its own fill, and on how many lines the text stands. */
function textOf(element: Locator) {
  return element.evaluate((block) => {
    const luminance = (colour: string) => {
      const [r, g, b] = (colour.match(/\d+(?:\.\d+)?/g) ?? []).map((channel) => {
        const value = Number(channel) / 255
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const { color, backgroundColor } = getComputedStyle(block)
    const [dark, light] = [luminance(color), luminance(backgroundColor)].sort((a, b) => a - b)
    const range = document.createRange()
    range.selectNodeContents(block)
    const tops = [...range.getClientRects()].map((rect) => Math.round(rect.top))
    return { contrast: (light + 0.05) / (dark + 0.05), lines: new Set(tops).size }
  })
}

test('the order status matches the button beside it, open and paused, in both themes', async ({
  page,
}) => {
  for (const theme of ['day', 'night']) {
    await page.addInitScript((value) => localStorage.setItem('praza-theme', value), theme)
    for (const [width, height] of [
      [1280, 800],
      [390, 844],
    ]) {
      await openDashboard(page, width)
      await page.setViewportSize({ width, height })
      const status = statusBlock(page.locator('main'))

      for (const state of ['open', 'paused']) {
        if (state === 'paused') await pauseOrders(page)
        const where = `${theme}, ${width} px, ${state}`
        await expect(status, where).toContainText(state === 'open' ? /abiertos/i : /hasta \d/i)
        const name = state === 'open' ? 'Pausar pedidos' : 'Reanudar pedidos'
        const block = await boxOf(status)
        const button = await boxOf(page.getByRole('button', { name }))

        expect(Math.abs(block.height - button.height), `height: ${where}`).toBeLessThan(0.5)
        // On the phone the button stands at the bottom of the page, not beside the status.
        if (width >= 768) expect(Math.abs(block.y - button.y), `top: ${where}`).toBeLessThan(0.5)
        const text = await textOf(status)
        expect(text.lines, `lines: ${where}`).toBe(1)
        expect(text.contrast, `contrast: ${where}`).toBeGreaterThanOrEqual(4.5)
        expect(await sidewaysOverflow(page), where).toBeLessThanOrEqual(0)
      }
    }
  }
})

/** The middle of the letters of each word of the wordmark, and how many entries of the menu are whole on screen. */
function menuFacts(menu: Locator) {
  return menu.evaluate((aside) => {
    const range = document.createRange()
    const words = ['PRAZA', 'BAR'].map((word) => {
      const walker = document.createTreeWalker(aside, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        if (walker.currentNode.textContent?.trim() !== word) continue
        range.selectNodeContents(walker.currentNode)
        const rect = range.getBoundingClientRect()
        // The space after the last letter is not seen.
        const { letterSpacing } = getComputedStyle(walker.currentNode.parentElement ?? aside)
        return rect.left + (rect.width - (parseFloat(letterSpacing) || 0)) / 2
      }
      throw new Error(`The menu does not say ${word}`)
    })
    const whole = [...aside.querySelectorAll('nav a')].filter((entry) => {
      const { top, bottom } = entry.getBoundingClientRect()
      const box = entry.closest('.overflow-y-auto')?.getBoundingClientRect()
      const from = Math.max(0, box?.top ?? 0)
      const to = Math.min(innerHeight, box?.bottom ?? innerHeight)
      return top >= from - 0.5 && bottom <= to + 0.5
    })
    return { words, whole: whole.length }
  })
}

test('the menu starts with a centred wordmark and a status bar from edge to edge', async ({
  page,
}) => {
  // The last number: the entries that were whole on screen before the status became a bar.
  for (const [width, height, entries] of [
    [1280, 800, 9],
    [1440, 900, 10],
    [390, 844, 9],
  ]) {
    await openDashboard(page, width)
    await page.setViewportSize({ width, height })
    const button = await boxOf(page.getByRole('button', { name: 'Pausar pedidos' }))
    if (width < 768) {
      await page.getByRole('button', { name: 'Menú', exact: true }).click()
      await page
        .locator('[data-motion="drawer-panel"]')
        .evaluate((panel) => Promise.all(panel.getAnimations().map((motion) => motion.finished)))
    }
    const menu = page.getByRole('complementary')
    const frame = await boxOf(menu)
    const bar = await boxOf(statusBlock(menu))
    const facts = await menuFacts(menu)
    const where = `${width} px`

    expect(Math.abs(bar.x), `left: ${where}`).toBeLessThan(0.5)
    expect(Math.abs(bar.width - frame.width), `width: ${where}`).toBeLessThan(0.5)
    // The phone page squeezes its button to the least height, and never shows it beside the bar.
    const tolerance = width < 768 ? 2 : 0.5
    expect(Math.abs(bar.height - button.height), `height: ${where}`).toBeLessThanOrEqual(tolerance)
    for (const middle of facts.words) {
      const off = Math.abs(middle - (frame.x + frame.width / 2))
      expect(off, `wordmark: ${where}`).toBeLessThanOrEqual(1)
    }
    expect(facts.whole, `whole entries: ${where}`).toBeGreaterThanOrEqual(entries)
  }
})
