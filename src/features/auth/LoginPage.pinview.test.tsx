// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'
import { REVOKED_NOTICE } from './PinScreen'
import type { RememberedDevice } from './device'

const DEVICE: RememberedDevice = {
  name: 'Tablet barra · consola',
  initials: 'MR',
  displayName: 'Marta Ruiz',
  emailMasked: 'm***@praza.es',
  lockedUntil: null,
}

const accept = async () => ({ ok: true as const })
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const press = (...keys: string[]) => keys.forEach((k) => fireEvent.keyDown(document, { key: k }))
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const SLOW = { timeout: 5000 }

// jsdom has no matchMedia, so the page would never animate: say motion is allowed.
const allowMotion = (reduced: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
  }))

beforeEach(() => allowMotion(false))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the PIN is a view of the sign-in panel', () => {
  it('opens on the PIN view for a browser with a remembered device', () => {
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)

    expect(screen.getByRole('heading', { name: 'Bienvenido de nuevo' })).toBeTruthy()
    expect(panel().dataset.panel).toBe('pin')
  })

  it('keeps the PIN option off, and opens the options, when no device is remembered', () => {
    render(<LoginPage authenticate={accept} />)

    expect(panel().dataset.panel).toBe('options')
    expect(button('Continuar con PIN').disabled).toBe(true)
  })

  it('slides out of the PIN view and into the email form', async () => {
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)

    fireEvent.click(button('Usar correo y contraseña'))

    expect(panel().dataset.motion).toBe('leave')
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    expect(panel().dataset.motion).toBe('enter')
  })

  it('slides into the PIN view from the options, and focuses its heading', async () => {
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)
    fireEvent.click(button('Usar correo y contraseña'))
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    fireEvent.click(await screen.findByRole('button', { name: /Volver/ }))
    await waitFor(() => expect(panel().dataset.panel).toBe('options'), SLOW)

    fireEvent.click(button('Continuar con PIN'))

    expect(panel().dataset.motion).toBe('leave')
    await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)
    expect(panel().dataset.motion).toBe('enter')
    await waitFor(
      () =>
        expect(document.activeElement).toBe(
          screen.getByRole('heading', { name: 'Bienvenido de nuevo' }),
        ),
      SLOW,
    )
  })

  it('changes view at once, with no slide, when reduced motion is preferred', () => {
    allowMotion(true)
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)

    fireEvent.click(button('Usar correo y contraseña'))

    expect(panel().dataset.panel).toBe('email')
    expect(panel().dataset.motion).toBe('rest')
  })

  it('ignores a second press while the PIN view is leaving', async () => {
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)

    fireEvent.click(button('Usar correo y contraseña'))

    expect(button('¿Olvidaste tu PIN?').disabled).toBe(true)
    expect(button('Volver').disabled).toBe(true)
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    expect(panel().dataset.motion).toBe('enter')
  })
})

