// @vitest-environment jsdom
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { json } from '../../../test/bar-api'
import {
  BILL,
  COMP,
  ORDER_ID,
  ORDER_PAYMENTS,
  PAN_ID,
  PARTS,
  PAYMENT,
  PULPO_ID,
  REFUND,
  SPLIT,
  VINO_ID,
  stubBillApi,
} from '../../../test/bill-api'
import { BillDialog } from './BillDialog'

const BASE = `/api/v1/orders/${ORDER_ID}`
const refusal = (status: number, code: string) =>
  json({ error: { code, message: 'texto' } }, status)
const OPEN = { ...BILL, split: SPLIT }
const PAID_ONE = {
  ...BILL,
  paid_cents: 1375,
  due_cents: 1375,
  split: { ...SPLIT, parts: [{ ...PARTS[0], payment_id: 'p1' }, PARTS[1]] },
}

let onClose: Mock<() => void>
let onChanged: Mock<() => void>

function open(options: { canComp?: boolean; canAsk?: boolean; canRefund?: boolean } = {}) {
  onClose = vi.fn<() => void>()
  onChanged = vi.fn<() => void>()
  render(
    <MemoryRouter>
      <BillDialog
        orderId={ORDER_ID}
        number="M-4"
        canComp={options.canComp ?? true}
        canAsk={options.canAsk ?? false}
        canRefund={options.canRefund ?? false}
        onClose={onClose}
        onChanged={onChanged}
      />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

const bodyOf = (fetcher: ReturnType<typeof stubBillApi>, method: string, url: string) => {
  const call = fetcher.mock.calls.find(
    ([u, init]) => u === url && (init?.method ?? 'GET') === method,
  )
  return JSON.parse(String((call?.[1] as RequestInit).body)) as unknown
}

beforeEach(() => {
  document.cookie = 'bp_csrf=test'
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the bill', () => {
  it('shows the total, what is paid and comped and what is left', async () => {
    stubBillApi({
      [`GET ${BASE}/bill`]: json({ ...BILL, paid_cents: 1000, comped_cents: 150, due_cents: 1600 }),
    })
    open()
    expect(await screen.findByText('Cobrar M-4')).toBeTruthy()
    expect(await screen.findByText('27,50 €')).toBeTruthy()
    expect(screen.getByText('10,00 €')).toBeTruthy()
    expect(screen.getByText('Invitado')).toBeTruthy()
    expect(screen.getByText('16,00 €')).toBeTruthy()
  })

  it('hides the invitado row when nothing was comped', async () => {
    stubBillApi()
    open()
    await screen.findByText('Por cobrar')
    expect(screen.queryByText('Invitado')).toBeNull()
  })

  it('says the bill is paid and offers no way to charge when nothing is left', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json({ ...BILL, paid_cents: 2750, due_cents: 0 }) })
    open()
    expect(await screen.findByText('Cuenta cobrada.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Dividir la cuenta' })).toBeNull()
  })

  it('offers the invitación only with payments.comp', async () => {
    stubBillApi()
    open({ canComp: false })
    await screen.findByRole('button', { name: 'Dividir la cuenta' })
    expect(screen.queryByRole('button', { name: 'Invitación o descuento' })).toBeNull()
  })

  it('closes with the button and with Escape', async () => {
    stubBillApi()
    const user = open()
    await screen.findByText('Por cobrar')
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('shows a failure with a retry', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json({}, 500) })
    open()
    expect(await screen.findByRole('button', { name: /Reintentar/ })).toBeTruthy()
  })

  it('says there is no permission on a 403', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json({}, 403) })
    open()
    expect(await screen.findByText('No tienes permiso para cobrar.')).toBeTruthy()
  })
})

