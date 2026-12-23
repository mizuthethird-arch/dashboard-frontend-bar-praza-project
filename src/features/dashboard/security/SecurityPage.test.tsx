// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { SecurityPage } from './SecurityPage'

const MFA = 'GET /api/v1/me/mfa'
const START = 'POST /api/v1/me/mfa/totp'
const CONFIRM = 'POST /api/v1/me/mfa/totp/confirm'
const DISABLE = 'POST /api/v1/me/mfa/totp/disable'
const RENEW = 'POST /api/v1/me/mfa/recovery-codes'
const OPTIONS = 'POST /api/v1/me/passkeys/options'
const SAVE_KEY = 'POST /api/v1/me/passkeys'
const PASSKEY = {
  id: 'k1',
  label: 'Mi móvil',
  created_at: '2026-12-20T10:00:00.000Z',
  last_used_at: null,
}
const OFF = { required: false, totp_enabled: false, recovery_codes_left: 0, passkeys: [] }
const ON = { ...OFF, totp_enabled: true, recovery_codes_left: 10 }
const CODES = ['AAAA-BBBB', 'CCCC-DDDD']
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const create = vi.fn()

beforeEach(() => {
  create.mockReset()
  vi.stubGlobal(
    'PublicKeyCredential',
    class {
      static parseRequestOptionsFromJSON = () => ({})
      static parseCreationOptionsFromJSON = (options: object) => ({ parsed: options })
    },
  )
  Object.defineProperty(navigator, 'credentials', { value: { create }, configurable: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'credentials')
})

describe('the authenticator app', () => {
  it('is turned on in three steps', async () => {
    const { routes, sent } = stubPanelApi({
      [MFA]: ok(OFF),
      [START]: ok({ secret: 'ABCDEFGHIJ', otpauth_url: 'otpauth://totp/x' }),
      [CONFIRM]: refused(400, 'invalid_code'),
    })
    const user = openPage(<SecurityPage />)
    await user.click(
      await screen.findByRole('button', { name: 'Activar verificación en dos pasos' }),
    )
    expect(await screen.findByRole('img', { name: /Código QR para tu app/ })).toBeTruthy()
    expect(screen.getByText('ABCD EFGH IJ')).toBeTruthy()
    await user.click(button('Copiar clave'))
    expect(await screen.findByText('Clave copiada.')).toBeTruthy()
    expect(await navigator.clipboard.readText()).toBe('ABCDEFGHIJ')

    await user.click(button('Activar verificación'))
    expect(screen.getByRole('alert').textContent).toBe('Escribe las 6 cifras del código.')
    await user.type(screen.getByLabelText('Código de 6 cifras'), '123456')
    await user.click(button('Activar verificación'))
    expect(await screen.findByText(/El código no es válido/)).toBeTruthy()

    routes[CONFIRM] = ok({ recovery_codes: CODES })
    routes[MFA] = ok(ON)
    await user.click(button('Activar verificación'))
    expect(await screen.findByText('AAAA-BBBB')).toBeTruthy()
    expect(sent(CONFIRM).at(-1)).toEqual({ code: '123456' })
    const file = screen.getByRole('link', { name: 'Descargar .txt' })
    expect(decodeURIComponent(String(file.getAttribute('href')))).toContain('AAAA-BBBB\nCCCC-DDDD')
    await user.click(button('Copiar'))
    expect(await screen.findByText('Códigos copiados.')).toBeTruthy()

    expect(button('Terminar').disabled).toBe(true)
    await user.click(screen.getByLabelText('Los he guardado en un lugar seguro'))
    await user.click(button('Terminar'))
    expect(await screen.findByText('Te quedan 10 códigos de recuperación.')).toBeTruthy()
  })

  it('says why someone signed in with a PIN cannot turn it on', async () => {
    stubPanelApi({ [MFA]: ok(OFF), [START]: refused(403, 'pin_session_not_allowed') })
    const user = openPage(<SecurityPage />)
    await user.click(
      await screen.findByRole('button', { name: 'Activar verificación en dos pasos' }),
    )
    expect(await screen.findByText(/Entra con tu correo/)).toBeTruthy()
  })

  it('gives new recovery codes for a code of the app', async () => {
    const { sent } = stubPanelApi({
      [MFA]: ok({ ...ON, recovery_codes_left: 1 }),
      [RENEW]: ok({ recovery_codes: CODES }),
    })
    const user = openPage(<SecurityPage />)
    expect(await screen.findByText('Te queda 1 código de recuperación.')).toBeTruthy()
    await user.click(button('Generar códigos nuevos'))
    await user.type(screen.getByLabelText('Código de la app o de recuperación'), '123456')
    await user.click(button('Generar códigos'))
    expect(await screen.findByText('CCCC-DDDD')).toBeTruthy()
    expect(sent(RENEW)).toEqual([{ code: '123456' }])
  })

  it('is turned off with a recovery code when the phone is lost', async () => {
    const { routes, sent } = stubPanelApi({ [MFA]: ok(ON), [DISABLE]: ok() })
    const user = openPage(<SecurityPage />)
    await user.click(await screen.findByRole('button', { name: 'Desactivar' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Desactivar la verificación' }))
    await user.type(dialog.getByLabelText(/Código/), '123')
    await user.click(dialog.getByRole('button', { name: 'Desactivar' }))
    expect(dialog.getByRole('alert').textContent).toMatch(/uno de recuperación/)
    await user.type(dialog.getByLabelText(/Código/), '4-56789')
    routes[MFA] = ok(OFF)
    await user.click(dialog.getByRole('button', { name: 'Desactivar' }))
    expect(await screen.findByText('Sin activar')).toBeTruthy()
    expect(sent(DISABLE)).toEqual([{ recovery_code: '1234-56789' }])
  })

  it.each(['Generar códigos nuevos', 'Desactivar'])('closes "%s" with Cancelar', async (name) => {
    stubPanelApi({ [MFA]: ok(ON) })
    const user = openPage(<SecurityPage />)
    await user.click(await screen.findByRole('button', { name }))
    await user.click(button('Cancelar'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('the passkeys', () => {
  it('adds one from this device', async () => {
    const { routes, sent } = stubPanelApi({
      [MFA]: ok(OFF),
      [OPTIONS]: ok({ challenge: 'abc' }),
      [SAVE_KEY]: ok(PASSKEY, 201),
    })
    create.mockResolvedValue({ toJSON: () => ({ id: 'cred' }) })
    const user = openPage(<SecurityPage />)
    await user.click(await screen.findByRole('button', { name: 'Añadir llave de acceso' }))
    await user.click(button('Crear llave'))
    expect(screen.getByRole('alert').textContent).toBe('Escribe un nombre para reconocer la llave.')
    await user.type(screen.getByLabelText('Nombre de la llave'), ' Mi móvil ')
    routes[MFA] = ok({ ...OFF, passkeys: [PASSKEY] })
    await user.click(button('Crear llave'))
    expect(await screen.findByRole('row', { name: /Mi móvil .* Sin usar/ })).toBeTruthy()
    expect(create).toHaveBeenCalledWith({ publicKey: { parsed: { challenge: 'abc' } } })
    expect(sent(SAVE_KEY)).toEqual([{ label: 'Mi móvil', response: { id: 'cred' } }])
  })

  it.each([
    [() => Promise.reject(new DOMException('', 'InvalidStateError')), /ya tiene una llave/],
    [() => Promise.reject(new DOMException('', 'NotAllowedError')), /No se ha completado/],
    [() => Promise.resolve(null), 'La respuesta del servidor no es válida.'],
  ])('says why the device did not make one', async (answer, words) => {
    const { sent } = stubPanelApi({ [MFA]: ok(OFF), [OPTIONS]: ok({}) })
    create.mockImplementation(answer)
    const user = openPage(<SecurityPage />)
    await user.click(await screen.findByRole('button', { name: 'Añadir llave de acceso' }))
    await user.type(screen.getByLabelText('Nombre de la llave'), 'Portátil')
    await user.click(button('Crear llave'))
    expect(await screen.findByText(words)).toBeTruthy()
    expect(sent(SAVE_KEY)).toHaveLength(0)
    await user.click(button('Cancelar'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('removes one after a question', async () => {
    const REMOVE = 'DELETE /api/v1/me/passkeys/k1'
    const used = { ...PASSKEY, last_used_at: '2026-12-22T10:00:00.000Z' }
    const { routes, sent } = stubPanelApi({
      [MFA]: ok({ ...OFF, passkeys: [used] }),
      [REMOVE]: ok(),
    })
    const user = openPage(<SecurityPage />)
    await user.click(await screen.findByRole('button', { name: 'Quitar Mi móvil' }))
    await user.click(button('Cancelar'))
    await user.click(button('Quitar Mi móvil'))
    routes[MFA] = ok(OFF)
    await user.click(button('Quitar llave'))
    await waitFor(() => expect(sent(REMOVE)).toHaveLength(1))
    expect(await screen.findByText('Todavía no tienes llaves de acceso.')).toBeTruthy()
  })

  it('says so in a browser without passkeys', async () => {
    vi.stubGlobal('PublicKeyCredential', undefined)
    stubPanelApi({ [MFA]: ok(OFF) })
    openPage(<SecurityPage />)
    expect(await screen.findByText(/Este navegador no puede guardar/)).toBeTruthy()
  })
})
