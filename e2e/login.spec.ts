import { expect, test, type Locator, type Page, type Route } from '@playwright/test'
import { meBody } from './me-body'

/** After a sign-in the browser keeps the time of the last use, digits only, and nothing else. */
const ONLY_LAST_USE = { local: [['bp-last-use', expect.stringMatching(/^\d+$/)]], session: [] }

const browserStorage = (page: Page) =>
  page.evaluate(() => ({
    local: Object.entries(localStorage),
    session: Object.entries(sessionStorage),
  }))

const PHONE = { width: 390, height: 844 }
const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
}
// The API call and the login page share one address; the call is the POST. Only it is
// answered here: a GET (the page itself) goes on to the server.
const LOGIN_API = '**/api/v1/staff/auth/login'
const ME_API = '**/api/v1/staff/auth/me'
const LOGOUT_API = '**/api/v1/staff/auth/logout'
const SESSION_EXPIRED = JSON.stringify({
  error: { code: 'session_expired', message: 'Session expired' },
})
async function mockLogin(page: Page, answer: (route: Route) => Promise<void> | void) {
  await page.route(LOGIN_API, (route) =>
    route.request().method() === 'POST' ? answer(route) : route.fallback(),
  )
}

// The API's session is the cookies it sets. The tests keep it as one flag: a successful login
// sets it, and /me and logout answer from it the way the API does.
let apiSignedIn = false

// The staff API is never reached from these tests: every call is answered here.
test.beforeEach(async ({ page }) => {
  apiSignedIn = false
  await mockLogin(page, (route) => {
    apiSignedIn = true
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(SESSION),
    })
  })
  await page.route(ME_API, (route) =>
    apiSignedIn
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(meBody()),
        })
      : route.fulfill({ status: 401, contentType: 'application/json', body: SESSION_EXPIRED }),
  )
  await page.route(LOGOUT_API, (route) => {
    apiSignedIn = false
    return route.fulfill({ status: 204 })
  })
})
const COMPACT_WIDTHS = [320, 390, 768, 1024, 1279]
const DESKTOP_WIDTHS = [1280, 1440]

async function openLogin(page: Page) {
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()
}

/** The four computed colours that make up a control's rest or hover look. */
async function visual(locator: Locator) {
  return locator.evaluate((element) => {
    const styles = getComputedStyle(element)
    return {
      color: styles.color,
      background: styles.backgroundColor,
      border: styles.borderColor,
      shadow: styles.boxShadow,
    }
  })
}

/**
 * The block colour of a computed box-shadow. Tailwind composes several layers
 * (inset, ring, offset, ring, shadow); the block shadow is the last colour.
 */
function shadowColour(shadow: string) {
  return shadow.match(/rgba?\([^)]+\)/g)?.at(-1) ?? ''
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

  // The dark reference inverts the controls: a light surface on the dark page, with the
  // brand orange left for the block shadow instead of the fill.
  test('uses light control surfaces on the dark page', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Activar modo noche' }).click()
    await page.mouse.move(4, 4)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')

    const primary = page.getByRole('button', { name: 'Continuar con correo' })
    const rest = await visual(primary)
    expect(luminance(rest.background), 'button fill is light').toBeGreaterThan(0.6)
    expect(luminance(rest.color), 'button text is dark').toBeLessThan(0.1)
    expect(shadowColour(rest.shadow), 'button shadow is brand orange').toBe('rgb(232, 137, 43)')

    const toggle = page.getByRole('button', { name: 'Activar modo día' })
    const toggleRest = await visual(toggle)
    expect(luminance(toggleRest.background), 'toggle fill is light').toBeGreaterThan(0.6)
    expect(shadowColour(toggleRest.shadow), 'toggle shadow is brand orange').toBe(
      'rgb(232, 137, 43)',
    )
  })
})

