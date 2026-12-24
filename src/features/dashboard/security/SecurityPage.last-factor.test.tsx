// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { resetBrowser, stubDevice } from '../../../test/second-factor-harness'
import { SecurityPage } from './SecurityPage'

const MFA = 'GET /api/v1/me/mfa'
const LAST = refused(409, 'last_factor')
const MESSAGE =
  'Tu cuenta necesita un segundo paso. Añade otro antes de quitar el último que te queda.'
const PASSKEY = {
  id: 'k1',
  label: 'Mi móvil',
  created_at: '2026-12-20T10:00:00.000Z',
  last_used_at: null,
}
const STATE = { required: true, totp_enabled: false, recovery_codes_left: 10, passkeys: [] }

afterEach(() => {
  cleanup()
  resetBrowser()
})

describe('the last factor of an owner', () => {
  it('stays when they turn the app off', async () => {
    stubPanelApi({
      [MFA]: ok({ ...STATE, totp_enabled: true }),
      'POST /api/v1/me/mfa/totp/disable': LAST,
    })
    const user = openPage(<SecurityPage />)
    await user.click(await screen.findByRole('button', { name: 'Desactivar' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText(/Código/), '123456')
    await user.click(dialog.getByRole('button', { name: 'Desactivar' }))
    expect(await dialog.findByText(MESSAGE)).toBeTruthy()
    expect(screen.queryByText('server words')).toBeNull()
    expect(screen.getByText('Activada')).toBeTruthy()
  })

  it('stays when they remove the passkey', async () => {
    stubPanelApi({
      [MFA]: ok({ ...STATE, passkeys: [PASSKEY] }),
      'DELETE /api/v1/me/passkeys/k1': LAST,
    })
    const user = openPage(<SecurityPage />)
    await user.click(await screen.findByRole('button', { name: 'Quitar Mi móvil' }))
    await user.click(screen.getByRole('button', { name: 'Quitar llave' }))
    expect(await within(screen.getByRole('dialog')).findByText(MESSAGE)).toBeTruthy()
    expect(screen.queryByText('server words')).toBeNull()
  })
})

describe('the first passkey', () => {
  it('shows its recovery codes once', async () => {
    stubDevice()
    const { routes } = stubPanelApi({
      [MFA]: ok({ ...STATE, recovery_codes_left: 0 }),
      'POST /api/v1/me/passkeys/options': ok({ challenge: 'abc' }),
      'POST /api/v1/me/passkeys': ok({ ...PASSKEY, recovery_codes: ['AAAAA-BBBBB'] }, 201),
    })
    const user = openPage(<SecurityPage />)
    await user.click(await screen.findByRole('button', { name: 'Añadir llave de acceso' }))
    await user.type(screen.getByLabelText('Nombre de la llave'), 'Mi móvil')
    await user.click(screen.getByRole('button', { name: 'Crear llave' }))
    expect(await screen.findByText('AAAAA-BBBBB')).toBeTruthy()
    routes[MFA] = ok({ ...STATE, passkeys: [PASSKEY] })
    await user.click(screen.getByLabelText('Los he guardado en un lugar seguro'))
    await user.click(screen.getByRole('button', { name: 'Terminar' }))
    expect(await screen.findByRole('button', { name: 'Quitar Mi móvil' })).toBeTruthy()
    expect(screen.queryByText('AAAAA-BBBBB')).toBeNull()
  })
})