describe('the PIN view writes a wrong PIN under the boxes, not in the toast', () => {
  it('shows a wrong PIN under the boxes, with no toast, and the view stays put', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, { error: { code: 'wrong_pin', attempts_left: 2 } })),
    )
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)

    press('0', '0', '0', '0')

    expect(await screen.findByText('PIN incorrecto. Te quedan 2 intentos.', {}, SLOW)).toBeTruthy()
    expect(document.querySelector('[data-toast]')).toBeNull()
    expect(panel().dataset.panel).toBe('pin')
  })

  it('shows the same message again for a second wrong PIN', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, { error: { code: 'wrong_pin', attempts_left: 2 } })),
    )
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)
    press('0', '0', '0', '0')
    await screen.findByText('PIN incorrecto. Te quedan 2 intentos.', {}, SLOW)

    press('1', '1', '1', '1')

    await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)
    expect(await screen.findByText('PIN incorrecto. Te quedan 2 intentos.', {}, SLOW)).toBeTruthy()
  })

  it('leaves for the email form with the notice in the toast when the device is revoked', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, { error: { code: 'device_revoked' } })),
    )
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)

    press('1', '2', '3', '4')

    expect(await screen.findByText(REVOKED_NOTICE)).toBeTruthy()
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
  })

  it('keeps a lock the PIN view learned about, so coming back to the PIN is still locked', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json(423, { error: { code: 'locked', locked_until: '2030-01-01T10:00:00.000Z' } }),
      ),
    )
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)
    press('1', '2', '3', '4')
    await screen.findByText('Acceso bloqueado · código 423')

    fireEvent.click(button('Usar correo y contraseña'))
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    fireEvent.click(await screen.findByRole('button', { name: /Volver/ }))
    await waitFor(() => expect(panel().dataset.panel).toBe('options'), SLOW)
    fireEvent.click(button('Continuar con PIN'))

    await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)
    expect(screen.getByText('Acceso bloqueado · código 423')).toBeTruthy()
  })

  it('does not bring the revoked notice back when the visitor goes round again', async () => {
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)

    fireEvent.click(button('Usar correo y contraseña'))
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    fireEvent.click(await screen.findByRole('button', { name: /Volver/ }))
    await waitFor(() => expect(panel().dataset.panel).toBe('options'), SLOW)
    fireEvent.click(button('Continuar con PIN'))
    await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)
    fireEvent.click(button('Usar correo y contraseña'))
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)

    expect(screen.queryByText(REVOKED_NOTICE)).toBeNull()
  })

  it('turns the PIN option off after the device is revoked', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, { error: { code: 'device_revoked' } })),
    )
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)
    press('1', '2', '3', '4')
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)

    fireEvent.click(await screen.findByRole('button', { name: /Volver/ }))
    await waitFor(() => expect(panel().dataset.panel).toBe('options'), SLOW)

    expect(button('Continuar con PIN').disabled).toBe(true)
  })

  it('shows the notice it was given as a toast when the page opens', async () => {
    render(<LoginPage authenticate={accept} notice={REVOKED_NOTICE} />)

    expect(await screen.findByText(REVOKED_NOTICE)).toBeTruthy()
  })

  it('moves on when the PIN is accepted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, {})),
    )
    const onSignedIn = vi.fn()
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} onSignedIn={onSignedIn} />)

    press('1', '2', '3', '4')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1), SLOW)
  })

  it('plays the lock, then the spinner, before it signs the visitor in, as the email sign-in does', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, {})),
    )
    const onSignedIn = vi.fn()
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} onSignedIn={onSignedIn} />)

    press('1', '2', '3', '4')

    await waitFor(() => expect(panel().dataset.panel).toBe('lock'), SLOW)
    expect(document.querySelector('[data-lock]')).not.toBeNull()
    expect(onSignedIn).not.toHaveBeenCalled()

    await waitFor(() => expect(panel().dataset.panel).toBe('loading'), SLOW)
    expect(onSignedIn).not.toHaveBeenCalled()

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1), SLOW)
  }, 15_000)
})

describe('the forget-device view slides like every other view', () => {
  it('slides from the PIN view into the forget view, and focuses its heading', async () => {
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)

    fireEvent.click(button('Olvidar este dispositivo'))

    expect(panel().dataset.motion).toBe('leave')
    await waitFor(() => expect(panel().dataset.panel).toBe('forget'), SLOW)
    expect(panel().dataset.motion).toBe('enter')
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: '¿Olvidar este dispositivo?' }),
      ),
    )
  })

  it('slides back to the PIN view with Cancelar', async () => {
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)
    fireEvent.click(button('Olvidar este dispositivo'))
    await waitFor(() => expect(panel().dataset.panel).toBe('forget'), SLOW)

    fireEvent.click(button('Cancelar'))

    expect(panel().dataset.motion).toBe('leave')
    await waitFor(() => expect(panel().dataset.panel).toBe('pin'), SLOW)
  })

  it('goes to the email form and takes the PIN option off once the device is forgotten', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 204 })),
    )
    render(<LoginPage authenticate={accept} pinDevice={DEVICE} />)
    fireEvent.click(button('Olvidar este dispositivo'))
    await waitFor(() => expect(panel().dataset.panel).toBe('forget'), SLOW)

    fireEvent.click(button('Olvidar dispositivo'))

    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    fireEvent.click(button('Volver'))
    await waitFor(() => expect(panel().dataset.panel).toBe('options'), SLOW)
    expect(button('Continuar con PIN').disabled).toBe(true)
  })
})