test.describe('theme preference', () => {
  /** One frame of the page, so a change the browser made to the system has reached the page. */
  const nextFrame = (page: Page) =>
    page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))

  test('follows a light system on the first visit', async ({ page }) => {
    await openLogin(page)

    await expect(page.getByRole('button', { name: 'Activar modo noche' })).toBeVisible()
    await expect(page.locator('html')).not.toHaveAttribute('data-theme')
  })

  test('follows a live system change while no choice is saved', async ({ page }) => {
    await openLogin(page)

    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
    await expect(page.getByRole('button', { name: 'Activar modo día' })).toBeVisible()

    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('html')).not.toHaveAttribute('data-theme')
  })

  test('keeps a saved choice when the system changes', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Activar modo noche' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
    expect(await page.evaluate(() => localStorage.getItem('praza-theme'))).toBe('night')

    for (const colorScheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme })
      // Guard the guard: the emulated system really changed, and the page has had a frame.
      expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(
        colorScheme === 'dark',
      )
      await nextFrame(page)
      await expect(page.locator('html'), `after the system turns ${colorScheme}`).toHaveAttribute(
        'data-theme',
        'night',
      )
    }
  })

  test.describe('with a dark system', () => {
    test.use({ colorScheme: 'dark' })

    test('follows a dark system on the first visit', async ({ page }) => {
      await openLogin(page)

      await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
      await expect(page.getByRole('button', { name: 'Activar modo día' })).toBeVisible()
    })

    test("remembers the visitor's choice across a reload", async ({ page }) => {
      await openLogin(page)
      await page.getByRole('button', { name: 'Activar modo día' }).click()
      await expect(page.locator('html')).not.toHaveAttribute('data-theme')
      expect(await page.evaluate(() => localStorage.getItem('praza-theme'))).toBe('day')

      await page.reload()

      // The label shows that the page has drawn again before the attribute is checked.
      await expect(page.getByRole('button', { name: 'Activar modo noche' })).toBeVisible()
      await expect(page.locator('html')).not.toHaveAttribute('data-theme')
    })

    test('ignores a stored value that is not a theme', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('praza-theme', 'blue'))
      await openLogin(page)

      await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
    })
  })
})

test.describe('artwork colours', () => {
  // The reference sheet prints the illustration on its own palette: cream and
  // orange keep the drawing visible, so those figures never change. Only the
  // shapes drawn straight on the paper do — the arcs recede into the dark page,
  // the ink accents and the outline turn gold and cream, and the badge flips to
  // an orange plate with a dark label.
  const ARTWORK_PAINT: Record<
    'day' | 'night',
    Record<string, { fill?: string; stroke?: string }>
  > = {
    day: {
      arcs: { stroke: 'rgb(221, 212, 196)' },
      squiggle: { stroke: 'rgb(28, 26, 23)' },
      outline: { stroke: 'rgb(28, 26, 23)' },
      banner: { fill: 'rgb(28, 26, 23)' },
      badge: { fill: 'rgb(28, 26, 23)' },
      'badge-label': { fill: 'rgb(232, 137, 43)' },
      awning: { fill: 'rgb(154, 78, 18)' },
    },
    night: {
      arcs: { stroke: 'rgb(52, 48, 42)' },
      squiggle: { stroke: 'rgb(227, 169, 59)' },
      outline: { stroke: 'rgb(239, 231, 216)' },
      banner: { fill: 'rgb(227, 169, 59)' },
      badge: { fill: 'rgb(232, 137, 43)' },
      'badge-label': { fill: 'rgb(28, 26, 23)' },
      awning: { fill: 'rgb(154, 78, 18)' },
    },
  }

  for (const theme of ['day', 'night'] as const) {
    test(`matches the ${theme} reference colours`, async ({ page }) => {
      await openLogin(page)
      if (theme === 'night') await page.getByRole('button', { name: 'Activar modo noche' }).click()

      for (const [part, paints] of Object.entries(ARTWORK_PAINT[theme])) {
        for (const [property, expected] of Object.entries(paints)) {
          const actual = await page
            .locator(`[data-part="${part}"]`)
            .first()
            .evaluate(
              (element, name) => getComputedStyle(element)[name as 'fill' | 'stroke'],
              property,
            )
          expect(actual, `${part} ${property} in the ${theme} theme`).toBe(expected)
        }
      }
    })
  }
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

/** Every block of text must wrap inside its box, never be cut off by it. */
async function clippedText(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('h1, p, button')]
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .map((element) => element.textContent?.trim().slice(0, 40) ?? ''),
  )
}

