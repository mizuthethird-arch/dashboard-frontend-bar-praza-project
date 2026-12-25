// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'

import {
  empty,
  json,
  KEY,
  list,
  refusal,
  sentWith,
  stubChannelsApi,
} from '../../../test/channels-api'
import { ApiKeysPage } from './ApiKeysPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const typeName = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const SECRET = 'bp_live_test_only'

async function openWith(overrides = {}) {
  const fetcher = stubChannelsApi(overrides)
  openPage(<ApiKeysPage />)
  await screen.findByRole('button', { name: 'Crear clave API' })
  return fetcher
}

async function create(writeText: () => Promise<void>) {
  const fetcher = await openWith({
    'GET /api-keys': list(),
    'POST /api-keys': json({ api_key: KEY, secret: SECRET }),
  })
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText)
  expect(screen.getByText(/^Sin claves API/)).toBeTruthy()
  press('Crear clave API')
  press('Crear clave')
  expect(screen.getByRole('alert').textContent).toBe('Escribe un nombre para la clave.')
  typeName(' Gestoría ')
  return fetcher
}

describe('ApiKeysPage', () => {
  it('creates a key, shows it once and copies it', async () => {
    const writeText = vi.fn(async () => {})
    const fetcher = await create(writeText)
    press('Crear clave')
    expect(await screen.findByText(SECRET)).toBeTruthy()
    press('Copiar')
    expect(await screen.findByText('Copiado.')).toBeTruthy()
    expect(writeText).toHaveBeenCalledWith(SECRET)
    fireEvent.click(screen.getByLabelText('Lo he guardado en un lugar seguro'))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByText(SECRET)).toBeNull()
    expect(screen.getByText('Gestoría')).toBeTruthy()
    expect(sentWith(fetcher, 'POST')[0]?.body).toEqual({
      name: 'Gestoría',
      scopes: ['orders.read'],
      expires_in_days: 90,
    })
  })

  it('creates a key that never expires, and says so when it cannot be copied', async () => {
    const fetcher = await create(() => Promise.reject(new Error('denied')))
    fireEvent.change(screen.getByLabelText('Caduca'), { target: { value: '' } })
    press('Crear clave')
    await screen.findByText(SECRET)
    press('Copiar')
    expect(await screen.findByText(/^No se pudo copiar/)).toBeTruthy()
    expect(sentWith(fetcher, 'POST')[0]?.body).toMatchObject({ expires_in_days: null })
  })

  it('refuses an answer without the secret, and closes the form', async () => {
    await openWith({ 'POST /api-keys': json({ api_key: KEY }) })
    press('Crear clave API')
    typeName('ERP')
    press('Crear clave')
    expect(await screen.findByRole('alert')).toBeTruthy()
    press('Cancelar')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('revokes a key after asking', async () => {
    const other = { ...KEY, id: 'k2', name: 'ERP', last_used_at: '2026-12-20T10:00:00.000Z' }
    const fetcher = await openWith({
      'GET /api-keys': list(KEY, other),
      'POST /api-keys/k1/revoke': empty,
    })
    press('Revocar Gestoría')
    press('Cancelar')
    expect(sentWith(fetcher, 'POST')).toEqual([])
    press('Revocar Gestoría')
    press('Revocar clave')
    expect(await screen.findByText('Revocada')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Revocar Gestoría' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Revocar ERP' })).toBeTruthy()
  })

  it('tells an expired key from one that still works', async () => {
    await openWith({
      'GET /api-keys': list(
        { ...KEY, expires_at: '2020-01-01T00:00:00.000Z' },
        { ...KEY, id: 'k2', expires_at: '2999-01-01T00:00:00.000Z' },
      ),
    })
    expect(screen.getByText('Caducada')).toBeTruthy()
    expect(screen.getByText(/^Activa hasta /)).toBeTruthy()
  })

  it('says that the keys are not for this person', async () => {
    stubChannelsApi({ 'GET /api-keys': refusal(403, 'forbidden') })
    openPage(<ApiKeysPage />)
    expect(await screen.findByText('No tienes permiso para gestionar las claves API.')).toBeTruthy()
  })

  it('has the section tabs before its heading', async () => {
    await openWith()
    const heading = await screen.findByRole('heading', { level: 1, name: 'Claves API' })
    const tabs = screen.getByRole('navigation', { name: 'Subsecciones' })
    expect(tabs.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})
