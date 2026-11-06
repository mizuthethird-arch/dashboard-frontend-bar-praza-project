import { expect, test, type Page } from '@playwright/test'

const PHONE = { width: 390, height: 844 }
const COMPACT_WIDTHS = [320, 390, 768, 1024, 1279]
const DESKTOP_WIDTHS = [1280, 1440]

async function openLogin(page: Page) {
  await page.goto('/auth/login')
  await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()
}

/** WCAG 2.1 relative luminance of an rgb() colour string. */
function luminance(colour: string) {
  const channels = (colour.match(/\d+(?:\.\d+)?/g) ?? []).slice(0, 3).map(Number)
  const [r, g, b] = channels.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(foreground: string, background: string) {
  const lighter = Math.max(luminance(foreground), luminance(background))
  const darker = Math.min(luminance(foreground), luminance(background))
  return (lighter + 0.05) / (darker + 0.05)
}

test.describe('responsive layout', () => {
  for (const width of [...COMPACT_WIDTHS, ...DESKTOP_WIDTHS]) {
    test(`does not scroll sideways at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await openLogin(page)

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(0)
    })
  }

  test('stacks the form below the artwork below 1280px', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await openLogin(page)

    const band = await page.getByRole('img', { name: 'Bar Praza' }).boundingBox()
    const heading = await page.getByRole('heading', { level: 1 }).boundingBox()

    expect(band?.width).toBe(76)
    expect(heading!.y).toBeGreaterThan(band!.height)
    expect(heading!.x).toBeLessThan(120)
  })

  test('keeps the two-column split from 1280px', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await openLogin(page)

    const band = await page.getByRole('img', { name: 'Bar Praza' }).boundingBox()
    const heading = await page.getByRole('heading', { level: 1 }).boundingBox()

    expect(band?.width).toBe(130)
    expect(band!.height).toBeGreaterThan(800)
    expect(heading!.x).toBeGreaterThan(850)
  })
})

test.describe('accessibility', () => {
  test('declares the page language', async ({ page }) => {
    await openLogin(page)
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  })

  test('exposes one level-one heading and only labelled controls', async ({ page }) => {
    await openLogin(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

    for (const control of await page.getByRole('button').all()) {
      const name = (await control.getAttribute('aria-label')) ?? (await control.textContent())
      expect(name?.trim()).toBeTruthy()
    }
  })

  test('keeps the primary button readable in both themes', async ({ page }) => {
    await openLogin(page)
    const button = page.getByRole('button', { name: 'Continuar con correo' })

    for (const theme of ['day', 'night'] as const) {
      if (theme === 'night') await page.getByRole('button', { name: 'Activar modo noche' }).click()

      const { color, backgroundColor } = await button.evaluate((element) => {
        const styles = getComputedStyle(element)
        return { color: styles.color, backgroundColor: styles.backgroundColor }
      })
      expect(
        contrast(color, backgroundColor),
        `primary button contrast in the ${theme} theme`,
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('reaches the controls with the keyboard and skips the disabled one', async ({ page }) => {
    await openLogin(page)

    const reached: string[] = []
    for (let step = 0; step < 3; step += 1) {
      await page.keyboard.press('Tab')
      reached.push(
        await page.evaluate(() => {
          const element = document.activeElement as HTMLElement | null
          return element?.getAttribute('aria-label') ?? element?.textContent?.trim() ?? ''
        }),
      )
    }

    expect(reached[0]).toBe('Activar modo noche')
    expect(reached[1]).toContain('Continuar con correo')
    expect(reached).not.toContain('Continuar con PIN')
  })
})

test.describe('theme', () => {
  test('switches to night and back, keeping the label honest', async ({ page }) => {
    await openLogin(page)

    await page.getByRole('button', { name: 'Activar modo noche' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')

    await page.getByRole('button', { name: 'Activar modo día' }).click()
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'night')
  })
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('removes the transition on the primary button', async ({ page }) => {
    await openLogin(page)

    const duration = await page
      .getByRole('button', { name: 'Continuar con correo' })
      .evaluate((element) => getComputedStyle(element).transitionDuration)

    expect(Number.parseFloat(duration)).toBeLessThan(0.01)
  })
})
