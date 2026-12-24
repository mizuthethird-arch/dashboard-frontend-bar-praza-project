// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { loadFlags } from './flags-api'
import { FlagsPage } from './FlagsPage'

const LIST = 'GET /api/v1/feature-flags'
const JOBS = 'GET /api/v1/jobs'
const PATCH_SMS = 'PATCH /api/v1/feature-flags/channels.sms'
const SMS = { key: 'channels.sms', enabled: false }
const MARGINS = { key: 'procurement.margins', enabled: true }
const DAY = { name: 'close-business-day', runs_at: '06:00', status: null, last_run_at: null }
const SAVED = 'Guardado. Puede tardar un minuto en notarse.'
const TITLES = [
  ['intel.forecast', 'Previsión de demanda'],
  ['intel.ai_drafts', 'Borradores con IA'],
  ['procurement.margins', 'Márgenes'],
  ['procurement.purchase_orders', 'Pedidos a proveedores'],
  ['procurement.supplier_invoices', 'Facturas de proveedores'],
  ['channels.delivery', 'Delivery (Glovo, Uber Eats)'],
  ['channels.whatsapp', 'WhatsApp'],
  ['channels.sms', 'SMS'],
  ['channels.public_api', 'API pública y webhooks'],
  ['venue.google_hours', 'Horario en Google'],
  ['growth.review_requests', 'Peticiones de reseña'],
  ['content.instagram', 'Instagram'],
]

const flag = (name: string) => screen.findByRole<HTMLButtonElement>('switch', { name })
const isOn = async (name: string) => (await flag(name)).getAttribute('aria-checked') === 'true'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(routes = {}) {
  const api = stubPanelApi({
    [LIST]: ok({ items: [SMS, MARGINS] }),
    [JOBS]: ok({ items: [DAY] }),
    ...routes,
  })
  return { ...api, user: openPage(<FlagsPage />) }
}

/** Keeps every change waiting until it is released. */
function holdChanges() {
  const answer = fetch
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') await released
    return answer(url, init)
  })
  return release
}

