// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import {
  AUDIT_ROUTE,
  BAR_ROUTE,
  CONSOLE_ROUTE,
  CUSTOMERS_ROUTE,
  DASHBOARD_ROUTE,
  HOURS_ROUTE,
  KITCHEN_ROUTE,
  LOGIN_ROUTE,
  ORDERS_ROUTE,
  PIN_NEW_ROUTE,
  SWITCH_ROUTE,
} from '../features/auth/routes'
import { DESKTOP_QUERY } from '../features/dashboard/use-compact'
import { meBody } from '../test/me-body'
import { ROW } from '../test/orders-api'
import { PULPO } from '../test/stock-api'

const OWNER = meBody({
  permissions: [
    'orders.view',
    'stock.manage',
    'customers.view',
    'settings.manage',
    'catalog.manage',
    'reports.view',
  ],
})
const OTHER_ID = 'b2000000-0000-4000-8000-000000000002'
const OTHER = meBody({
  staff_id: OTHER_ID,
  display_name: 'Brais Otero',
  role: 'floor',
  permissions: ['orders.view'],
})

const ENTER = '[data-motion="enter"]'

type Server = ReturnType<typeof stubServer>
let server: Server

/**
 * The API behind the panel. After `hold()` only the sign-in guard is still answered, every other
 * GET waits until `release()`: the next page is open, its data is pending.
 */
function stubServer() {
  const state = { me: OWNER as Record<string, unknown> | null, orders: 2, stock: 1 }
  let holding = false
  let navigating = () => false
  let waiting: (() => void)[] = []

  const answer = (path: string): Response => {
    const [route] = path.split('?')
    if (route.endsWith('/auth/me')) {
      return state.me ? Response.json(state.me) : new Response(null, { status: 401 })
    }
    if (route.endsWith('/auth/people')) {
      const person = { id: OTHER_ID, display_name: 'Brais Otero', role_name: 'Sala' }
      return Response.json({ people: [{ ...person, is_self: false }] })
    }
    if (route === '/api/v1/orders') {
      const data = Array.from({ length: state.orders }, (_, index) => ({
        ...ROW,
        id: `order-${index}`,
        number: String(index + 1),
      }))
      return Response.json({ data, next_cursor: null })
    }
    if (route === '/api/v1/stock') {
      const items = Array.from({ length: state.stock }, (_, index) => ({
        ...PULPO,
        id: `item-${index}`,
      }))
      return Response.json({ items })
    }
    return new Response(null, { status: 404 })
  }

  const fetcher = async (path: string, init?: RequestInit): Promise<Response> => {
    if (init?.method === 'POST') {
      if (path.endsWith('/auth/logout')) state.me = null
      if (path.endsWith('/auth/switch')) state.me = OTHER
      return new Response(null, { status: 204 })
    }
    const isGuard = path.endsWith('/auth/me') && navigating()
    if (holding && !isGuard) await new Promise<void>((resolve) => waiting.push(resolve))
    return answer(path)
  }
  vi.stubGlobal('fetch', vi.fn(fetcher))

  return {
    state,
    hold() {
      holding = true
    },
    /** Says when a route loader is at work, so that its own question to the API is not held. */
    guardsWhile(check: () => boolean) {
      navigating = check
    },
    async release() {
      holding = false
      const held = waiting
      waiting = []
      await act(async () => held.forEach((resolve) => resolve()))
    },
  }
}

/** The screen: wide enough for the menu beside the content or a phone, both without animations. */
function stubScreen(wide: boolean) {
  vi.stubGlobal('scrollTo', () => undefined)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') || (wide && query === DESKTOP_QUERY),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
}

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  server.guardsWhile(() => router.state.navigation.state !== 'idle')
  render(<RouterProvider router={router} />)
  /** Waits for the route, then lets React draw it: the router knows it before the page does. */
  const at = async (route: string) => {
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(route)
      expect(router.state.navigation.state).toBe('idle')
    })
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
  }
  const go = async (to: string | number) => {
    await act(async () => {
      await (typeof to === 'number' ? router.navigate(to) : router.navigate(to))
    })
  }
  return { at, go }
}

const mainNav = () => document.querySelector('aside nav[aria-label="Principal"]')
const findMenu = () => mainNav()?.closest('aside') ?? null

function menuNow(): HTMLElement {
  const menu = findMenu()
  if (!menu) throw new Error('The page has no menu')
  return menu
}

const links = () =>
  [...(findMenu()?.querySelectorAll<HTMLAnchorElement>('nav a') ?? [])].map((link) => ({
    link,
    label: link.textContent.replace(/\d+$/, ''),
    count: /\d+$/.exec(link.textContent)?.[0],
    current: link.getAttribute('aria-current') === 'page',
  }))
