// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'
import { TALLY_URL, WEEK_URL, stubReportsApi } from '../../../test/reports-api'
import { TallyPage } from './TallyPage'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-09T20:00:00Z'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const puts = (fetcher: ReturnType<typeof stubReportsApi>) =>
  fetcher.mock.calls
    .filter(([url, init]) => url === TALLY_URL && init?.method === 'PUT')
    .map(([, init]) => JSON.parse(String(init?.body)) as unknown)

describe('TallyPage', () => {
  it('lists the last 7 days with app orders and the WhatsApp count entered', async () => {
    stubReportsApi()
    openPage(<TallyPage />)
    expect(await screen.findByRole('heading', { name: 'Cierre y exportaciones' })).toBeTruthy()
    expect(screen.getByText('Informes · el día se cierra solo a las 06:00')).toBeTruthy()
    const card = within(screen.getByRole('region', { name: 'Recuento App vs WhatsApp' }))
    expect(await card.findByText('mar 8 dic')).toBeTruthy()
    expect(card.getByText('36')).toBeTruthy()
    expect((card.getByLabelText('WhatsApp mar 8 dic') as HTMLInputElement).value).toBe('4')
    expect((card.getByLabelText('WhatsApp mié 9 dic') as HTMLInputElement).value).toBe('')
    expect(card.getAllByRole('row')).toHaveLength(8)
  })

  it('saves only the days that changed and says so', async () => {
    const fetcher = stubReportsApi()
    const user = openPage(<TallyPage />)
    const today = await screen.findByLabelText('WhatsApp mié 9 dic')
    await user.type(today, '7')
    const monday = screen.getByLabelText('WhatsApp mar 8 dic')
    await user.clear(monday)
    await user.type(monday, '5')
    await user.click(screen.getByRole('button', { name: 'Guardar recuento' }))
    expect(await screen.findByText('Recuento guardado.')).toBeTruthy()
    expect(puts(fetcher)).toEqual([
      { business_date: '2026-12-09', channel: 'whatsapp', count: 7 },
      { business_date: '2026-12-08', channel: 'whatsapp', count: 5 },
    ])
  })

  it('refuses a count that is not a whole number from 0 to 10000 and sends nothing', async () => {
    const fetcher = stubReportsApi()
    const user = openPage(<TallyPage />)
    await user.type(await screen.findByLabelText('WhatsApp mié 9 dic'), '10001')
    await user.click(screen.getByRole('button', { name: 'Guardar recuento' }))
    expect(await screen.findByText('Escribe un número entero de 0 a 10000.')).toBeTruthy()
    expect(puts(fetcher)).toEqual([])
  })

  it('refuses text that is not a number', async () => {
    const fetcher = stubReportsApi()
    const user = openPage(<TallyPage />)
    await user.type(await screen.findByLabelText('WhatsApp mié 9 dic'), 'tres')
    await user.click(screen.getByRole('button', { name: 'Guardar recuento' }))
    expect(await screen.findByText('Escribe un número entero de 0 a 10000.')).toBeTruthy()
    expect(puts(fetcher)).toEqual([])
  })

  it('says when nothing changed', async () => {
    const fetcher = stubReportsApi()
    const user = openPage(<TallyPage />)
    await screen.findByLabelText('WhatsApp mié 9 dic')
    await user.click(screen.getByRole('button', { name: 'Guardar recuento' }))
    expect(await screen.findByText('No hay cambios que guardar.')).toBeTruthy()
    expect(puts(fetcher)).toEqual([])
  })

  it('keeps the typed counts and shows an error when saving fails', async () => {
    stubReportsApi({ [TALLY_URL]: () => new Response(null, { status: 500 }) })
    const user = openPage(<TallyPage />)
    await user.type(await screen.findByLabelText('WhatsApp mié 9 dic'), '3')
    await user.click(screen.getByRole('button', { name: 'Guardar recuento' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect((screen.getByLabelText('WhatsApp mié 9 dic') as HTMLInputElement).value).toBe('3')
  })

  it('shows the no-permission message on 403', async () => {
    stubReportsApi({ [WEEK_URL]: () => new Response(null, { status: 403 }) })
    openPage(<TallyPage />)
    expect(await screen.findByText('No tienes permiso para ver los informes.')).toBeTruthy()
  })

  it('sends a signed-out visitor to the login', async () => {
    stubReportsApi({ [WEEK_URL]: () => new Response(null, { status: 401 }) })
    openPage(<TallyPage />)
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('has the section tabs before its heading', async () => {
    stubReportsApi()
    openPage(<TallyPage />)
    const heading = await screen.findByRole('heading', { level: 1, name: 'Cierre y exportaciones' })
    const tabs = screen.getByRole('navigation', { name: 'Informes' })
    expect(tabs.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})