describe('the list of features', () => {
  it('shows each one with its key and its state in words', async () => {
    open()
    expect(await isOn('SMS')).toBe(false)
    expect(await isOn('Márgenes')).toBe(true)
    expect(screen.getByRole('heading', { level: 1, name: 'Funciones y tareas' })).toBeTruthy()
    expect(screen.getByText('Ajustes · activar funciones por fases')).toBeTruthy()
    expect(screen.getByText('Clave: channels.sms')).toBeTruthy()
    expect(screen.getByText('Clave: procurement.margins')).toBeTruthy()
    expect(screen.getAllByText('Activado')).toHaveLength(1)
    expect(screen.getAllByText('Desactivado')).toHaveLength(1)
    expect(
      screen.getByRole('link', { name: 'Funciones y tareas' }).getAttribute('aria-current'),
    ).toBe('page')
  })

  it('names every feature in Spanish, and an unknown one by its key', async () => {
    const keys = [...TITLES.map(([key]) => key), 'bar.new', 'constructor']
    open({ [LIST]: ok({ items: keys.map((key) => ({ key, enabled: true })) }) })
    for (const [key, title] of TITLES) {
      expect(await flag(title)).toBeTruthy()
      expect(screen.getByText(`Clave: ${key}`)).toBeTruthy()
    }
    expect(await flag('bar.new')).toBeTruthy()
    expect(await flag('constructor')).toBeTruthy()
  })

  it('says when there is none', async () => {
    open({ [LIST]: ok({ items: [] }) })
    expect(await screen.findByText('No hay funciones que activar.')).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('shows that it is loading', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    openPage(<FlagsPage />)
    expect(await screen.findByRole('status', { name: 'Cargando' })).toBeTruthy()
  })

  it('loads again after a failure', async () => {
    const { user, routes } = open({ [LIST]: refused(500, 'internal') })
    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    routes[LIST] = ok({ items: [SMS] })
    await user.click(retry)
    expect(await flag('SMS')).toBeTruthy()
  })

  it.each([
    ['there is no list', {}],
    ['a flag has no key', { items: [{ enabled: true }] }],
    ['a flag is on in text', { items: [{ key: 'channels.sms', enabled: 'true' }] }],
  ])('offers to load again when %s', async (_name, body) => {
    open({ [LIST]: ok(body) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
    await expect(loadFlags()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('says when it is not allowed, with no retry', async () => {
    open({ [LIST]: refused(403, 'forbidden') })
    expect(await screen.findByText('No tienes permiso para cambiar las funciones.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('goes to sign-in when the session is over', async () => {
    open({ [LIST]: refused(401, 'unauthorized') })
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})

describe('the features and the tasks, side by side', () => {
  it('shows both', async () => {
    open()
    expect(await flag('SMS')).toBeTruthy()
    expect(await screen.findByText('Cierre del día')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Tareas programadas' })).toBeTruthy()
  })

  it.each([
    ['fail', refused(500, 'internal')],
    ['are not allowed', refused(403, 'forbidden')],
  ])('keeps the features working when the tasks %s', async (_name, answer) => {
    const { user } = open({ [JOBS]: answer, [PATCH_SMS]: ok({ ...SMS, enabled: true }) })
    await user.click(await flag('SMS'))
    expect(await screen.findByText(SAVED)).toBeTruthy()
    expect(await isOn('SMS')).toBe(true)
    expect(screen.queryByText('Cierre del día')).toBeNull()
  })

  it.each([
    ['fail', refused(500, 'internal')],
    ['are not allowed', refused(403, 'forbidden')],
  ])('keeps the tasks when the features %s', async (_name, answer) => {
    open({ [LIST]: answer })
    expect(await screen.findByText('Cierre del día')).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
  })
})

describe('a change of a feature', () => {
  it('turns one on, and off again', async () => {
    const { user, sent, routes } = open({ [PATCH_SMS]: ok({ ...SMS, enabled: true }) })
    await user.click(await flag('SMS'))
    expect(await screen.findByText(SAVED)).toBeTruthy()
    expect(screen.getByText(SAVED).closest('[role="status"]')).toBeTruthy()
    expect(await isOn('SMS')).toBe(true)
    expect(await isOn('Márgenes')).toBe(true)
    expect(screen.queryByText('Desactivado')).toBeNull()

    routes[PATCH_SMS] = ok(SMS)
    await user.click(await flag('SMS'))
    await vi.waitFor(async () => expect(await isOn('SMS')).toBe(false))
    expect(sent(PATCH_SMS)).toEqual([{ enabled: true }, { enabled: false }])
  })

  it('shows the value of the answer, not the one asked for', async () => {
    const { user } = open({ [PATCH_SMS]: ok(SMS) })
    await user.click(await flag('SMS'))
    expect(await screen.findByText(SAVED)).toBeTruthy()
    expect(await isOn('SMS')).toBe(false)
  })

  it('disables every switch while it saves', async () => {
    const { user } = open({ [PATCH_SMS]: ok({ ...SMS, enabled: true }) })
    const sms = await flag('SMS')
    const release = holdChanges()
    await user.click(sms)
    expect((await flag('SMS')).disabled).toBe(true)
    expect((await flag('Márgenes')).disabled).toBe(true)
    release()
    await screen.findByText(SAVED)
    expect((await flag('SMS')).disabled).toBe(false)
    expect((await flag('Márgenes')).disabled).toBe(false)
  })

  it('encodes the key in the address', async () => {
    const key = 'bar/new one'
    const address = 'PATCH /api/v1/feature-flags/bar%2Fnew%20one'
    const { user, sent } = open({
      [LIST]: ok({ items: [{ key, enabled: true }] }),
      [address]: ok({ key, enabled: false }),
    })
    await user.click(await flag(key))
    await screen.findByText(SAVED)
    expect(sent(address)).toEqual([{ enabled: false }])
  })

  it.each([
    ['is not allowed', refused(403, 'csrf'), 'No tienes permiso para esta acción.'],
    ['is unknown', refused(404, 'not_found'), 'El servidor no ha podido responder.'],
    ['is not valid', refused(400, 'validation_error'), 'Revisa los datos y vuelve a intentarlo.'],
    ['has a broken answer', ok({ key: SMS.key }), 'La respuesta del servidor no es válida.'],
  ])('keeps the old value when the change %s', async (_name, answer, words) => {
    const { user } = open({ [PATCH_SMS]: answer })
    await user.click(await flag('SMS'))
    expect((await screen.findByRole('alert')).textContent).toBe(words)
    expect(await isOn('SMS')).toBe(false)
    expect((await flag('SMS')).disabled).toBe(false)
    expect(screen.queryByText(SAVED)).toBeNull()
  })

  it('goes to sign-in when the session ends', async () => {
    const { user } = open({ [PATCH_SMS]: refused(401, 'unauthorized') })
    await user.click(await flag('SMS'))
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})
