// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'

import {
  DELIVERY,
  empty,
  json,
  list,
  refusal,
  sentWith,
  stubChannelsApi,
  WEBHOOK,
} from '../../../test/channels-api'
import { ChannelsPage } from './ChannelsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const SECRET = 'whsec_test_only'
const created = json({ subscription: { ...WEBHOOK, id: 'w2' }, secret: SECRET })

async function open(overrides = {}) {
  const fetcher = stubChannelsApi(overrides)
  openPage(<ChannelsPage />)
  fireEvent.click(await screen.findByRole('tab', { name: 'Webhooks' }))
  await screen.findByRole('button', { name: 'Añadir endpoint' })
  return fetcher
}

describe('the Webhooks tab', () => {
  it('adds an endpoint and shows its secret once', async () => {
    const fetcher = await open({ 'POST /webhook-subscriptions': created })
    press('Añadir endpoint')
    type('URL (https)', 'erp.example.com')
    press('Guardar endpoint')
    expect(screen.getByRole('alert').textContent).toContain('Escribe la dirección entera')
    type('URL (https)', WEBHOOK.url)
    fireEvent.click(screen.getByLabelText('Pedidos (order.*)'))
    press('Guardar endpoint')
    expect(screen.getByRole('alert').textContent).toBe('Elige al menos un tipo de evento.')
    fireEvent.click(screen.getByLabelText('Carta (menu.*)'))
    press('Guardar endpoint')
    const dialog = within(await screen.findByRole('dialog', { name: 'Secreto de firma' }))
    expect(dialog.getByText(SECRET)).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(dialog.getByLabelText('Lo he guardado en un lugar seguro'))
    press('Hecho')
    expect(screen.queryByText(SECRET)).toBeNull()
    expect(screen.getAllByText(WEBHOOK.url).length).toBe(2)
    expect(sentWith(fetcher, 'POST')).toEqual([
      { path: '/webhook-subscriptions', body: { url: WEBHOOK.url, events: ['menu.*'] } },
    ])
  })

  it('says why a private address is refused', async () => {
    await open({ 'POST /webhook-subscriptions': refusal(422, 'url_not_allowed') })
    press('Añadir endpoint')
    type('URL (https)', 'https://10.0.0.1/hook')
    press('Guardar endpoint')
    expect((await screen.findByRole('alert')).textContent).toBe(
      'La dirección tiene que ser https y pública.',
    )
    press('Cancelar')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('rotates the secret', async () => {
    await open({
      'GET /webhook-subscriptions': list(WEBHOOK, {
        ...WEBHOOK,
        id: 'w3',
        url: 'https://b.example',
      }),
      'POST /webhook-subscriptions/w1/rotate-secret': json({
        subscription: WEBHOOK,
        secret: SECRET,
      }),
    })
    press('Rotar secreto de erp.example.com')
    expect(await screen.findByText(SECRET)).toBeTruthy()
  })

  it('refuses an answer without the secret', async () => {
    await open({ 'POST /webhook-subscriptions/w1/rotate-secret': json({ subscription: WEBHOOK }) })
    press('Rotar secreto de erp.example.com')
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('turns an endpoint off and on again', async () => {
    const fetcher = await open({
      'GET /webhook-subscriptions': list({ ...WEBHOOK, status: 'failing', last_status_code: null }),
      'PATCH /webhook-subscriptions/w1': json({
        ...WEBHOOK,
        status: 'disabled',
        last_delivery_at: null,
      }),
    })
    expect(screen.getByText('Fallando')).toBeTruthy()
    expect(screen.getByText(/^Sin respuesta · /)).toBeTruthy()
    press('Pausar erp.example.com')
    expect(await screen.findByText('Apagado por fallos')).toBeTruthy()
    press('Activar erp.example.com')
    await waitFor(() =>
      expect(sentWith(fetcher, 'PATCH').map(({ body }) => body)).toEqual([
        { active: false },
        { active: true },
      ]),
    )
  })

  it('sends a failed delivery again', async () => {
    const waiting = { ...DELIVERY, id: 'd2', attempt: 1, status: 'pending', status_code: null }
    await open({
      'GET /webhook-deliveries': list(DELIVERY, waiting),
      'POST /webhook-deliveries/d1/resend': empty,
    })
    expect(await screen.findByText('500 · Falló')).toBeTruthy()
    expect(screen.getByText('5 / 5')).toBeTruthy()
    press('Reenviar order.created a erp.example.com')
    expect(await screen.findByText('Se envía otra vez en unos segundos.')).toBeTruthy()
    expect(screen.getByText('500 · Pendiente')).toBeTruthy()
  })

  it('has words for no endpoints and no deliveries', async () => {
    await open({ 'GET /webhook-subscriptions': list(), 'GET /webhook-deliveries': list() })
    expect(screen.getByText('Todavía no hay endpoints.')).toBeTruthy()
    expect(await screen.findByText('Todavía no se ha enviado nada.')).toBeTruthy()
  })
})
