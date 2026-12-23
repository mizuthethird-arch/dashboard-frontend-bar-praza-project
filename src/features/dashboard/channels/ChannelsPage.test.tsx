// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'

import {
  EXTERNAL,
  GLOVO,
  JUST_EAT,
  json,
  list,
  refusal,
  sentWith,
  stubChannelsApi,
  THREAD,
  UBER,
  empty,
} from '../../../test/channels-api'
import { ChannelsPage } from './ChannelsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const card = async (name: string) => within(await screen.findByRole('region', { name }))

describe('the Delivery tab', () => {
  it('shows each platform with its state, percentages and last sync', async () => {
    stubChannelsApi()
    openPage(<ChannelsPage />)
    const glovo = await card('Glovo')
    expect(glovo.getByText('Conectado')).toBeTruthy()
    expect(glovo.getByText('30 %')).toBeTruthy()
    expect(glovo.getByText('+12,5 %')).toBeTruthy()
    expect(glovo.getByText('Abierto')).toBeTruthy()
    const uber = await card('Uber Eats')
    expect(uber.getByText('Pausado')).toBeTruthy()
    expect(uber.getByRole('alert').textContent).toContain('cambia la carta en su web')
    const justEat = await card('Just Eat')
    expect(justEat.getByText('Sin conectar')).toBeTruthy()
    expect(justEat.queryByText('Recibir pedidos')).toBeNull()
  })

  it('lists the orders that came in, with the reason of a refused one', async () => {
    stubChannelsApi({
      'GET /external-orders': list(
        EXTERNAL,
        {
          ...EXTERNAL,
          id: 'e2',
          order_number: null,
          status: 'rejected',
          reason: 'product_unavailable',
        },
        { ...EXTERNAL, id: 'e3', status: 'rejected', reason: 'something_new' },
        { ...EXTERNAL, id: 'e4', status: 'on_its_way' },
      ),
    })
    openPage(<ChannelsPage />)
    const orders = await card('Bandeja de pedidos de delivery')
    expect((await orders.findAllByText('#58')).length).toBe(3)
    expect(orders.getByText('Rechazado · producto agotado')).toBeTruthy()
    expect(orders.getByText('Rechazado')).toBeTruthy()
    expect(orders.getByText('on_its_way')).toBeTruthy()
    expect(orders.getAllByText('24,50 €').length).toBe(4)
  })

  it('says so when no order came in', async () => {
    stubChannelsApi({ 'GET /external-orders': list() })
    openPage(<ChannelsPage />)
    expect(await screen.findByText('Todavía no ha entrado ningún pedido de delivery.')).toBeTruthy()
  })

  it('pauses and resumes a platform', async () => {
    const fetcher = stubChannelsApi({
      'POST /channels/glovo/pause': json({ ...GLOVO, accepting: false }),
    })
    openPage(<ChannelsPage />)
    fireEvent.click((await card('Glovo')).getByRole('button', { name: 'Pausar' }))
    expect(await (await card('Glovo')).findByRole('button', { name: 'Reanudar' })).toBeTruthy()
    expect(sentWith(fetcher, 'POST')).toEqual([
      { path: '/channels/glovo/pause', body: { paused: true } },
    ])
  })

  it('pauses only the platforms that take orders with Pausar todos los canales', async () => {
    const fetcher = stubChannelsApi({
      'POST /channels/glovo/pause': json({ ...GLOVO, accepting: false }),
    })
    openPage(<ChannelsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar todos los canales' }))
    expect(await screen.findByText('Todos los canales están en pausa.')).toBeTruthy()
    expect(sentWith(fetcher, 'POST').length).toBe(1)
    const all = screen.getByRole('button', { name: 'Pausar todos los canales' })
    expect((all as HTMLButtonElement).disabled).toBe(true)
  })

  it('sends the menu and names the dishes the platform cannot sell', async () => {
    stubChannelsApi({
      'POST /channels/glovo/menu-sync': json({ sent: 40, sold_out: 2, skipped: ['Bocadillo'] }),
    })
    openPage(<ChannelsPage />)
    fireEvent.click((await card('Glovo')).getByRole('button', { name: 'Sincronizar carta' }))
    expect(
      await screen.findByText(
        'Carta enviada: 40 productos y 2 agotados. No se publican porque hay que elegir algo en ellos: Bocadillo.',
      ),
    ).toBeTruthy()
  })

  it('sends the menu when every dish can be sold', async () => {
    stubChannelsApi({
      'POST /channels/glovo/menu-sync': json({ sent: 40, sold_out: 0, skipped: [] }),
    })
    openPage(<ChannelsPage />)
    fireEvent.click((await card('Glovo')).getByRole('button', { name: 'Sincronizar carta' }))
    expect(await screen.findByText('Carta enviada: 40 productos y 0 agotados.')).toBeTruthy()
  })

  it.each([
    [
      refusal(502, 'provider_unavailable'),
      'El canal no responde ahora. Inténtalo en unos minutos.',
    ],
    [json({ sent: 1 }), 'No se pudo cargar'],
  ])('says that the menu was not sent', async (answer, words) => {
    stubChannelsApi({ 'POST /channels/glovo/menu-sync': answer })
    openPage(<ChannelsPage />)
    const glovo = await card('Glovo')
    fireEvent.click(glovo.getByRole('button', { name: 'Sincronizar carta' }))
    const alert = await glovo.findByRole('alert')
    if (words !== 'No se pudo cargar') expect(alert.textContent).toBe(words)
  })

  it('connects a platform once every field is right', async () => {
    const fetcher = stubChannelsApi({
      'PUT /channels/just_eat': json({ ...GLOVO, id: 'just_eat' }),
    })
    openPage(<ChannelsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Conectar Just Eat' }))
    const dialogAlert = () => within(screen.getByRole('dialog')).getByRole('alert')
    press('Conectar')
    expect(dialogAlert().textContent).toBe('Revisa el ID de restaurante.')
    type('ID de restaurante', 'praza-9')
    press('Conectar')
    expect(dialogAlert().textContent).toContain('16 caracteres')
    type(/Clave de integración/, 'x'.repeat(16))
    press('Conectar')
    expect(dialogAlert().textContent).toContain('La comisión va de 0 a 60 %')
    type(/Comisión/, '27,5')
    type(/Recargo sobre/, '101')
    press('Conectar')
    expect(dialogAlert().textContent).toContain('La comisión va de 0 a 60 %')
    expect(sentWith(fetcher, 'PUT')).toEqual([])
    type(/Recargo sobre/, '10')
    press('Conectar')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sentWith(fetcher, 'PUT')).toEqual([
      {
        path: '/channels/just_eat',
        body: { store_id: 'praza-9', key: 'x'.repeat(16), commission_pct: 27.5, markup_pct: 10 },
      },
    ])
    expect((await card('Just Eat')).getByText('Conectado')).toBeTruthy()
  })

  it('changes the percentages without sending the key again', async () => {
    const fetcher = stubChannelsApi({ 'PUT /channels/glovo': json(GLOVO) })
    openPage(<ChannelsPage />)
    fireEvent.click((await card('Glovo')).getByRole('button', { name: 'Cambiar datos' }))
    press('Guardar')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sentWith(fetcher, 'PUT')[0]?.body).toEqual({
      store_id: 'praza-1',
      commission_pct: 30,
      markup_pct: 12.5,
    })
  })

  it('closes the form without saving', async () => {
    stubChannelsApi({ 'GET /channels': list(JUST_EAT, UBER) })
    openPage(<ChannelsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Conectar Just Eat' }))
    press('Cancelar')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('refuses a list that breaks the contract', async () => {
    stubChannelsApi({ 'GET /channels': list({ id: 'glovo' }) })
    openPage(<ChannelsPage />)
    expect(await (await card('Delivery')).findByText(/No se pudo cargar/)).toBeTruthy()
  })
})

describe('who sees each tab', () => {
  it('shows only the orders and the conversations to who takes orders', async () => {
    const fetcher = stubChannelsApi()
    openPage(<ChannelsPage />, ['orders.view'])
    expect(await card('Bandeja de pedidos de delivery')).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Webhooks' })).toBeNull()
    expect(fetcher.mock.calls.some(([url]) => url === '/api/v1/channels')).toBe(false)
  })

  it('hides a tab that is turned off, and says so when all of them are', async () => {
    const off = (key: string) => ({ key, enabled: false })
    stubChannelsApi({ 'GET /feature-flags': list(off('channels.delivery')) })
    openPage(<ChannelsPage />)
    expect(await screen.findByRole('region', { name: 'Conversaciones' })).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Delivery' })).toBeNull()
    cleanup()
    stubChannelsApi({
      'GET /feature-flags': list(
        off('channels.delivery'),
        off('channels.whatsapp'),
        off('channels.public_api'),
      ),
    })
    openPage(<ChannelsPage />)
    expect(await screen.findByText('Los canales están desactivados.')).toBeTruthy()
  })
})

describe('the WhatsApp tab', () => {
  const open = async (overrides = {}) => {
    const fetcher = stubChannelsApi(overrides)
    openPage(<ChannelsPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'WhatsApp' }))
    return fetcher
  }

  it('shows who wrote with the last two digits only, and closes a conversation', async () => {
    const other = { ...THREAD, id: 't2', phone_hint: '77', order_number: null }
    const fetcher = await open({
      'GET /whatsapp/threads': list(THREAD, other),
      'POST /whatsapp/threads/t1/close': empty,
    })
    expect(await screen.findByText('··· 42')).toBeTruthy()
    expect(screen.getByText('#58')).toBeTruthy()
    press('Cerrar la conversación de ··· 42')
    expect(await screen.findByText('Conversación cerrada.')).toBeTruthy()
    expect(screen.getByText('Cerrada')).toBeTruthy()
    expect(screen.getByText('Sin responder')).toBeTruthy()
    expect(sentWith(fetcher, 'POST')[0]?.path).toBe('/whatsapp/threads/t1/close')
    const link = screen.getByRole('link', { name: 'Abrir en WhatsApp' })
    expect(link.getAttribute('href')).toBe('https://web.whatsapp.com/')
  })

  it('says so when nobody wrote', async () => {
    await open({ 'GET /whatsapp/threads': list() })
    expect(await screen.findByText('Todavía no ha escrito nadie.')).toBeTruthy()
  })
})
