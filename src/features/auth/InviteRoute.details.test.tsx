// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import {
  acceptCalls,
  answer,
  DETAILS_BODY,
  detailsCalls,
  enterPin,
  json,
  LOGIN_BODY,
  openInvite,
  TOKEN,
} from '../../test/invite-harness'

const PASSWORD = 'Pulpo-a-feira-2026'
const RATE_LIMIT = 'Demasiados intentos. Espera unos minutos.'
const SERVER = 'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.'
const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'
const NAME_LENGTH = 'El nombre debe tener entre 1 y 80 caracteres.'
const INVITED =
  'Marta R. te ha invitado a Bar Praza como Sala y barra. La invitación caduca el lun 23 nov a las 21:00 (48 h).'
const EXPIRED_NOTE =
  'Invitación de Marta R.Enviada el sáb 21 nov a las 21:00. Caducó el lun 23 nov.'

const NAME_FIELD = 'Tu nombre (lo verán tus compañeros)'

// The paragraph whose whole text is the given sentence, bold parts included.
const paragraph = (text: string) =>
  screen.getByText((_content, element) => element?.tagName === 'P' && element.textContent === text)

async function typeName(value: string) {
  const name = await screen.findByLabelText(NAME_FIELD)
  fireEvent.change(name, { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
}

async function typePassword(password: string) {
  const input = await screen.findByLabelText('Contraseña nueva')
  fireEvent.change(input, { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('the invitation details on load', () => {
  it('asks for the details with the token and shows a loading state until they arrive', async () => {
    let release: (response: Response) => void = () => {}
    const fetchMock = answer(
      json(200, LOGIN_BODY),
      () => new Promise<Response>((resolve) => (release = resolve)),
    )
    openInvite()

    await screen.findByText('Cargando la invitación…')
    expect(screen.getByRole('status').textContent).toBe('Cargando la invitación…')
    expect(screen.queryByRole('heading')).toBeNull()
    await waitFor(() => expect(detailsCalls(fetchMock)).toHaveLength(1))
    release(json(200, DETAILS_BODY))
    await screen.findByText('Bienvenida al equipo')
    expect(screen.getByRole('heading', { name: 'Bienvenida al equipo' })).toBeTruthy()
    const [, init] = detailsCalls(fetchMock)[0]
    expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN })
  }, 15000)

  it('sends no details request when the fragment holds no valid token', async () => {
    const fetchMock = answer(json(200, DETAILS_BODY))
    openInvite('#token=too-short')

    expect(await screen.findByRole('heading', { name: 'Enlace no válido.' })).toBeTruthy()
    expect(detailsCalls(fetchMock)).toHaveLength(0)
  })

  it('shows the invalid-link screen when the details say the link is invalid', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY), () =>
      json(400, { error: { code: 'invalid_link', message: 'Link is not valid' } }),
    )
    openInvite()

    expect(await screen.findByRole('heading', { name: 'Enlace no válido.' })).toBeTruthy()
    expect(screen.queryByLabelText(NAME_FIELD)).toBeNull()
    expect(acceptCalls(fetchMock)).toHaveLength(0)
  })

  it.each([
    [
      'rate limiting',
      () => json(429, { error: { code: 'rate_limited', message: 'x' } }),
      RATE_LIMIT,
    ],
    ['a server failure', () => json(500, { error: { code: 'internal', message: 'x' } }), SERVER],
    ['a body it cannot read', () => json(200, { state: 'open' }), SERVER],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch')), UNAVAILABLE],
  ])('shows the fixed message for %s and no form', async (_label, details, message) => {
    answer(json(200, LOGIN_BODY), details as () => Promise<Response>)
    openInvite()

    expect(await screen.findByRole('heading', { name: message })).toBeTruthy()
    expect(screen.queryByLabelText(NAME_FIELD)).toBeNull()
  })

  it('retries the details from the unavailable screen and then shows the name step', async () => {
    let attempts = 0
    const fetchMock = answer(json(200, LOGIN_BODY), () => {
      attempts += 1
      return attempts === 1
        ? json(429, { error: { code: 'rate_limited', message: 'x' } })
        : json(200, DETAILS_BODY)
    })
    openInvite()
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar de nuevo' }))

    expect(await screen.findByRole('heading', { name: 'Bienvenida al equipo' })).toBeTruthy()
    expect(detailsCalls(fetchMock)).toHaveLength(2)
  })

  it('sends the visitor to sign-in from the unavailable screen', async () => {
    answer(json(200, LOGIN_BODY), () => json(500, { error: { code: 'internal', message: 'x' } }))
    openInvite()
    fireEvent.click(await screen.findByRole('button', { name: 'Volver al inicio de sesión' }))

    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})

describe('the name step', () => {
  it('shows the welcome, the invitation sentence and the three steps', async () => {
    answer(json(200, LOGIN_BODY))
    openInvite()

    expect(await screen.findByRole('heading', { name: 'Bienvenida al equipo' })).toBeTruthy()
    expect(paragraph(INVITED)).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Pasos' }).textContent).toBe(
      '1 · Tu nombre2 · Contraseña3 · PIN',
    )
    expect(screen.getByText('1 · Tu nombre').getAttribute('aria-current')).toBe('step')
  })

  it('prefills the name and shows the email as a disabled field', async () => {
    answer(json(200, LOGIN_BODY))
    openInvite()

    const name = (await screen.findByLabelText(NAME_FIELD)) as HTMLInputElement
    expect(name.value).toBe('Iria Pereira')
    const email = screen.getByLabelText('Correo') as HTMLInputElement
    expect(email.value).toBe('iria@praza.es')
    expect(email.disabled).toBe(true)
  })

  it('says the invitation came from the team when the inviter is not named', async () => {
    answer(json(200, LOGIN_BODY), () => json(200, { ...DETAILS_BODY, invited_by_name: null }))
    openInvite()

    await screen.findByRole('heading', { name: 'Bienvenida al equipo' })
    expect(
      paragraph(
        'Te han invitado a Bar Praza como Sala y barra. La invitación caduca el lun 23 nov a las 21:00 (48 h).',
      ),
    ).toBeTruthy()
  })

  it('draws the inviter name as text, so markup in it is not drawn', async () => {
    answer(json(200, LOGIN_BODY), () =>
      json(200, { ...DETAILS_BODY, invited_by_name: '<img src=x onerror=alert(1)>' }),
    )
    openInvite()

    await screen.findByRole('heading', { name: 'Bienvenida al equipo' })
    expect(
      paragraph(
        `<img src=x onerror=alert(1)> te ha invitado a Bar Praza como Sala y barra. La invitación caduca el lun 23 nov a las 21:00 (48 h).`,
      ),
    ).toBeTruthy()
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })

  it('stays on the name step with a message when the name is blank', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await typeName('   ')

    expect((await screen.findByRole('alert')).textContent).toBe(NAME_LENGTH)
    expect(screen.getByRole('heading', { name: 'Bienvenida al equipo' })).toBeTruthy()
    expect(acceptCalls(fetchMock)).toHaveLength(0)
  })

  it('refuses a name longer than 80 characters', async () => {
    answer(json(200, LOGIN_BODY))
    openInvite()
    await typeName('a'.repeat(81))

    expect((await screen.findByRole('alert')).textContent).toBe(NAME_LENGTH)
  })

  it('sends the name the visitor typed, trimmed at both ends', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await typeName('  Iria Mar  ')
    await typePassword(PASSWORD)
    enterPin()

    await waitFor(() => expect(acceptCalls(fetchMock)).toHaveLength(1))
    const [, init] = acceptCalls(fetchMock)[0]
    expect(JSON.parse(String(init?.body)).display_name).toBe('Iria Mar')
  })

  it('sends a name made of markup as plain text, unchanged', async () => {
    const hostile = '<img src=x onerror=alert(1)>'
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await typeName(hostile)
    await typePassword(PASSWORD)
    enterPin()

    await waitFor(() => expect(acceptCalls(fetchMock)).toHaveLength(1))
    const [, init] = acceptCalls(fetchMock)[0]
    expect(JSON.parse(String(init?.body)).display_name).toBe(hostile)
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })
})

