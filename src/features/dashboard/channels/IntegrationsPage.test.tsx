// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'

import { json, list, stubChannelsApi } from '../../../test/channels-api'
import { IntegrationsPage } from './IntegrationsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const GOOGLE = 'GET /integrations/google-business'
const google = (status: string, at: string | null = null, error: string | null = null) =>
  json({ status, last_synced_at: at, last_error: error })
const service = (id: string, status = 'connected', mode = 'mock') => ({
  id,
  status,
  mode,
  detail: null,
})

describe('IntegrationsPage', () => {
  it('lists each service with its state, and counts the simulated ones', async () => {
    stubChannelsApi({
      [GOOGLE]: google('synced'),
      'GET /integrations': list(
        service('glovo'),
        service('sms', 'disabled'),
        service('whatsapp', 'error', 'real'),
        service('fax'),
      ),
    })
    openPage(<IntegrationsPage />)
    expect(await screen.findByText(/^En modo simulado: 2\./)).toBeTruthy()
    expect(screen.getByText('Glovo')).toBeTruthy()
    expect(screen.getByText('Desactivado')).toBeTruthy()
    expect(screen.getByText('Con error')).toBeTruthy()
    expect(screen.getByText('Real')).toBeTruthy()
    expect(screen.getByText('fax')).toBeTruthy()
  })

  it('has no warning when nothing is simulated', async () => {
    stubChannelsApi({
      [GOOGLE]: google('synced'),
      'GET /integrations': list(service('glovo', 'connected', 'real')),
    })
    openPage(<IntegrationsPage />)
    expect(await screen.findByText('Glovo')).toBeTruthy()
    expect(screen.queryByText(/^En modo simulado/)).toBeNull()
  })

  it.each([
    [google('synced', '2026-12-20T10:00:00.000Z'), /mismo horario que la web\. Último envío/],
    [google('pending'), /^Sincronización pendiente\. El horario se envía/],
    [google('pending', null, 'timeout'), /cambia el horario en Google a mano/],
  ])('says how the hours are in Google', async (answer, words) => {
    stubChannelsApi({ [GOOGLE]: answer })
    openPage(<IntegrationsPage />)
    expect(await screen.findByText(words)).toBeTruthy()
  })

  it('sends the hours to Google on request', async () => {
    stubChannelsApi({
      [GOOGLE]: google('never'),
      'POST /integrations/google-business/sync': google('synced'),
    })
    openPage(<IntegrationsPage />)
    await screen.findByText(/menos de un minuto/)
    press('Sincronizar horario con Google')
    expect(await screen.findByText(/mismo horario que la web/)).toBeTruthy()
  })

  it('has no button while the sync is off', async () => {
    stubChannelsApi({ [GOOGLE]: google('disabled') })
    openPage(<IntegrationsPage />)
    expect(await screen.findByText('La sincronización con Google está desactivada.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Sincronizar horario con Google' })).toBeNull()
  })

  it('has the section tabs before its heading', async () => {
    stubChannelsApi({ [GOOGLE]: google('synced') })
    openPage(<IntegrationsPage />)
    const heading = await screen.findByRole('heading', { level: 1, name: 'Integraciones' })
    const tabs = screen.getByRole('navigation', { name: 'Subsecciones' })
    expect(tabs.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})