const labels = () => links().map(({ label }) => label)
const countOf = (label: string) => links().find((entry) => entry.label === label)?.count
const marked = () => links().flatMap(({ label, current }) => (current ? [label] : []))

function choose(label: string) {
  const entry = links().find((candidate) => candidate.label === label)
  if (!entry) throw new Error(`The menu has no entry "${label}"`)
  fireEvent.click(entry.link)
}

const menuShows = (name: string) =>
  waitFor(() => expect(menuNow().textContent).toContain(name), { timeout: 2000 })

/** Calls `check` after every change of the page and collects each different problem it names. */
function watch(check: () => string | undefined) {
  const problems = new Set<string>()
  const look = () => {
    const problem = check()
    if (problem) problems.add(problem)
  }
  const observer = new MutationObserver(look)
  observer.observe(document.body, { childList: true, subtree: true, characterData: true })
  return () => {
    look()
    observer.disconnect()
    return [...problems]
  }
}

/** Names what is left of the first person once somebody else is signed in. */
const leftOfOwner = () => {
  if (server.state.me !== OTHER) return undefined
  const text = findMenu()?.textContent ?? ''
  return ['Ana Ruiz', 'Clientes', 'Datos del bar'].find((part) => text.includes(part))
}

beforeEach(() => {
  document.cookie = 'bp_csrf=test'
  server = stubServer()
  stubScreen(true)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the menu on a page change', () => {
  it('stays the same element with its entries, name and scroll position while pages load', async () => {
    const { at } = open(DASHBOARD_ROUTE)
    await menuShows('Ana Ruiz')
    await waitFor(() => expect(countOf('Stock')).toBe('1'))
    const menu = menuNow()
    const entries = labels()
    expect(entries).toContain('Clientes')
    const box = mainNav()?.closest('[class*="overflow-y-auto"]')
    if (!box) throw new Error('The menu has no scroll box')
    box.scrollTop = 120

    const stop = watch(() => {
      const faults = [
        findMenu() !== menu && 'menu replaced',
        labels().join() !== entries.join() && 'entries missing',
        !findMenu()?.textContent.includes('Ana Ruiz') && 'name missing',
      ]
      return faults.filter(Boolean).join(', ') || undefined
    })
    // A page with the shell of its own, a section page, a bar settings page, and back.
    const steps = [
      ['Clientes', CUSTOMERS_ROUTE],
      ['Pedidos', ORDERS_ROUTE],
      ['Datos del bar', BAR_ROUTE],
      ['Resumen', DASHBOARD_ROUTE],
    ] as const
    const seen: unknown[] = []
    for (const [label, route] of steps) {
      server.hold()
      choose(label)
      await at(route)
      seen.push([label, marked(), box.isConnected && box.scrollTop])
      await server.release()
      await waitFor(() => expect(marked()).toEqual([label]))
    }

    expect(stop()).toEqual([])
    expect(seen).toEqual(steps.map(([label]) => [label, [label], 120]))
  })

  it('refreshes the counts and shows the old ones until the new ones arrive', async () => {
    const { at } = open(DASHBOARD_ROUTE)
    await waitFor(() => expect([countOf('Pedidos'), countOf('Stock')]).toEqual(['2', '1']))

    server.state.orders = 5
    server.state.stock = 3
    const shown = new Set<string>()
    const stop = watch(() => {
      shown.add(`${countOf('Pedidos')} ${countOf('Stock')}`)
      return undefined
    })
    server.hold()
    choose('Clientes')
    await at(CUSTOMERS_ROUTE)
    const pending = [countOf('Pedidos'), countOf('Stock')]
    await server.release()
    await waitFor(() => expect([countOf('Pedidos'), countOf('Stock')]).toEqual(['5', '3']))
    stop()

    expect(pending).toEqual(['2', '1'])
    expect([...shown].filter((counts) => counts.includes('undefined'))).toEqual([])
  })

  it('plays the enter motion on the content only, in a fresh element for each page', async () => {
    const { at } = open(DASHBOARD_ROUTE)
    await menuShows('Ana Ruiz')
    const before = screen.getByRole('main').closest(ENTER)
    choose('Clientes')
    await at(CUSTOMERS_ROUTE)
    await menuShows('Ana Ruiz')

    const after = screen.getByRole('main').closest(ENTER)
    expect(after !== null, 'the content plays the motion').toBe(true)
    expect(after !== before, 'the content sits in a fresh element').toBe(true)
    expect(menuNow().closest(ENTER) === null, 'the menu is outside the motion').toBe(true)
  })
})

describe('a link inside a page', () => {
  it('opens the hours from Resumen without loading the app again', async () => {
    server.state.me = meBody({ permissions: ['hours.manage'] })
    const { at } = open(DASHBOARD_ROUTE)
    await menuShows('Ana Ruiz')
    const menu = menuNow()

    const reloads = fireEvent.click(screen.getByRole('link', { name: 'Editar horario' }))
    expect(reloads, 'the browser loads the whole app again').toBe(false)
    await at(HOURS_ROUTE)
    expect(findMenu() === menu, 'the menu is the same element').toBe(true)
  })
})