describe('the steps', () => {
  it('marks the password step as the second and the PIN step as the third', async () => {
    answer(json(200, LOGIN_BODY))
    openInvite()
    await typeName('Iria Pereira')
    await typePassword(PASSWORD)
    await screen.findByRole('heading', { name: 'Elige tu PIN' })

    expect(screen.getByText('3 · PIN').getAttribute('aria-current')).toBe('step')
    expect(screen.getByText('2 · Contraseña').getAttribute('aria-current')).toBeNull()
  })
})

describe('the expired and used screen', () => {
  it.each([['expired'], ['used']] as const)(
    'shows the expired screen with the sent and expiry dates for a %s invitation',
    async (state) => {
      const fetchMock = answer(json(200, LOGIN_BODY), () => json(200, { ...DETAILS_BODY, state }))
      openInvite()

      expect(await screen.findByRole('heading', { name: 'La invitación ha caducado' })).toBeTruthy()
      expect(
        screen.getByText(
          'Las invitaciones duran 48 horas. Pide a tu responsable que te envíe otra.',
        ),
      ).toBeTruthy()
      expect(screen.getByRole('status').textContent).toBe(EXPIRED_NOTE)
      expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull()
      expect(acceptCalls(fetchMock)).toHaveLength(0)
    },
  )

  it('names the team when the inviter is not named', async () => {
    answer(json(200, LOGIN_BODY), () =>
      json(200, { ...DETAILS_BODY, state: 'expired', invited_by_name: null }),
    )
    openInvite()

    expect(await screen.findByText('Invitación a Bar Praza')).toBeTruthy()
  })

  it('shows the same screen when the link expires while the visitor fills in the PIN', async () => {
    answer(json(410, { error: { code: 'link_expired', message: 'Link expired' } }))
    openInvite()
    await typeName('Iria Pereira')
    await typePassword(PASSWORD)
    enterPin()

    expect(await screen.findByRole('heading', { name: 'La invitación ha caducado' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(EXPIRED_NOTE)
  })
})
