// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, stubPanelApi } from '../../../test/panel-api'
import { CONCERT, MATCH } from '../../../test/reservations-api'
import { GuestsPage } from './GuestsPage'

const EVENTS = 'GET /api/v1/events'
const WAITLIST = 'GET /api/v1/waitlist'
const NOTIFY = 'POST /api/v1/waitlist/notify'
const guestsOf = (id: string) => `GET /api/v1/events/${id}/rsvps`
const AT = '2026-12-23T10:00:00.000Z'
const GUESTS = { going: 5, items: [{ id: 'g1', name: 'Rubén', party_size: 5, created_at: AT }] }
const waiting = (id: string, over = {}) => ({
  id,
  contact: '··· 333',
  channel: 'sms',
  created_at: AT,
  notified_at: null,
  ...over,
})
const NOBODY = { waiting: 0, items: [] }
const notifyAll = () => screen.findByRole<HTMLButtonElement>('button', { name: /Avisar a todos/ })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('who comes to an event', () => {
  it('shows the next event with sign-up, and another when it is chosen', async () => {
    const closed = { ...MATCH, id: 'e3', title: 'Sin lista', rsvp_enabled: false }
    stubPanelApi({
      [EVENTS]: ok({ items: [MATCH, CONCERT, closed] }),
      [guestsOf('e1')]: ok(GUESTS),
      [guestsOf('e2')]: ok({ going: 0, items: [] }),
      [WAITLIST]: ok(NOBODY),
    })
    const user = openPage(<GuestsPage />)
    expect(await screen.findByText('Todavía no se ha apuntado nadie.')).toBeTruthy()
    expect(screen.getByText('0 asistentes')).toBeTruthy()
    const select = screen.getByLabelText('Evento')
    expect(within(select).getAllByRole('option')).toHaveLength(2)
    await user.selectOptions(select, 'e1')
    expect(await screen.findByText('5 asistentes de 60')).toBeTruthy()
    expect(screen.getByRole('row', { name: 'Rubén 5 mié 23 dic · 11:00' })).toBeTruthy()
  })

  it('links the file of the guests of the event chosen, when there are some', async () => {
    const odd = { ...MATCH, id: 'e/4', title: 'Magosto', starts_at: '2026-12-27T20:00:00.000Z' }
    stubPanelApi({
      [EVENTS]: ok({ items: [MATCH, CONCERT, odd] }),
      [guestsOf('e1')]: ok(GUESTS),
      [guestsOf('e2')]: ok({ going: 0, items: [] }),
      [guestsOf('e%2F4')]: ok(GUESTS),
      [WAITLIST]: ok(NOBODY),
    })
    const user = openPage(<GuestsPage />)
    await screen.findByText('Todavía no se ha apuntado nadie.')
    expect(screen.queryByRole('link', { name: 'Descargar CSV' })).toBeNull()
    for (const [id, encoded] of [
      ['e1', 'e1'],
      ['e/4', 'e%2F4'],
    ]) {
      await user.selectOptions(screen.getByLabelText('Evento'), id)
      const link = await screen.findByRole('link', { name: 'Descargar CSV' })
      expect(link.getAttribute('href')).toBe(`/api/v1/events/${encoded}/rsvps?format=csv`)
      expect(link.hasAttribute('download')).toBe(true)
    }
  })

  it('says where to turn the sign-up on', async () => {
    stubPanelApi({ [EVENTS]: ok({ items: [] }), [WAITLIST]: ok(NOBODY) })
    openPage(<GuestsPage />)
    expect(await screen.findByText(/Actívalo en Agenda/)).toBeTruthy()
  })

  it('offers to load again when the answers are not the ones of the contract', async () => {
    stubPanelApi({
      [EVENTS]: ok({ items: [MATCH] }),
      [guestsOf('e1')]: ok({ items: [] }),
      [WAITLIST]: ok({ items: [] }),
    })
    openPage(<GuestsPage />)
    await vi.waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Reintentar' })).toHaveLength(2),
    )
  })
})

describe('the waitlist', () => {
  const routes = { [EVENTS]: ok({ items: [] }) }

  it('tells everyone at once, and shows who was told', async () => {
    const api = stubPanelApi({
      ...routes,
      [WAITLIST]: ok({ waiting: 1, items: [waiting('w1'), waiting('w2', { channel: 'push' })] }),
      [NOTIFY]: ok({ notified: 1, failed: 0 }),
    })
    const user = openPage(<GuestsPage />)
    expect(await screen.findAllByText('Esperando')).toHaveLength(2)
    api.routes[WAITLIST] = ok({
      waiting: 0,
      items: [waiting('w1', { notified_at: '2026-12-23T19:52:00.000Z' })],
    })
    await user.click(await notifyAll())
    expect(await screen.findByText('Avisados: 1.')).toBeTruthy()
    expect(await screen.findByText('Avisado 20:52')).toBeTruthy()
    expect((await notifyAll()).disabled).toBe(true)
  })

  it('says how many could not be told, and when the answer is broken', async () => {
    const api = stubPanelApi({
      ...routes,
      [WAITLIST]: ok({ waiting: 3, items: [waiting('w1')] }),
      [NOTIFY]: ok({ notified: 2, failed: 1 }),
    })
    const user = openPage(<GuestsPage />)
    await screen.findByText('Esperando')
    await user.click(await notifyAll())
    expect(await screen.findByText('Avisados: 2. No se pudo avisar a 1.')).toBeTruthy()
    api.routes[NOTIFY] = ok({})
    await user.click(await notifyAll())
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('says when nobody waits', async () => {
    stubPanelApi({ ...routes, [WAITLIST]: ok(NOBODY) })
    openPage(<GuestsPage />)
    expect(await screen.findByText('No espera nadie.')).toBeTruthy()
    expect((await notifyAll()).disabled).toBe(true)
  })
})
