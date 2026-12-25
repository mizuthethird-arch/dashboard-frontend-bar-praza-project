// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { GiftCardsPage } from './GiftCardsPage'

const LIST = 'GET /api/v1/gift-cards'
const ISSUE = 'POST /api/v1/gift-cards/issue'
const MOVEMENTS = 'GET /api/v1/gift-cards/g1/movements'
const CARD = {
  id: 'g1',
  last4: '7Q2K',
  amount_cents: 5000,
  balance_cents: 3250,
  recipient_email: 'marta@correo.example',
  expires_at: '2027-12-01T00:00:00.000Z',
  status: 'active',
}
const USE = {
  id: 'u1',
  last4: '7Q2K',
  order_id: 'abcdef12-0000-4000-8000-000000000001',
  amount_cents: 1750,
  created_at: '2026-12-23T19:14:00.000Z',
}
const BOARD = {
  live_balance_cents: 124_000,
  sold_month: { count: 14, amount_cents: 61_000 },
  redeemed_month: { count: 22, amount_cents: 38_850 },
  items: [CARD],
  redemptions: [USE],
}
const EMPTY = { ...BOARD, items: [], redemptions: [] }
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const row = (name: string | RegExp) => screen.findByRole('row', { name })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openIssue(answer = ok({ code: 'BPRZ-AAAA-BBBB-CCCC-DDDD' }, 201)) {
  const api = stubPanelApi({ [LIST]: ok(EMPTY), [ISSUE]: answer })
  const user = openPage(<GiftCardsPage />)
  await screen.findByText('Sin tarjetas regalo')
  await user.click(button('Emitir tarjeta'))
  return { ...api, user }
}

describe('the gift cards', () => {
  it('shows the totals, the cards and the last redemptions, never a whole code', async () => {
    const other = { ...CARD, id: 'g2', last4: '9XTE', balance_cents: 0, recipient_email: null }
    stubPanelApi({ [LIST]: ok({ ...BOARD, items: [CARD, { ...other, status: 'spent' }] }) })
    openPage(<GiftCardsPage />)
    expect(
      await row(/7Q2K 50,00 € 32,50 € marta@correo.example diciembre 2027 Con saldo/),
    ).toBeTruthy()
    expect(await row(/9XTE 50,00 € 0,00 € — diciembre 2027 Agotada/)).toBeTruthy()
    expect(await row(/mié 23 dic · 20:14 ···· 7Q2K abcdef12 -17,50 €/)).toBeTruthy()
    const sold = within(screen.getByRole('region', { name: 'Vendidas este mes' }))
    expect(sold.getByText('14')).toBeTruthy()
    expect(sold.getByText('610,00 €')).toBeTruthy()
    expect(screen.getByText('por canjear')).toBeTruthy()
    expect(screen.queryByText('pasivo pendiente')).toBeNull()
  })

  it('opens the movements of a card', async () => {
    const at = '2026-12-01T10:00:00.000Z'
    stubPanelApi({
      [LIST]: ok(BOARD),
      [MOVEMENTS]: ok({
        items: [
          { id: 'm1', kind: 'issue', amount_cents: 5000, order_id: null, created_at: at },
          {
            id: 'm2',
            kind: 'redeem',
            amount_cents: -1750,
            order_id: USE.order_id,
            created_at: at,
          },
        ],
      }),
    })
    const user = openPage(<GiftCardsPage />)
    await user.click(await screen.findByRole('button', { name: 'Movimientos de ···· 7Q2K' }))
    expect(await row(/Emisión — 50,00 €/)).toBeTruthy()
    expect(await row(/Canje abcdef12 -17,50 €/)).toBeTruthy()
    await user.click(button('Cerrar'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says when the movements do not come as they should', async () => {
    stubPanelApi({ [LIST]: ok(BOARD), [MOVEMENTS]: ok({ items: [{ id: 1 }] }) })
    const user = openPage(<GiftCardsPage />)
    await user.click(await screen.findByRole('button', { name: 'Movimientos de ···· 7Q2K' }))
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('issues a card paid in cash and shows its code once', async () => {
    const { user, sent, routes } = await openIssue()
    await user.click(button('50,00 €'))
    routes[LIST] = ok(BOARD)
    await user.click(button('Emitir'))
    expect(await screen.findByText('BPRZ-AAAA-BBBB-CCCC-DDDD')).toBeTruthy()
    expect(sent(ISSUE)).toEqual([{ amount_cents: 5000, paid_with: 'cash' }])
    await user.click(screen.getByRole('checkbox', { name: /guardado/ }))
    await user.click(button('Hecho'))
    expect(screen.queryByText('BPRZ-AAAA-BBBB-CCCC-DDDD')).toBeNull()
    expect(await row(/7Q2K 50,00 €/)).toBeTruthy()
  })

  it('checks the amount and the email before it sends', async () => {
    const { user, sent } = await openIssue()
    await user.click(button('Otro importe'))
    for (const amount of ['4,99', '300,01', 'mucho']) {
      await user.clear(screen.getByLabelText('Importe (€)'))
      await user.type(screen.getByLabelText('Importe (€)'), amount)
      await user.click(button('Emitir'))
      expect(screen.getByRole('alert').textContent).toMatch(/de 5,00 € a 300,00 €/)
    }
    await user.clear(screen.getByLabelText('Importe (€)'))
    await user.type(screen.getByLabelText('Importe (€)'), '12,50')
    await user.type(screen.getByLabelText(/Enviar a/), 'marta')
    await user.click(button('Emitir'))
    expect(screen.getByRole('alert').textContent).toBe('Revisa el email.')
    expect(sent(ISSUE)).toEqual([])

    await user.type(screen.getByLabelText(/Enviar a/), '@correo.example')
    await user.type(screen.getByLabelText('Mensaje'), ' Parabéns ')
    await user.click(button('Datáfono'))
    await user.click(button('Emitir'))
    await screen.findByText('Tarjeta emitida')
    expect(sent(ISSUE)).toEqual([
      {
        amount_cents: 1250,
        paid_with: 'card_terminal',
        recipient_email: 'marta@correo.example',
        message: 'Parabéns',
      },
    ])
  })

  it.each([
    ['no_open_shift', 409, 'Abre el turno antes de cobrar la tarjeta.'],
    ['payments_unavailable', 503, /La tarjeta no ha cambiado/],
  ])('explains %s and keeps the form', async (code, status, words) => {
    const { user } = await openIssue(refused(status, code))
    await user.click(button('Emitir'))
    expect((await screen.findByRole('alert')).textContent).toMatch(words)
    await user.click(button('Cancelar'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('does not take an answer without a code', async () => {
    const { user } = await openIssue(ok({}, 201))
    await user.click(button('Emitir'))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText('Tarjeta emitida')).toBeNull()
  })

  it.each([
    ['a list without totals', { ...BOARD, sold_month: null }],
    ['a card without a balance', { ...BOARD, items: [{ ...CARD, balance_cents: null }] }],
    ['a redemption without an order', { ...BOARD, redemptions: [{ ...USE, order_id: null }] }],
  ])('offers to load again after %s', async (_name, body) => {
    stubPanelApi({ [LIST]: ok(body) })
    openPage(<GiftCardsPage />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
})