describe('charging the whole bill', () => {
  it('charges the card terminal for what is left, then reloads', async () => {
    const fetcher = stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.click(screen.getByRole('tab', { name: 'Tarjeta' }))
    await user.click(screen.getByRole('button', { name: 'Cobrar 27,50 €' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/payments`)).toEqual({
      method: 'card_terminal',
      amount_cents: 2750,
    })
    expect(fetcher.mock.calls.filter(([url]) => url === `${BASE}/bill`).length).toBeGreaterThan(1)
  })

  it('charges cash with what was handed over and shows the change', async () => {
    const fetcher = stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.type(screen.getByLabelText('Entregado (opcional)'), '30')
    expect(screen.getByText('Cambio: 2,50 €')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cobrar 27,50 €' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/payments`)).toEqual({
      method: 'cash',
      amount_cents: 2750,
      tendered_cents: 3000,
    })
  })

  it('refuses cash handed over below the amount', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.type(screen.getByLabelText('Entregado (opcional)'), '10')
    expect(screen.getByRole('alert').textContent).toContain('Lo entregado no puede ser menos')
    expect(
      (screen.getByRole('button', { name: 'Cobrar 27,50 €' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('refuses a handed over text that is not money', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.type(screen.getByLabelText('Entregado (opcional)'), 'mucho')
    expect(
      (screen.getByRole('button', { name: 'Cobrar 27,50 €' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('shows the words of a refusal and keeps the dialog', async () => {
    stubBillApi({ [`POST ${BASE}/payments`]: refusal(422, 'validation_error') })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.click(screen.getByRole('button', { name: 'Cobrar 27,50 €' }))
    expect(await screen.findByText(/no cuadran con lo que queda por cobrar/)).toBeTruthy()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('asks to open the shift first and keeps the dialog', async () => {
    stubBillApi({ [`POST ${BASE}/payments`]: refusal(409, 'no_open_shift') })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.click(screen.getByRole('button', { name: 'Cobrar 27,50 €' }))
    expect(await screen.findByText('Abre el turno antes de cobrar.')).toBeTruthy()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('goes back to a fresh bill when the part was already paid', async () => {
    const fetcher = stubBillApi({ [`POST ${BASE}/payments`]: refusal(409, 'part_paid') })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.click(screen.getByRole('button', { name: 'Cobrar 27,50 €' }))
    expect(await screen.findByText('Esa parte ya está cobrada.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Dividir la cuenta' })).toBeTruthy()
    expect(fetcher.mock.calls.filter(([url]) => url === `${BASE}/bill`).length).toBeGreaterThan(1)
    expect(onChanged).toHaveBeenCalled()
  })

  it('shows the generic words when the call fails', async () => {
    stubBillApi({ [`POST ${BASE}/payments`]: json({}, 500) })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.click(screen.getByRole('button', { name: 'Cobrar 27,50 €' }))
    expect(await screen.findByText('No se pudo hacer. Inténtalo de nuevo.')).toBeTruthy()
  })

  it('goes back to the bill', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cobrar 27,50 €' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.getByRole('button', { name: 'Dividir la cuenta' })).toBeTruthy()
  })
})

describe('splitting the bill', () => {
  it('splits equally between more people, showing the rounding', async () => {
    const fetcher = stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    expect(screen.getByText(/13,75 €/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Más personas' }))
    expect(screen.getByLabelText('Personas').textContent).toBe('3')
    expect(screen.getByText('La primera parte lleva 0,02 € más por redondeo')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Dividir' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/split`)).toEqual({ mode: 'equal', people: 3 })
  })

  it('keeps the people between 2 and 12', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    expect(
      (screen.getByRole('button', { name: 'Menos personas' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    for (let i = 0; i < 10; i += 1)
      await user.click(screen.getByRole('button', { name: 'Más personas' }))
    expect(screen.getByLabelText('Personas').textContent).toBe('12')
    expect(
      (screen.getByRole('button', { name: 'Más personas' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Menos personas' }))
    expect(screen.getByLabelText('Personas').textContent).toBe('11')
  })

  it('splits by amount: the typed part and the rest', async () => {
    const fetcher = stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    await user.click(screen.getByRole('tab', { name: 'Por importe' }))
    const dividir = screen.getByRole('button', { name: 'Dividir' }) as HTMLButtonElement
    expect(dividir.disabled).toBe(true)
    await user.type(screen.getByLabelText('Importe de esta parte'), '20')
    expect(screen.getByText('7,50 €')).toBeTruthy()
    await user.click(dividir)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/split`)).toEqual({
      mode: 'amount',
      amounts_cents: [2000, 750],
    })
  })

  it.each(['0', '27,50', '30', 'abc'])('does not split by the amount %s', async (typed) => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    await user.click(screen.getByRole('tab', { name: 'Por importe' }))
    await user.type(screen.getByLabelText('Importe de esta parte'), typed)
    expect((screen.getByRole('button', { name: 'Dividir' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
  })

  it('splits by dishes into accounts', async () => {
    const fetcher = stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    await user.click(screen.getByRole('tab', { name: 'Por platos' }))
    const dividir = screen.getByRole('button', { name: 'Dividir' }) as HTMLButtonElement
    expect(dividir.disabled).toBe(true)
    await user.selectOptions(screen.getByLabelText('Cuenta de Albariño copa 2'), '1')
    await user.selectOptions(screen.getByLabelText('Cuenta de Pan de Cea 1'), '1')
    expect(
      screen.getByText('Cuenta A', { selector: 'strong' }).parentElement?.textContent,
    ).toContain('22,50 €')
    expect(
      screen.getByText('Cuenta B', { selector: 'strong' }).parentElement?.textContent,
    ).toContain('5,00 €')
    await user.click(dividir)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/split`)).toEqual({
      mode: 'items',
      groups: [
        {
          label: 'Cuenta A',
          lines: [
            { line_id: PULPO_ID, qty: 1 },
            { line_id: VINO_ID, qty: 1 },
          ],
        },
        {
          label: 'Cuenta B',
          lines: [
            { line_id: VINO_ID, qty: 1 },
            { line_id: PAN_ID, qty: 1 },
          ],
        },
      ],
    })
  })

  it('adds an account and needs every account to have a dish', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    await user.click(screen.getByRole('tab', { name: 'Por platos' }))
    await user.click(screen.getByRole('button', { name: 'Nueva cuenta' }))
    expect(screen.getAllByText(/Cuenta C/).length).toBeGreaterThan(0)
    await user.selectOptions(screen.getByLabelText('Cuenta de Pan de Cea 1'), '1')
    expect((screen.getByRole('button', { name: 'Dividir' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
  })

  it('does not split by dishes once something was paid', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json({ ...BILL, paid_cents: 500, due_cents: 2250 }) })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    await user.click(screen.getByRole('tab', { name: 'Por platos' }))
    expect(screen.getByRole('alert').textContent).toContain('sin cobros ni invitaciones')
    expect((screen.getByRole('button', { name: 'Dividir' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
  })

  it('shows the words of a refusal', async () => {
    stubBillApi({ [`POST ${BASE}/split`]: refusal(409, 'split_in_progress') })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    await user.click(screen.getByRole('button', { name: 'Dividir' }))
    expect(await screen.findByText(/Ya hay una parte cobrada/)).toBeTruthy()
  })

  it('shows the generic words when the call fails', async () => {
    stubBillApi({ [`POST ${BASE}/split`]: json({}, 500) })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    await user.click(screen.getByRole('button', { name: 'Dividir' }))
    expect(await screen.findByText('No se pudo hacer. Inténtalo de nuevo.')).toBeTruthy()
  })

  it('goes back to the bill', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Dividir la cuenta' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.getByText('Por cobrar')).toBeTruthy()
  })
})

describe('the parts of an open split', () => {
  it('lists the parts and charges one with its part id', async () => {
    const fetcher = stubBillApi({ [`GET ${BASE}/bill`]: json(OPEN) })
    const user = open()
    const parts = await screen.findByRole('region', { name: 'División de la cuenta' })
    expect(within(parts).getByText('Parte 1 · 13,75 €')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Dividir la cuenta' })).toBeNull()
    await user.click(within(parts).getByRole('button', { name: 'Cobrar parte 2' }))
    await user.click(screen.getByRole('tab', { name: 'Tarjeta' }))
    await user.click(screen.getByRole('button', { name: 'Cobrar 13,75 €' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/payments`)).toEqual({
      method: 'card_terminal',
      amount_cents: 1375,
      split_part_id: 'd2',
    })
  })

  it('names the parts of a split by dishes with their account', async () => {
    const parts = [
      { ...PARTS[0], label: 'Cuenta A' },
      { ...PARTS[1], label: 'Cuenta B' },
    ]
    stubBillApi({
      [`GET ${BASE}/bill`]: json({ ...BILL, split: { ...SPLIT, mode: 'items', parts } }),
    })
    open()
    expect(await screen.findByText('Cuenta A · 13,75 €')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cobrar cuenta b' })).toBeTruthy()
  })

  it('marks a paid part and keeps the split once a part is paid', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json(PAID_ONE) })
    open()
    const parts = await screen.findByRole('region', { name: 'División de la cuenta' })
    expect(within(parts).getByText('Pagada')).toBeTruthy()
    expect(within(parts).queryByRole('button', { name: 'Cobrar parte 1' })).toBeNull()
    expect(within(parts).queryByRole('button', { name: 'Cancelar división' })).toBeNull()
  })

  it('cancels the split and reloads', async () => {
    const fetcher = stubBillApi({ [`GET ${BASE}/bill`]: json(OPEN) })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cancelar división' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(
      fetcher.mock.calls.some(
        ([url, init]) => url === `${BASE}/split` && init?.method === 'DELETE',
      ),
    ).toBe(true)
  })

  it('says why the split could not be cancelled', async () => {
    stubBillApi({
      [`GET ${BASE}/bill`]: json(OPEN),
      [`DELETE ${BASE}/split`]: refusal(409, 'split_in_progress'),
    })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cancelar división' }))
    expect(await screen.findByText(/Ya hay una parte cobrada/)).toBeTruthy()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('says so when cancelling fails to connect', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json(OPEN), [`DELETE ${BASE}/split`]: json({}, 500) })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Cancelar división' }))
    expect(await screen.findByText('No se pudo hacer. Inténtalo de nuevo.')).toBeTruthy()
  })
})

describe('the invitación or discount', () => {
  it('invites lines with a reason', async () => {
    const fetcher = stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    const aplicar = screen.getByRole('button', { name: 'Aplicar invitación' }) as HTMLButtonElement
    expect(aplicar.disabled).toBe(true)
    await user.click(screen.getByLabelText(/2× Albariño copa/))
    expect(screen.getByText('20,50 €')).toBeTruthy()
    await user.selectOptions(screen.getByLabelText(/Motivo/), 'long_wait')
    await user.click(aplicar)
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/comps`)).toEqual({
      kind: 'lines',
      reason: 'long_wait',
      lines: [{ line_id: VINO_ID, qty: 2 }],
    })
  })

  it('asks someone with the permission to approve it when the person may not comp', async () => {
    const approval = {
      id: 'a1',
      action: 'comp',
      order_id: ORDER_ID,
      order_number: 'M-4',
      detail: 'Descuento de 10 %',
      requested_by_name: 'Brais',
      created_at: '2026-12-13T12:00:00.000Z',
      expires_at: '2026-12-13T12:10:00.000Z',
    }
    const { routes, sent } = stubPanelApi({
      [`GET ${BASE}/bill`]: ok(BILL),
      'POST /api/v1/approvals': refused(409, 'already_requested'),
      'POST /api/v1/approvals/a1/decide': ok({ ...approval, status: 'approved' }),
    })
    const user = open({ canComp: false, canAsk: true })
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    await user.click(screen.getByLabelText(/2× Albariño copa/))
    await user.selectOptions(screen.getByLabelText(/Motivo/), 'long_wait')
    await user.click(screen.getByRole('button', { name: 'Pedir aprobación' }))
    expect(await screen.findByText('Esta acción ya espera una aprobación.')).toBeTruthy()

    routes['POST /api/v1/approvals'] = ok({ approval, approvers: [{ id: 's9', name: 'Ana' }] }, 201)
    await user.click(screen.getByRole('button', { name: 'Pedir aprobación' }))
    await user.type(await screen.findByLabelText('PIN de quien aprueba'), '1234')
    await user.click(screen.getByRole('button', { name: 'Aprobar' }))
    await screen.findByText('Por cobrar')
    expect(onChanged).toHaveBeenCalled()
    expect(sent('POST /api/v1/approvals').at(-1)).toMatchObject({
      action: 'comp',
      order_id: ORDER_ID,
      comp: { kind: 'lines', reason: 'long_wait' },
    })
  })

  it('lets a line be unticked again', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    const pan = screen.getByLabelText(/1× Pan de Cea/)
    await user.click(pan)
    await user.click(pan)
    expect(
      (screen.getByRole('button', { name: 'Aplicar invitación' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('shows only the lines with units left', async () => {
    const comped = { ...COMP, kind: 'lines', lines: [{ line_id: PAN_ID, qty: 1 }] }
    stubBillApi({ [`GET ${BASE}/bill`]: json({ ...BILL, comps: [comped] }) })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    expect(screen.queryByLabelText(/Pan de Cea/)).toBeNull()
  })

  it('says when no line is left to invite', async () => {
    const all = [PULPO_ID, VINO_ID, PAN_ID].map((id, i) => ({ line_id: id, qty: i === 1 ? 2 : 1 }))
    stubBillApi({
      [`GET ${BASE}/bill`]: json({ ...BILL, comps: [{ ...COMP, kind: 'lines', lines: all }] }),
    })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    expect(screen.getByText('Ya no quedan líneas por invitar.')).toBeTruthy()
  })

  it('takes a percent off', async () => {
    const fetcher = stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    await user.click(screen.getByRole('tab', { name: '% del total' }))
    await user.type(screen.getByLabelText('Porcentaje (1 a 100)'), '10')
    expect(screen.getByText('24,75 €')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Aplicar invitación' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/comps`)).toEqual({
      kind: 'percent',
      reason: 'regular_customer',
      percent: 10,
    })
  })

  it('takes an amount off', async () => {
    const fetcher = stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    await user.click(screen.getByRole('tab', { name: 'Importe' }))
    await user.type(screen.getByLabelText('Importe a quitar'), '5')
    expect(screen.getByText('22,50 €')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Aplicar invitación' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', `${BASE}/comps`)).toEqual({
      kind: 'amount',
      reason: 'regular_customer',
      amount_cents: 500,
    })
  })

  it.each([
    ['% del total', 'Porcentaje (1 a 100)', '0'],
    ['% del total', 'Porcentaje (1 a 100)', '150'],
    ['Importe', 'Importe a quitar', '0'],
    ['Importe', 'Importe a quitar', 'nada'],
  ])('does not apply %s with %s %s', async (tab, label, typed) => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    await user.click(screen.getByRole('tab', { name: tab }))
    await user.type(screen.getByLabelText(label), typed)
    expect(
      (screen.getByRole('button', { name: 'Aplicar invitación' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('never shows a new total below zero', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    await user.click(screen.getByRole('tab', { name: 'Importe' }))
    await user.type(screen.getByLabelText('Importe a quitar'), '99')
    expect(screen.getByText('0,00 €')).toBeTruthy()
  })

  it('shows the words of a refusal', async () => {
    stubBillApi({ [`POST ${BASE}/comps`]: refusal(409, 'split_open') })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    await user.click(screen.getByRole('tab', { name: 'Importe' }))
    await user.type(screen.getByLabelText('Importe a quitar'), '5')
    await user.click(screen.getByRole('button', { name: 'Aplicar invitación' }))
    expect(await screen.findByText(/Hay una división abierta/)).toBeTruthy()
  })

  it('shows the generic words when the call fails', async () => {
    stubBillApi({ [`POST ${BASE}/comps`]: json({}, 500) })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    await user.click(screen.getByRole('tab', { name: 'Importe' }))
    await user.type(screen.getByLabelText('Importe a quitar'), '5')
    await user.click(screen.getByRole('button', { name: 'Aplicar invitación' }))
    expect(await screen.findByText('No se pudo hacer. Inténtalo de nuevo.')).toBeTruthy()
  })

  it('goes back to the bill', async () => {
    stubBillApi()
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Invitación o descuento' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.getByRole('button', { name: 'Dividir la cuenta' })).toBeTruthy()
  })
})

describe('refunding a payment', () => {
  const REFUNDS = `/api/v1/payments/${PAYMENT.id}/refunds`
  const cash = ORDER_PAYMENTS.items[0]
  const withRefund = (refunded: number) =>
    json({
      ...ORDER_PAYMENTS,
      refunded_cents: refunded,
      items: [{ ...cash, refunded_cents: refunded }, ORDER_PAYMENTS.items[1]],
    })

  it('shows the payments of the order to the owner only', async () => {
    const fetcher = stubBillApi()
    const user = open({ canRefund: true })
    const list = await screen.findByRole('region', { name: 'Cobros de la cuenta' })
    expect(within(list).getByText('Efectivo · 20,00 €')).toBeTruthy()
    expect(within(list).getByText('Tarjeta · 7,50 €')).toBeTruthy()
    expect(user).toBeTruthy()
    cleanup()
    fetcher.mockClear()
    open({ canRefund: false })
    await screen.findByText('Por cobrar')
    expect(screen.queryByRole('region', { name: 'Cobros de la cuenta' })).toBeNull()
    expect(fetcher.mock.calls.some(([url]) => url === `${BASE}/payments`)).toBe(false)
  })

  it('shows no payments section when the order has no payments or they cannot be read', async () => {
    stubBillApi({ [`GET ${BASE}/payments`]: json({ ...ORDER_PAYMENTS, items: [] }) })
    open({ canRefund: true })
    await screen.findByText('Por cobrar')
    expect(screen.queryByRole('region', { name: 'Cobros de la cuenta' })).toBeNull()
    cleanup()
    stubBillApi({ [`GET ${BASE}/payments`]: json({}, 403) })
    open({ canRefund: true })
    await screen.findByText('Por cobrar')
    expect(screen.queryByRole('region', { name: 'Cobros de la cuenta' })).toBeNull()
  })

  it('refunds part of a payment with a reason, then reloads and shows what was given back', async () => {
    let refunded = false
    const fetcher = stubBillApi({
      [`GET ${BASE}/payments`]: () => (refunded ? withRefund(500)() : json(ORDER_PAYMENTS)()),
      [`POST ${REFUNDS}`]: () => {
        refunded = true
        return json({ ...PAYMENT, payment_id: PAYMENT.id, reason: 'Plato frío' }, 201)()
      },
    })
    const user = open({ canRefund: true })
    await user.click(await screen.findByRole('button', { name: 'Reembolsar efectivo 20,00 €' }))
    expect(screen.getByText(/hasta 20,00 €/)).toBeTruthy()
    await user.type(screen.getByLabelText('Importe a reembolsar'), '5')
    await user.type(screen.getByLabelText('Motivo'), '  Plato frío ')
    await user.click(screen.getByRole('button', { name: 'Reembolsar 5,00 €' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', REFUNDS)).toEqual({ amount_cents: 500, reason: 'Plato frío' })
    const list = await screen.findByRole('region', { name: 'Cobros de la cuenta' })
    expect(within(list).getByText(/reembolsado 5,00 €/)).toBeTruthy()
    expect(screen.getByText('Reembolsado')).toBeTruthy()
  })

  it('refunds all that is left when no amount is typed', async () => {
    const cardRefunds = `/api/v1/payments/${String(ORDER_PAYMENTS.items[1]?.id)}/refunds`
    const fetcher = stubBillApi({ [`POST ${cardRefunds}`]: json(REFUND, 201) })
    const user = open({ canRefund: true })
    await user.click(await screen.findByRole('button', { name: 'Reembolsar tarjeta 7,50 €' }))
    await user.type(screen.getByLabelText('Motivo'), 'Pedido cancelado')
    await user.click(screen.getByRole('button', { name: 'Reembolsar 7,50 €' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(bodyOf(fetcher, 'POST', cardRefunds)).toEqual({
      amount_cents: 750,
      reason: 'Pedido cancelado',
    })
  })

  it('does not let the owner refund more than is left, nothing, or without a reason', async () => {
    stubBillApi({ [`GET ${BASE}/payments`]: withRefund(500) })
    const user = open({ canRefund: true })
    await user.click(await screen.findByRole('button', { name: 'Reembolsar efectivo 20,00 €' }))
    const send = screen.getByRole('button', { name: /^Reembolsar/ })
    expect(send).toHaveProperty('disabled', true)
    await user.type(screen.getByLabelText('Motivo'), 'Motivo claro')
    expect(send).toHaveProperty('disabled', false)
    const amount = screen.getByLabelText('Importe a reembolsar')
    await user.type(amount, '15,01')
    expect(screen.getByRole('alert').textContent).toContain('0,01 € a 15,00 €')
    expect(send).toHaveProperty('disabled', true)
    await user.clear(amount)
    await user.type(amount, '0')
    expect(send).toHaveProperty('disabled', true)
    await user.clear(amount)
    await user.type(amount, 'abc')
    expect(send).toHaveProperty('disabled', true)
    await user.clear(amount)
    await user.type(amount, '15')
    expect(send).toHaveProperty('disabled', false)
    await user.clear(screen.getByLabelText('Motivo'))
    await user.type(screen.getByLabelText('Motivo'), 'ab')
    expect(send).toHaveProperty('disabled', true)
  })

  it('marks a payment refunded in full and offers no refund for it', async () => {
    stubBillApi({ [`GET ${BASE}/payments`]: withRefund(2000) })
    open({ canRefund: true })
    const list = await screen.findByRole('region', { name: 'Cobros de la cuenta' })
    expect(within(list).getByText('Reembolsado')).toBeTruthy()
    expect(within(list).queryByRole('button', { name: 'Reembolsar efectivo 20,00 €' })).toBeNull()
    expect(within(list).getByRole('button', { name: 'Reembolsar tarjeta 7,50 €' })).toBeTruthy()
  })

  it.each([
    ['reauth_required', 403, 'vuelve a iniciar sesión con tu contraseña'],
    ['forbidden', 403, 'Solo el propietario puede reembolsar'],
    ['validation_error', 422, 'no puede pasar de lo que queda por reembolsar'],
  ])('shows the words of the refusal %s and keeps the form', async (code, status, words) => {
    stubBillApi({ [`POST ${REFUNDS}`]: refusal(status, code) })
    const user = open({ canRefund: true })
    await user.click(await screen.findByRole('button', { name: 'Reembolsar efectivo 20,00 €' }))
    await user.type(screen.getByLabelText('Motivo'), 'Motivo claro')
    await user.click(screen.getByRole('button', { name: 'Reembolsar 20,00 €' }))
    expect((await screen.findByRole('alert')).textContent).toContain(words)
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('shows the generic words when the call fails', async () => {
    stubBillApi({ [`POST ${REFUNDS}`]: () => Promise.reject(new TypeError('offline')) })
    const user = open({ canRefund: true })
    await user.click(await screen.findByRole('button', { name: 'Reembolsar efectivo 20,00 €' }))
    await user.type(screen.getByLabelText('Motivo'), 'Motivo claro')
    await user.click(screen.getByRole('button', { name: 'Reembolsar 20,00 €' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo hacer')
  })

  it('goes back to the bill', async () => {
    stubBillApi()
    const user = open({ canRefund: true })
    await user.click(await screen.findByRole('button', { name: 'Reembolsar efectivo 20,00 €' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(await screen.findByRole('region', { name: 'Cobros de la cuenta' })).toBeTruthy()
  })
})

describe('a gift card at the bar', () => {
  const REDEEM = 'POST /api/v1/gift-cards/redeem'
  const CODE = 'BPRZ-AAAA-BBBB-CCCC-DDDD'

  async function openForm(answer = ok({ amount_cents: 1000 })) {
    const api = stubPanelApi({ [`GET ${BASE}/bill`]: ok(BILL), [REDEEM]: answer })
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Tarjeta regalo' }))
    return { ...api, user }
  }
  const use = () => screen.getByRole('button', { name: 'Usar tarjeta' })

  it('takes what the card has and leaves the rest to charge', async () => {
    const { user, sent, routes } = await openForm()
    await user.type(screen.getByLabelText('Código de la tarjeta'), ` ${CODE} `)
    routes[`GET ${BASE}/bill`] = ok({ ...BILL, paid_cents: 1000, due_cents: 1750 })
    await user.click(use())
    expect(await screen.findByRole('button', { name: 'Cobrar 17,50 €' })).toBeTruthy()
    expect(sent(REDEEM)).toEqual([{ code: CODE, order_id: ORDER_ID }])
    expect(onChanged).toHaveBeenCalled()
  })

  it('asks for the whole code, and explains a code that is not valid', async () => {
    const { user, sent } = await openForm(refused(404, 'gift_card_invalid'))
    await user.type(screen.getByLabelText('Código de la tarjeta'), 'BPRZ')
    await user.click(use())
    expect(screen.getByRole('alert').textContent).toMatch(/completo/)
    expect(sent(REDEEM)).toEqual([])
    await user.type(screen.getByLabelText('Código de la tarjeta'), '-AAAA-BBBB-CCCC-DDDD')
    await user.click(use())
    expect(await screen.findByText('Ese código no es válido o ha caducado.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.getByRole('button', { name: 'Tarjeta regalo' })).toBeTruthy()
  })

  it('lists the payments made with a card or on the web', async () => {
    const paid = (id: string, method: string) => ({ ...PAYMENT, id, method, split_part_id: null })
    stubPanelApi({
      [`GET ${BASE}/bill`]: ok(BILL),
      [`GET ${BASE}/payments`]: ok({
        ...ORDER_PAYMENTS,
        items: [paid('p1', 'gift_card'), paid('p2', 'bizum')],
      }),
    })
    open({ canRefund: true })
    expect(await screen.findByText(/^Tarjeta regalo · 13,75 €/)).toBeTruthy()
    expect(screen.getByText(/^Pago en la web · 13,75 €/)).toBeTruthy()
  })
})