describe('the menu after another person signs in', () => {
  it('shows nothing of the previous person after a user switch', async () => {
    const { at, go } = open(DASHBOARD_ROUTE)
    await menuShows('Ana Ruiz')
    await go(SWITCH_ROUTE)
    fireEvent.click(await screen.findByRole('button', { name: /Brais Otero/ }))
    await screen.findByRole('heading', { name: 'Hola, Brais Otero' })

    const stop = watch(leftOfOwner)
    server.hold()
    for (const key of '1234') fireEvent.keyDown(document, { key })
    await at(DASHBOARD_ROUTE)
    await server.release()
    await menuShows('Brais Otero')

    expect(stop()).toEqual([])
    expect(labels()).toContain('Pedidos')
  })

  it('shows nothing of the previous person after signing out', async () => {
    const { at, go } = open(DASHBOARD_ROUTE)
    await menuShows('Ana Ruiz')
    fireEvent.click(within(menuNow()).getByRole('button', { name: 'Cerrar sesión' }))
    await at(LOGIN_ROUTE)
    expect(findMenu()).toBeNull()

    server.state.me = OTHER
    const stop = watch(leftOfOwner)
    server.hold()
    await go(DASHBOARD_ROUTE)
    await at(DASHBOARD_ROUTE)
    await server.release()
    await menuShows('Brais Otero')

    expect(stop()).toEqual([])
    expect(labels()).toContain('Pedidos')
  })
})

describe('a page without permission', () => {
  it.each([
    ['the route guard refuses', CUSTOMERS_ROUTE, ['orders.view']],
    ['only the page itself refuses', AUDIT_ROUTE, ['orders.view', 'staff.manage']],
  ])('shows "Sin acceso" beside the menu when %s', async (_, route, permissions) => {
    server.state.me = meBody({ permissions })
    const { at } = open(route)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
    await menuShows('Ana Ruiz')

    choose('Pedidos')
    await at(ORDERS_ROUTE)
    expect(await screen.findByRole('heading', { level: 1, name: 'Pedidos' })).toBeTruthy()
    expect(screen.queryByText('Sin acceso')).toBeNull()
  })
})

describe('the menu on the phone', () => {
  const button = () => screen.getByRole('button', { name: 'Menú' })
  const drawer = () => screen.queryByRole('dialog', { name: 'Menú principal' })

  async function openDrawer() {
    await screen.findByRole('button', { name: 'Menú' })
    fireEvent.click(button())
    expect(drawer()).not.toBeNull()
  }

  it('closes after choosing a page and stays closed on the way back', async () => {
    stubScreen(false)
    const { at, go } = open(DASHBOARD_ROUTE)
    await openDrawer()
    await menuShows('Ana Ruiz')
    choose('Pedidos')
    await at(ORDERS_ROUTE)
    await waitFor(() => expect(drawer()).toBeNull())

    await go(-1)
    await at(DASHBOARD_ROUTE)
    expect(drawer()).toBeNull()
    expect(button().getAttribute('aria-expanded')).toBe('false')
  })

  it('has the entries and the name while the next page loads, outside the enter motion', async () => {
    stubScreen(false)
    const { at } = open(DASHBOARD_ROUTE)
    await openDrawer()
    await menuShows('Ana Ruiz')
    const entries = labels()
    server.hold()
    choose('Pedidos')
    await at(ORDERS_ROUTE)
    await waitFor(() => expect(drawer()).toBeNull())
    const barInMotion = button().closest(ENTER) !== null
    const contentInMotion = screen.getByRole('main').closest(ENTER) !== null
    await openDrawer()

    expect(labels()).toEqual(entries)
    expect(menuNow().textContent).toContain('Ana Ruiz')
    expect({ barInMotion, contentInMotion }).toEqual({ barInMotion: false, contentInMotion: true })
  })
})

describe('a page that has no menu', () => {
  it.each([CONSOLE_ROUTE, KITCHEN_ROUTE, PIN_NEW_ROUTE, SWITCH_ROUTE])(
    '%s has none, also when opened from a page with the menu',
    async (route) => {
      const { at, go } = open(DASHBOARD_ROUTE)
      await menuShows('Ana Ruiz')
      await go(route)
      await at(route)
      expect(await screen.findByRole('main')).toBeTruthy()
      expect(findMenu()).toBeNull()
      expect(screen.queryByRole('button', { name: 'Menú' })).toBeNull()

      await go(DASHBOARD_ROUTE)
      await menuShows('Ana Ruiz')
    },
  )
})
