// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok, refused } from '../../test/panel-api'
import {
  SECOND_FACTOR,
  SESSION,
  SETUP,
  STATE,
  openPanel,
  resetBrowser,
  stubDevice,
} from '../../test/second-factor-harness'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, SECOND_FACTOR_ROUTE } from './routes'

const TOTP = `POST ${SECOND_FACTOR}/totp`
const CONFIRM = `POST ${SECOND_FACTOR}/totp/confirm`
const KEY_OPTIONS = `POST ${SECOND_FACTOR}/passkey/options`
const KEY = `POST ${SECOND_FACTOR}/passkey`
const APP = { name: /App de autenticación/ }
const PASSKEY = { name: /Llave de acceso/ }
const DONE = ok({ ...SESSION, recovery_codes: ['AAAAA-BBBBB', 'CCCCC-DDDDD'] })
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })

type Panel = ReturnType<typeof openPanel>

const openSetup = (answers = {}) =>
  openPanel(SECOND_FACTOR_ROUTE, {
    [STATE]: ok(SETUP),
    [TOTP]: ok({ secret: 'ABCDEFGHIJ', otpauth_url: 'otpauth://totp/x' }),
    [CONFIRM]: DONE,
    [KEY_OPTIONS]: ok({ challenge: 'abc' }),
    [KEY]: DONE,
    ...answers,
  })

async function sendCode({ user }: Panel) {
  await user.click(await screen.findByRole('button', APP))
  await user.type(await screen.findByLabelText('Código de 6 cifras'), '123456')
  await user.click(button('Activar verificación'))
}

async function createKey({ user }: Panel) {
  await user.click(await screen.findByRole('button', PASSKEY))
  await user.type(await screen.findByLabelText('Nombre de la llave'), ' Mi móvil ')
  await user.click(button('Crear llave'))
}

/** The codes are shown first, and only "Terminar" opens the dashboard. */
async function finishWithCodes({ user, router, signIn, arrivesAt }: Panel) {
  expect(await screen.findByText('AAAAA-BBBBB')).toBeTruthy()
  expect(screen.getByText('CCCCC-DDDDD')).toBeTruthy()
  expect(router.state.location.pathname).toBe(SECOND_FACTOR_ROUTE)
  expect(button('Terminar').disabled).toBe(true)
  signIn()
  await user.click(screen.getByLabelText('Los he guardado en un lugar seguro'))
  expect(router.state.location.pathname).toBe(SECOND_FACTOR_ROUTE)
  await user.click(button('Terminar'))
  await arrivesAt(DASHBOARD_ROUTE)
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  stubDevice()
})
afterEach(() => {
  cleanup()
  resetBrowser()
})

describe('an owner without a second factor', () => {
  it('chooses between the app and a passkey', async () => {
    const { sent } = openSetup()
    expect(await screen.findByRole('button', APP)).toBeTruthy()
    expect(screen.getByRole('button', PASSKEY)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /recuperación/ })).toBeNull()
    expect([...sent(TOTP), ...sent(KEY_OPTIONS)]).toHaveLength(0)
  })

  it('sets up the app, keeps the codes and enters', async () => {
    const panel = openSetup()
    await panel.user.click(await screen.findByRole('button', APP))
    expect(await screen.findByRole('img', { name: /Código QR para tu app/ })).toBeTruthy()
    expect(screen.getByText('ABCD EFGH IJ')).toBeTruthy()
    await panel.user.type(screen.getByLabelText('Código de 6 cifras'), '123456')
    await panel.user.click(button('Activar verificación'))
    await finishWithCodes(panel)
    expect(panel.sent(CONFIRM)).toEqual([{ code: '123456' }])
  })

  it('sets up a passkey, keeps the codes and enters', async () => {
    const panel = openSetup()
    await createKey(panel)
    await finishWithCodes(panel)
    expect(panel.sent(KEY)).toEqual([{ label: 'Mi móvil', response: { id: 'new-key' } }])
  })

  it('can try again after a wrong code', async () => {
    const panel = openSetup({ [CONFIRM]: refused(400, 'invalid_code') })
    await sendCode(panel)
    expect(await screen.findByText(/El código no es válido/)).toBeTruthy()
    panel.routes[CONFIRM] = DONE
    await panel.user.click(button('Activar verificación'))
    expect(await screen.findByText('AAAAA-BBBBB')).toBeTruthy()
  })

  it('can try again after they cancel the passkey', async () => {
    const device = stubDevice()
    device.create.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'))
    const panel = openSetup()
    await createKey(panel)
    expect(await screen.findByText(/No se ha completado/)).toBeTruthy()
    expect(panel.sent(KEY)).toHaveLength(0)
    await panel.user.click(button('Crear llave'))
    expect(await screen.findByText('AAAAA-BBBBB')).toBeTruthy()
  })

  it('goes back to the login when the ten minutes are over', async () => {
    const over = refused(401, 'unauthorized')
    const panel = openSetup({ [CONFIRM]: over })
    await sendCode(panel)
    await panel.arrivesAt(LOGIN_ROUTE)
  })

  it('can change their mind, or go back to the login', async () => {
    const { user, arrivesAt } = openSetup()
    await user.click(await screen.findByRole('button', APP))
    await screen.findByLabelText('Código de 6 cifras')
    await user.click(button('Volver'))
    await user.click(screen.getByRole('button', PASSKEY))
    await user.click(button('Crear llave'))
    expect(await screen.findByText('Escribe un nombre para reconocer la llave.')).toBeTruthy()
    await user.click(button('Cancelar'))
    expect(screen.getByRole('button', APP)).toBeTruthy()
    await user.click(button('Volver'))
    await arrivesAt(LOGIN_ROUTE)
  })

  it('only offers the app in a browser without passkeys', async () => {
    vi.stubGlobal('PublicKeyCredential', undefined)
    openSetup()
    expect(await screen.findByRole('button', APP)).toBeTruthy()
    expect(screen.queryByRole('button', PASSKEY)).toBeNull()
  })
})
