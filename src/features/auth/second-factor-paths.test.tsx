// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok, refused } from '../../test/panel-api'
import {
  NEEDS_FACTOR,
  SETUP,
  STATE,
  openPanel,
  resetBrowser,
} from '../../test/second-factor-harness'
import { GOOGLE_ATTEMPT_KEY } from './google-sign-in'
import { GOOGLE_CALLBACK_ROUTE, LOGIN_ROUTE, MAGIC_LINK_ROUTE, SECOND_FACTOR_ROUTE } from './routes'

const SLOW = { timeout: 8000 }
const NO_PANEL = refused(403, 'no_panel_access')
const LOGIN = 'POST /api/v1/staff/auth/login'
const LINK = 'POST /api/v1/staff/auth/magic-link/verify'
const GOOGLE = 'POST /api/v1/auth/google'
type Answer = ReturnType<typeof refused>

const shows = (view: string) =>
  waitFor(
    () => expect((document.querySelector('[data-panel]') as HTMLElement).dataset.panel).toBe(view),
    SLOW,
  )
const press = async (name: string) =>
  fireEvent.click(await screen.findByRole('button', { name }, SLOW))
const field = (name: string) => document.querySelector(`input[name="${name}"]`) as HTMLInputElement
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } })

async function withPassword(answer: Answer) {
  const panel = openPanel(LOGIN_ROUTE, { [LOGIN]: answer, [STATE]: ok(SETUP) })
  await press('Continuar con correo')
  await shows('email')
  type('email', 'ana@praza.es')
  type('password', 'a-long-password')
  fireEvent.submit(field('email').form as HTMLFormElement)
  return panel
}

async function withMailCode(answer: Answer) {
  const panel = openPanel(LOGIN_ROUTE, {
    'POST /api/v1/staff/auth/magic-link': ok(undefined, 202),
    [LINK]: answer,
    [STATE]: ok(SETUP),
  })
  await press('Continuar con correo')
  await shows('email')
  await press('Entrar con un enlace por email')
  await shows('magic')
  type('email', 'ana@praza.es')
  await press('Enviar enlace mágico')
  await shows('sent')
  screen
    .getAllByRole('textbox', { name: /^Dígito / })
    .forEach((box, index) => fireEvent.change(box, { target: { value: String(index) } }))
  return panel
}

async function withMailLink(answer: Answer) {
  window.history.replaceState(null, '', `${MAGIC_LINK_ROUTE}#token=abc123`)
  return openPanel(MAGIC_LINK_ROUTE, { [LINK]: answer, [STATE]: ok(SETUP) })
}

async function withGoogle(answer: Answer) {
  const attempt = { state: 'state-1', nonce: 'nonce-1', verifier: 'v'.repeat(43) }
  sessionStorage.setItem(GOOGLE_ATTEMPT_KEY, JSON.stringify(attempt))
  window.history.replaceState(null, '', `${GOOGLE_CALLBACK_ROUTE}?code=code-1&state=state-1`)
  return openPanel(GOOGLE_CALLBACK_ROUTE, { [GOOGLE]: answer, [STATE]: ok(SETUP) })
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  cleanup()
  resetBrowser()
})

describe.each([
  ['the password', withPassword, /No pudimos iniciar sesión/],
  ['the mail code', withMailCode, 'Esta cuenta no tiene acceso al panel'],
  ['the mail link', withMailLink, 'Esta cuenta no tiene acceso al panel'],
  ['Google', withGoogle, 'Esta cuenta no está en el equipo'],
])('a sign-in with %s', (_name, signIn, noAccess) => {
  it('goes to the second step when the owner needs one', async () => {
    const { arrivesAt } = await signIn(NEEDS_FACTOR)
    await arrivesAt(SECOND_FACTOR_ROUTE)
    expect(await screen.findByRole('button', { name: /App de autenticación/ })).toBeTruthy()
    expect(screen.queryByText(noAccess)).toBeNull()
  }, 30_000)

  it('still says that there is no access after a plain 403', async () => {
    const { router, sent } = await signIn(NO_PANEL)
    expect((await screen.findAllByText(noAccess, {}, SLOW)).length).toBeGreaterThan(0)
    expect(router.state.location.pathname).not.toBe(SECOND_FACTOR_ROUTE)
    expect(sent(STATE)).toHaveLength(0)
  }, 30_000)
})
