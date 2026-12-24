// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok, refused } from '../../test/panel-api'
import {
  SESSION,
  STATE,
  VERIFY,
  openPanel,
  resetBrowser,
  stubDevice,
} from '../../test/second-factor-harness'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, SECOND_FACTOR_ROUTE } from './routes'

const KEY_OPTIONS = 'POST /api/v1/auth/passkey/options'
const KEY = 'POST /api/v1/auth/passkey'
const USE_KEY = 'Usar llave de acceso'
const verifyWith = (...methods: string[]) => ok({ step: 'verify', methods })
const boxes = () => screen.queryAllByRole('textbox', { name: /^Dígito / })
const typeCode = (code: string) =>
  boxes().forEach((box, index) => fireEvent.change(box, { target: { value: code[index] } }))

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  cleanup()
  resetBrowser()
})

describe('the second step of an owner with the app', () => {
  it('enters with the code of the app', async () => {
    const panel = openPanel(SECOND_FACTOR_ROUTE, {
      [STATE]: verifyWith('totp', 'recovery_code'),
      [VERIFY]: ok(SESSION),
    })
    expect(await screen.findByRole('heading', { name: 'Verificación en dos pasos' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: USE_KEY })).toBeNull()
    panel.signIn()
    typeCode('123456')
    await panel.arrivesAt(DASHBOARD_ROUTE)
    expect(panel.sent(VERIFY)).toEqual([{ code: '123456' }])
  })

  it('enters with a recovery code', async () => {
    const panel = openPanel(SECOND_FACTOR_ROUTE, {
      [STATE]: verifyWith('totp', 'recovery_code'),
      [VERIFY]: ok(SESSION),
    })
    await panel.user.click(
      await screen.findByRole('button', { name: 'Usar un código de recuperación' }),
    )
    await panel.user.type(screen.getByLabelText('Código de recuperación'), 'AAAAA-BBBBB')
    panel.signIn()
    await panel.user.click(screen.getByRole('button', { name: 'Entrar' }))
    await panel.arrivesAt(DASHBOARD_ROUTE)
    expect(panel.sent(VERIFY)).toEqual([{ recovery_code: 'AAAAA-BBBBB' }])
  })

  it.each([
    [refused(401, 'invalid_code'), /El código no es válido/],
    [refused(429, 'rate_limited'), /Demasiados intentos/],
    [refused(500, 'internal'), /No pudimos conectar con el servidor/],
  ])('stays and says why a code did not work', async (answer, words) => {
    const { router } = openPanel(SECOND_FACTOR_ROUTE, {
      [STATE]: verifyWith('totp'),
      [VERIFY]: answer,
    })
    await screen.findByRole('heading', { name: 'Verificación en dos pasos' })
    typeCode('123456')
    expect(await screen.findByText(words)).toBeTruthy()
    expect(screen.queryByText('server words')).toBeNull()
    expect(router.state.location.pathname).toBe(SECOND_FACTOR_ROUTE)
  })

  it('goes back to the login when the ten minutes are over', async () => {
    const { arrivesAt } = openPanel(SECOND_FACTOR_ROUTE, {
      [STATE]: verifyWith('totp'),
      [VERIFY]: refused(401, 'unauthorized'),
    })
    await screen.findByRole('heading', { name: 'Verificación en dos pasos' })
    typeCode('123456')
    await arrivesAt(LOGIN_ROUTE)
  })
})

describe('the second step of an owner with a passkey', () => {
  it('enters with the passkey, and shows no form for a code of the app', async () => {
    const device = stubDevice()
    const panel = openPanel(SECOND_FACTOR_ROUTE, {
      [STATE]: verifyWith('passkey', 'recovery_code'),
      [KEY_OPTIONS]: ok({ challenge: 'abc' }),
      [KEY]: ok(SESSION),
    })
    const useKey = await screen.findByRole('button', { name: USE_KEY })
    expect(boxes()).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Usar un código de recuperación' })).toBeTruthy()
    panel.signIn()
    await panel.user.click(useKey)
    await panel.arrivesAt(DASHBOARD_ROUTE)
    expect(device.get).toHaveBeenCalledTimes(1)
    expect(panel.sent(KEY)).toEqual([{ response: { id: 'known-key' } }])
  })

  it('offers the app and the passkey to an owner with both', async () => {
    stubDevice()
    openPanel(SECOND_FACTOR_ROUTE, { [STATE]: verifyWith('totp', 'passkey', 'recovery_code') })
    expect(await screen.findByRole('button', { name: USE_KEY })).toBeTruthy()
    expect(boxes()).toHaveLength(6)
  })

  it('stays when the person cancels, so they can try again', async () => {
    const device = stubDevice()
    device.get.mockRejectedValue(new DOMException('', 'NotAllowedError'))
    const { router, user, sent } = openPanel(SECOND_FACTOR_ROUTE, {
      [STATE]: verifyWith('passkey'),
      [KEY_OPTIONS]: ok({ challenge: 'abc' }),
    })
    await user.click(await screen.findByRole('button', { name: USE_KEY }))
    expect(await screen.findByText('Has cancelado o el tiempo se ha agotado.')).toBeTruthy()
    expect(router.state.location.pathname).toBe(SECOND_FACTOR_ROUTE)
    expect(sent(KEY)).toHaveLength(0)
  })
})

describe('the page of the second step', () => {
  it('goes back to the login without a first step', async () => {
    const { arrivesAt } = openPanel(SECOND_FACTOR_ROUTE, { [STATE]: refused(401, 'unauthorized') })
    await arrivesAt(LOGIN_ROUTE)
  })

  it('says so when the server does not answer', async () => {
    const { router, sent } = openPanel(SECOND_FACTOR_ROUTE, { [STATE]: refused(500, 'internal') })
    expect(await screen.findByText(/No pudimos conectar con el servidor/)).toBeTruthy()
    expect(router.state.location.pathname).toBe(SECOND_FACTOR_ROUTE)
    await waitFor(() => expect(sent(STATE)).toHaveLength(1))
  })

  it('can ask the server again, or go back to the login', async () => {
    const panel = openPanel(SECOND_FACTOR_ROUTE, { [STATE]: refused(500, 'internal') })
    const again = await screen.findByRole('button', { name: 'Volver a intentarlo' })
    panel.routes[STATE] = verifyWith('totp')
    await panel.user.click(again)
    expect(await screen.findByRole('heading', { name: 'Verificación en dos pasos' })).toBeTruthy()
    await panel.user.click(screen.getByRole('button', { name: 'Volver' }))
    await panel.arrivesAt(LOGIN_ROUTE)
  })
})