test.describe('zoom', () => {
  // Browser zoom shrinks the CSS viewport: 200% of a 1280x800 window is 640x400 CSS px.
  const ZOOM_CASES = [
    { window: '1280x800', width: 640, height: 400 },
    { window: '1440x900', width: 720, height: 450 },
    { window: '1920x1080', width: 960, height: 540 },
    // 2560 wide at 200% is still 1280 CSS px, i.e. exactly the desktop breakpoint.
    { window: '2560x1440', width: 1280, height: 720 },
  ]

  for (const { window, width, height } of ZOOM_CASES) {
    test(`keeps the page usable at 200% zoom on ${window}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await openLogin(page)

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `horizontal overflow at 200% zoom on ${window}`).toBeLessThanOrEqual(0)
      expect(await clippedText(page)).toEqual([])

      const primary = page.getByRole('button', { name: 'Continuar con correo' })
      await primary.scrollIntoViewIfNeeded()
      await expect(primary).toBeVisible()
      const box = await primary.boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(44)
    })
  }

  test('reflows at 400% zoom without sideways scrolling', async ({ page }) => {
    // 1.4.10 Reflow: 1280 CSS px of content at 400% zoom is a 320 px viewport.
    await page.setViewportSize({ width: 320, height: 256 })
    await openLogin(page)

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    expect(await clippedText(page)).toEqual([])
  })
})

test.describe('forced colors', () => {
  test.use({ forcedColors: 'active' })

  test('keeps the content, the artwork and the focus indicator visible', async ({ page }) => {
    await openLogin(page)

    // Guard the guard: prove the emulation is actually on, not silently ignored.
    expect(
      await page.evaluate(() => window.matchMedia('(forced-colors: active)').matches),
      'forced-colors emulation is active',
    ).toBe(true)

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continuar con correo' })).toBeVisible()

    // Decorative SVG is inline: it must still paint, and it must still be sized.
    const figure = page.locator('svg[data-figure]').first()
    await expect(figure).toBeVisible()
    const figureBox = await figure.boundingBox()
    expect(figureBox!.width).toBeGreaterThan(100)
    expect(figureBox!.height).toBeGreaterThan(100)

    // Tab reaches the toggle and the primary action; focus must stay visible.
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    const focus = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null
      if (!element) return null
      const styles = getComputedStyle(element)
      return {
        name: element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '',
        outlineStyle: styles.outlineStyle,
        outlineWidth: Number.parseFloat(styles.outlineWidth),
      }
    })

    expect(focus?.name).toContain('Continuar con correo')
    expect(focus?.outlineStyle).not.toBe('none')
    expect(focus?.outlineWidth).toBeGreaterThan(0)
  })
})

test.describe('pointer affordance', () => {
  test('every enabled control shows a pointer cursor', async ({ page }) => {
    await openLogin(page)

    const controls = await page.evaluate(() =>
      [...document.querySelectorAll('button')].map((button) => ({
        name: button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '',
        disabled: (button as HTMLButtonElement).disabled,
        cursor: getComputedStyle(button).cursor,
      })),
    )

    expect(controls.length).toBeGreaterThan(0)
    for (const control of controls) {
      expect(control.cursor, `${control.name}`).toBe(control.disabled ? 'not-allowed' : 'pointer')
    }
  })

  // The design rule: hovering a control shows its active version. The fill and the
  // text swap places, and the block shadow takes the colour the fill had at rest.
  for (const name of ['Continuar con correo', 'Activar modo noche']) {
    test(`inverts "${name}" on hover`, async ({ page }) => {
      await openLogin(page)
      const control = page.getByRole('button', { name })
      const rest = await visual(control)

      await control.hover()
      const hover = await visual(control)

      expect(hover.background, 'hovered fill').toBe(rest.color)
      expect(hover.color, 'hovered text').toBe(rest.background)
      expect(hover.border, 'hovered border follows the text').toBe(rest.background)
      expect(shadowColour(hover.shadow), 'hovered shadow').toBe(rest.background)
      expect(shadowColour(rest.shadow), 'resting shadow').toBe(rest.color)
    })
  }

  for (const name of ['Iniciar sesión', 'Entrar con un enlace por email']) {
    test(`inverts "${name}" on hover in the email view`, async ({ page }) => {
      await openLogin(page)
      await page.getByRole('button', { name: 'Continuar con correo' }).click()
      const control = page.getByRole('button', { name, exact: true })
      const rest = await visual(control)

      await control.hover()
      const hover = await visual(control)

      expect(hover.background, 'hovered fill').toBe(rest.color)
      expect(hover.color, 'hovered text').toBe(rest.background)
      expect(shadowColour(hover.shadow), 'hovered shadow').toBe(rest.background)
    })
  }

  test('leaves the disabled control without a hover treatment', async ({ page }) => {
    await openLogin(page)
    const disabled = page.getByRole('button', { name: 'Continuar con PIN' })
    const rest = await visual(disabled)

    await disabled.hover({ force: true })
    const hover = await visual(disabled)

    expect(hover.background).toBe(rest.background)
    expect(hover.color).toBe(rest.color)
  })
})

declare global {
  interface Window {
    __viewTransitions?: number
  }
}

test.describe('theme animation', () => {
  /** Count the view transitions the page starts, before any app script runs. */
  async function countViewTransitions(page: Page) {
    await page.addInitScript(() => {
      window.__viewTransitions = 0
      const start = document.startViewTransition?.bind(document)
      if (!start) return
      document.startViewTransition = ((update: () => void) => {
        window.__viewTransitions = (window.__viewTransitions ?? 0) + 1
        return start(update)
      }) as typeof document.startViewTransition
    })
  }

  test('reveals the new theme with exactly one view transition', async ({ page }) => {
    await countViewTransitions(page)
    await openLogin(page)

    await page.getByRole('button', { name: 'Activar modo noche' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
    expect(await page.evaluate(() => window.__viewTransitions)).toBe(1)
  })

  test('still switches when the browser has no view transitions', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(document, 'startViewTransition', {
        value: undefined,
        configurable: true,
      })
    })
    await openLogin(page)

    await page.getByRole('button', { name: 'Activar modo noche' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
  })

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('switches instantly, without a view transition', async ({ page }) => {
      await countViewTransitions(page)
      await openLogin(page)

      await page.getByRole('button', { name: 'Activar modo noche' }).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
      expect(await page.evaluate(() => window.__viewTransitions)).toBe(0)
    })
  })
})

test.describe('view change', () => {
  test('slides the current panel out to the right, then the next one in from the right', async ({
    page,
  }) => {
    await openLogin(page)
    const panel = page.locator('[data-panel]')

    // Record the animation each motion state plays, so the check cannot race the 240 ms slide
    // on a busy machine.
    await panel.evaluate((el) => {
      const names: string[] = []
      ;(window as unknown as { __slide: string[] }).__slide = names
      new MutationObserver(() => names.push(getComputedStyle(el).animationName)).observe(el, {
        attributes: true,
        attributeFilter: ['data-motion'],
      })
    })

    await page.getByRole('button', { name: 'Continuar con correo' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __slide: string[] }).__slide))
      .toEqual(['panel-leave', 'panel-enter'])

    // Once it has arrived the panel sits still, fully opaque, with no sideways scroll.
    await expect.poll(() => panel.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    const scrolls = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(scrolls, 'sideways scroll').toBe(false)
  })

  test('slides to the magic link view and back to the password view', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
    await expect(page.getByRole('button', { name: 'Enviar enlace mágico' })).toBeVisible()
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Volver' }).click()
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible()
  })

  test('uses the same slide to come back', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible()

    await page.getByRole('button', { name: 'Volver' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continuar con correo' })).toBeVisible()
  })

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('changes view without a slide', async ({ page }) => {
      await openLogin(page)
      await page.getByRole('button', { name: 'Continuar con correo' }).click()

      await expect(page.locator('[data-panel]')).toHaveAttribute('data-motion', 'rest')
      await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible()
    })
  })
})

test.describe('touch press', () => {
  // A phone has no hover: pressing a control has to show the inverted look instead.
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  const pressed = async (page: Page, control: Locator) => {
    await control.scrollIntoViewIfNeeded()
    const box = (await control.boundingBox()) as {
      x: number
      y: number
      width: number
      height: number
    }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    return visual(control)
  }

  for (const name of ['Continuar con correo', 'Activar modo noche']) {
    test(`inverts "${name}" while it is pressed`, async ({ page }) => {
      await openLogin(page)
      const control = page.getByRole('button', { name })
      const rest = await visual(control)

      const press = await pressed(page, control)
      await page.mouse.up()

      expect(press.background, 'pressed fill').toBe(rest.color)
      expect(press.color, 'pressed text').toBe(rest.background)
    })
  }

  test('inverts the email view buttons while they are pressed', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    for (const name of ['Iniciar sesión', 'Entrar con un enlace por email', 'Volver']) {
      const control = page.getByRole('button', { name, exact: true })
      await expect(control).toBeVisible()
      await page.waitForTimeout(400)
      const rest = await visual(control)

      const press = await pressed(page, control)
      await page.mouse.up()

      expect(press.color, `${name} text`).not.toBe(rest.color)
    }
  })
})

test.describe('link sent view', () => {
  // The request endpoint answers 202 for any email, as the blueprint says.
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/staff/auth/magic-link', (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 202 }) : route.fallback(),
    )
  })

  test('follows the magic link form with the sent view and its actions', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
    // The password view's email field is still on screen while it leaves.
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByRole('button', { name: 'Enviar enlace mágico' }).click()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'sent')
    await expect(page.getByRole('heading', { level: 1, name: 'Revisa tu correo' })).toBeVisible()
    await expect(
      page.getByText(
        'Te hemos enviado un código y un enlace. Introduce el código o pulsa el enlace.',
      ),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reenviar en 60 s' })).toBeDisabled()
    await page.getByRole('button', { name: 'Usar contraseña' }).click()
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible()
  })

  test('Reenviar is held by its cooldown after the link is sent', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByRole('button', { name: 'Enviar enlace mágico' }).click()
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'sent')

    await expect(page.getByRole('button', { name: 'Reenviar en 60 s' })).toBeDisabled()
    await page.getByRole('button', { name: 'Volver' }).click()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
    await expect(page.getByRole('button', { name: 'Enviar enlace mágico' })).toBeVisible()
  })

  test('does not leave the magic link view with an empty email', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByRole('button', { name: 'Entrar con un enlace por email' }).click()
    await page.getByRole('button', { name: 'Enviar enlace mágico' }).click()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'magic')
  })
})

test.describe('login address', () => {
  test('is /login, and the old address leads there', async ({ page }) => {
    await page.goto('/auth/login')

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()
  })

  test('opens straight on the address, also after a reload', async ({ page }) => {
    await page.goto('/login')
    await page.reload()

    await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()
  })
})

test.describe('protected routes', () => {
  test('sends a signed-out visitor from /dashboard to the login page', async ({ page }) => {
    await page.goto('/dashboard')

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toHaveCount(0)
  })

  test('keeps the visitor signed in on a reload, because the API says so', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByLabel('Contraseña', { exact: true }).fill('una-clave-larga-1')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })

    expect(await browserStorage(page)).toEqual(ONLY_LAST_USE)
    await page.reload()

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeVisible()
  })

  test('sends a visitor whom the API no longer accepts from /dashboard to the sign-in', async ({
    page,
  }) => {
    apiSignedIn = false
    await page.goto('/dashboard')

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toHaveCount(0)
  })

  test('a signed-in visitor who opens the login address is sent to /dashboard', async ({
    page,
  }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByLabel('Contraseña', { exact: true }).fill('una-clave-larga-1')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })

    await page.goto('/login')

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
    await expect(page.getByLabel('Correo electrónico')).toHaveCount(0)
  })
})

test.describe('login API', () => {
  async function fillAndSubmit(page: Page, email = 'ana@praza.es', password = 'una-clave-larga-1') {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByLabel('Contraseña', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  }

  test('posts the credentials as JSON to /v1/staff/auth/login', async ({ page }) => {
    const request = page.waitForRequest(
      (request) =>
        request.method() === 'POST' &&
        new URL(request.url()).pathname === '/api/v1/staff/auth/login',
    )

    await fillAndSubmit(page, '  ana@praza.es  ')

    const sent = await request
    expect(sent.method()).toBe('POST')
    expect(sent.headers()['content-type']).toContain('application/json')
    expect(sent.postDataJSON()).toEqual({
      email: 'ana@praza.es',
      password: 'una-clave-larga-1',
      remember_device: false,
    })
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
  })

  test('tells a wrong password in a toast, with no view swap and no slide', async ({ page }) => {
    await mockLogin(page, (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' },
        }),
      }),
    )
    await page.goto('/login')
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByLabel('Contraseña', { exact: true }).fill('una-clave-larga-1')
    const panel = page.locator('[data-panel]')
    await expect(panel).toHaveAttribute('data-panel', 'email')
    await expect(panel).not.toHaveAttribute('data-motion', 'leave')
    // Record every panel or motion change from here on: a refusal must cause none.
    await page.evaluate(() => {
      const seen: string[] = []
      ;(window as unknown as { seen: string[] }).seen = seen
      const target = document.querySelector('[data-panel]') as Element
      new MutationObserver(() =>
        seen.push(`${target.getAttribute('data-panel')}/${target.getAttribute('data-motion')}`),
      ).observe(target, { attributes: true, attributeFilter: ['data-panel', 'data-motion'] })
    })

    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()

    const toast = page.getByRole('alert')
    await expect(toast).toHaveText(/Correo o contraseña incorrectos\./)
    await expect(toast).toBeVisible()
    await expect(panel).toHaveAttribute('data-panel', 'email')
    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([])
    await expect(page.getByLabel('Correo electrónico')).toHaveValue('ana@praza.es')
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveValue('')
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeFocused()
    // Both fields are outlined in the error colour until the next try.
    for (const label of ['Correo electrónico', 'Contraseña']) {
      const field = page.getByLabel(label, { exact: true })
      await expect(field).toHaveAttribute('aria-invalid', 'true')
      expect(await field.evaluate((element) => getComputedStyle(element).borderColor)).toBe(
        'rgb(156, 47, 36)',
      )
    }
    await page.getByLabel('Contraseña', { exact: true }).fill('otra-clave-larga-2')
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.locator('body')).not.toContainText('INVALID_CREDENTIALS')
  })

  test('leaves the fields alone when the refusal is only the rate limit', async ({ page }) => {
    await mockLogin(page, (route) => route.fulfill({ status: 429, body: '{}' }))
    await fillAndSubmit(page)
    await expect(page.getByRole('alert')).toBeVisible()

    await expect(page.getByLabel('Correo electrónico')).not.toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('Contraseña', { exact: true })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  test('clears the red when the visitor tries again', async ({ page }) => {
    await mockLogin(page, (route) => route.fulfill({ status: 401, body: '{}' }))
    await fillAndSubmit(page)
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    let answer!: () => void
    const gate = new Promise<void>((resolve) => {
      answer = resolve
    })
    await mockLogin(page, async (route) => {
      await gate
      await route.fulfill({ status: 401, body: '{}' })
    })

    await page.getByLabel('Contraseña', { exact: true }).fill('otra-clave-larga-2')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()

    await expect(page.getByLabel('Contraseña', { exact: true })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expect(page.getByLabel('Correo electrónico')).not.toHaveAttribute('aria-invalid', 'true')
    answer()
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  test('animates the toast in and out', async ({ page }) => {
    await mockLogin(page, (route) => route.fulfill({ status: 401, body: '{}' }))
    await fillAndSubmit(page)
    const toast = page.locator('[data-toast]')
    await expect(toast).toBeVisible()

    expect(await toast.evaluate((element) => getComputedStyle(element).animationName)).toBe(
      'toast-in',
    )
    await page.getByRole('button', { name: 'Cerrar aviso' }).click()
    await expect(toast).toHaveAttribute('data-leaving', '')
    expect(await toast.evaluate((element) => getComputedStyle(element).animationName)).toBe(
      'toast-out',
    )
    await expect(toast).toHaveCount(0)
  })

  test('removes the toast at once when the visitor prefers reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mockLogin(page, (route) => route.fulfill({ status: 401, body: '{}' }))
    await fillAndSubmit(page)
    await expect(page.locator('[data-toast]')).toBeVisible()

    await page.getByRole('button', { name: 'Cerrar aviso' }).click()

    await expect(page.locator('[data-toast]')).toHaveCount(0, { timeout: 300 })
  })

  test('closes the toast with its button', async ({ page }) => {
    await mockLogin(page, (route) => route.fulfill({ status: 401, body: '{}' }))
    await fillAndSubmit(page)
    await expect(page.getByRole('alert')).toBeVisible()

    await page.getByRole('button', { name: 'Cerrar aviso' }).click()

    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('keeps the toast inside the screen with the page gutter on a phone', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await mockLogin(page, (route) => route.fulfill({ status: 401, body: '{}' }))
    await fillAndSubmit(page)

    // Measure it once it has risen into place.
    await page
      .locator('[data-toast]')
      .evaluate((element) => Promise.all(element.getAnimations().map((a) => a.finished)))
    const box = await page.locator('[data-toast]').boundingBox()

    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(16)
    expect(box!.x + box!.width).toBeLessThanOrEqual(PHONE.width - 16)
    expect(box!.y + box!.height).toBeLessThanOrEqual(PHONE.height)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
  })

  test('uses the error colour on the toast in the day and the night theme', async ({ page }) => {
    await mockLogin(page, (route) => route.fulfill({ status: 401, body: '{}' }))
    await fillAndSubmit(page)

    const dayBorder = await page
      .locator('[data-toast]')
      .evaluate((element) => getComputedStyle(element).borderColor)
    await page.getByRole('button', { name: 'Activar modo noche' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
    const nightBorder = await page
      .locator('[data-toast]')
      .evaluate((element) => getComputedStyle(element).borderColor)

    expect(dayBorder).toBe('rgb(156, 47, 36)')
    expect(nightBorder).toBe('rgb(229, 130, 114)')
  })

  test('shows the rate limit message on a 429', async ({ page }) => {
    await mockLogin(page, (route) => route.fulfill({ status: 429, body: '{}' }))

    await fillAndSubmit(page)

    await expect(page.getByRole('alert')).toContainText('Demasiados intentos')
  })

  test('shows the unavailable message when the API cannot be reached', async ({ page }) => {
    await mockLogin(page, (route) => route.abort('connectionrefused'))

    await fillAndSubmit(page)

    await expect(page.getByRole('alert')).toContainText('No pudimos conectar')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('keeps the form busy while the API is slow, then plays the lock and lands', async ({
    page,
  }) => {
    let answer!: () => void
    const gate = new Promise<void>((resolve) => {
      answer = resolve
    })
    await mockLogin(page, async (route) => {
      await gate
      apiSignedIn = true
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(SESSION),
      })
    })

    await fillAndSubmit(page)
    const busy = page.getByRole('button', { name: 'Iniciando sesión...' })
    await expect(busy).toBeDisabled()
    await expect(busy).toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'email')
    await expect(page.locator('[data-lock]')).toHaveCount(0)

    answer()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'lock')
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
  })

  test('never leaves the session data in the page or in the browser storage', async ({ page }) => {
    await fillAndSubmit(page)
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })

    expect(await page.content()).not.toContain(SESSION.user.email)
    expect(await browserStorage(page)).toEqual(ONLY_LAST_USE)
    expect(await page.evaluate(() => document.cookie)).toBe('')
  })
})

test.describe('sign-in sequence', () => {
  async function submitPassword(page: Page) {
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByLabel('Contraseña', { exact: true }).fill('una-clave-larga-1')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  }

  test('opens the lock, shows the spinner, then lands on /dashboard', async ({ page }) => {
    await submitPassword(page)

    const panel = page.locator('[data-panel]')
    await expect(panel).toHaveAttribute('data-panel', 'lock')
    await expect(page.locator('[data-lock]')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Activar modo noche' })).toBeHidden()
    // The shackle rises above the icon frame while it opens: the svg must not clip it.
    expect(
      await page.locator('[data-lock]').evaluate((element) => getComputedStyle(element).overflow),
    ).toBe('visible')
    expect(
      await page
        .locator('[data-lock-shackle]')
        .evaluate((element) => getComputedStyle(element).animationName),
    ).toBe('lock-open')

    await expect(panel).toHaveAttribute('data-panel', 'loading')
    await expect(page.locator('[data-spinner]')).toBeVisible()
    await expect(page.getByText('Entrando...')).toBeVisible()

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeVisible()
  })

  test('leaves the theme toggle working after the sequence views', async ({ page }) => {
    await openLogin(page)
    await page.getByRole('button', { name: 'Activar modo noche' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')

    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await page.getByLabel('Correo electrónico').fill('ana@praza.es')
    await page.getByLabel('Contraseña', { exact: true }).fill('una-clave-larga-1')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()

    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'lock')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
  })

  test('the lock and spinner leave no sideways scroll on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await submitPassword(page)

    for (const view of ['lock', 'loading']) {
      await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', view)
      const scrolls = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      )
      expect(scrolls, `${view} scrolls sideways`).toBe(false)
    }
  })
})

test.describe('input validation', () => {
  async function openPasswordForm(page: Page) {
    await openLogin(page)
    await page.getByRole('button', { name: 'Continuar con correo' }).click()
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible()
  }

  test('shows generic errors and stays put for a bad email and a short password', async ({
    page,
  }) => {
    await openPasswordForm(page)
    await page.getByLabel('Correo electrónico').fill('test@<script>')
    await page.getByLabel('Contraseña', { exact: true }).fill('corta')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()

    await expect(page.getByRole('alert')).toHaveCount(2)
    await expect(page.getByRole('alert').first()).toHaveText(
      'Introduce un correo electrónico válido.',
    )
    await expect(page.getByLabel('Correo electrónico')).toBeFocused()
    await expect(page.locator('[data-panel]')).toHaveAttribute('data-panel', 'email')
    expect(page.url()).not.toContain('script')
  })

  test('does not turn a script in the email field into markup', async ({ page }) => {
    await openPasswordForm(page)
    await page.getByLabel('Correo electrónico').fill('<script>window.__xss = 1</script>')
    await page.getByLabel('Contraseña', { exact: true }).fill('una-clave-larga-1')
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()

    await expect(page.getByRole('alert')).toBeVisible()
    expect(
      await page.evaluate(() => (window as unknown as { __xss?: number }).__xss),
    ).toBeUndefined()
    expect(await page.locator('main script').count()).toBe(0)
  })
})
