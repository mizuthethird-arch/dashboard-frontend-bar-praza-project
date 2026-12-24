// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import {
  BAR_TICKET,
  MENU,
  MENU_WITH_CHOICES,
  PHONE_TICKET,
  refusal,
  stubTakeOrderApi,
  TICKET,
} from '../../../test/take-order-api'
import { TakeOrderPage } from './TakeOrderPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const calls = (fetcher: ReturnType<typeof stubTakeOrderApi>, method: string, url: string) =>
  fetcher.mock.calls.filter(([path, init]) => path === url && (init?.method ?? 'GET') === method)
const bodyOf = (call: unknown[] | undefined) => JSON.parse(String((call?.[1] as RequestInit).body))
const keyOf = (call: unknown[] | undefined) =>
  ((call?.[1] as RequestInit).headers as Record<string, string>)['Idempotency-Key']

async function openList(overrides = {}, permissions?: string[]) {
  const fetcher = stubTakeOrderApi(overrides)
  const user = openPage(<TakeOrderPage />, permissions)
  await screen.findByRole('button', { name: 'Ver cuenta #12' })
  return { user, fetcher }
}

async function openTicket(overrides = {}, name = 'Ver cuenta #12') {
  const { user, fetcher } = await openList(overrides)
  await user.click(screen.getByRole('button', { name }))
  const ticket = await screen.findByRole('region', { name: name.replace('Ver cuenta ', 'Cuenta ') })
  return { user, fetcher, ticket: within(ticket) }
}

describe('open tickets', () => {
  it('lists them with their name, number, lines and total', async () => {
    await openList()
    const list = within(screen.getByRole('region', { name: 'Cuentas abiertas' }))
    expect(list.getByText('Mesa 4')).toBeTruthy()
    expect(list.getByText('Barra')).toBeTruthy()
    expect(list.getByText('#12')).toBeTruthy()
    expect(list.getByText('13,00 €'.replace(' ', ' '))).toBeTruthy()
  })

  it('says when no ticket is open', async () => {
    stubTakeOrderApi({ 'GET /api/v1/staff/orders': json({ tickets: [] }) })
    openPage(<TakeOrderPage />)
    expect(await screen.findByText('No hay cuentas abiertas.')).toBeTruthy()
  })

  it('names a phone ticket by its customer', async () => {
    await openList({ 'GET /api/v1/staff/orders': json({ tickets: [TICKET, PHONE_TICKET] }) })
    expect(screen.getByText('Teléfono · Xan')).toBeTruthy()
  })

  it('names a phone ticket without a name and a table that is no longer in use', async () => {
    await openList({
      'GET /api/v1/staff/orders': json({
        tickets: [
          { ...TICKET, table_id: 'gone' },
          { ...PHONE_TICKET, customer_name: null },
        ],
      }),
    })
    const list = within(screen.getByRole('region', { name: 'Cuentas abiertas' }))
    expect(list.getByText('Mesa')).toBeTruthy()
    expect(list.getByText('Teléfono')).toBeTruthy()
  })

  it('shows the failure and retries', async () => {
    let fail = true
    stubTakeOrderApi({
      'GET /api/v1/staff/orders': () =>
        fail ? new Response(null, { status: 500 }) : json({ tickets: [TICKET] })(),
    })
    const user = openPage(<TakeOrderPage />)
    const retry = await screen.findByRole('button', { name: /reintentar/i })
    fail = false
    await user.click(retry)
    expect(await screen.findByRole('button', { name: 'Ver cuenta #12' })).toBeTruthy()
  })

  it('sends a closed session to sign-in', async () => {
    stubTakeOrderApi({ 'GET /api/v1/staff/orders': () => new Response(null, { status: 401 }) })
    openPage(<TakeOrderPage />)
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('tells staff without orders.take they have no access', async () => {
    stubTakeOrderApi()
    openPage(<TakeOrderPage />, ['orders.view'])
    expect(await screen.findByText(/no tienes acceso|sin acceso|permiso/i)).toBeTruthy()
  })
})

describe('a new ticket', () => {
  it('opens a table ticket with the chosen active table and a key', async () => {
    const { user, fetcher } = await openList()
    await user.click(screen.getByRole('button', { name: 'Mesa' }))
    const tables = within(screen.getByLabelText('Mesa')).getAllByRole('option')
    expect(tables.map((option) => option.textContent)).toEqual([
      'Elige una mesa',
      'Terraza · Mesa 4',
    ])
    await user.selectOptions(screen.getByLabelText('Mesa'), 'tb4')
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    expect(await screen.findByRole('region', { name: 'Cuenta #15' })).toBeTruthy()
    const call = calls(fetcher, 'POST', '/api/v1/staff/orders')[0]
    expect(bodyOf(call)).toEqual({ channel: 'table', table_id: 'tb4' })
    expect(keyOf(call)).toBeTruthy()
  })

  it('asks for a table before opening a table ticket', async () => {
    const { user, fetcher } = await openList()
    await user.click(screen.getByRole('button', { name: 'Mesa' }))
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    expect(await screen.findByText('Elige una mesa.')).toBeTruthy()
    expect(calls(fetcher, 'POST', '/api/v1/staff/orders')).toHaveLength(0)
  })

  it('opens a bar ticket without a table', async () => {
    const { user, fetcher } = await openList()
    await user.click(screen.getByRole('button', { name: 'Barra' }))
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    await screen.findByRole('region', { name: 'Cuenta #15' })
    expect(bodyOf(calls(fetcher, 'POST', '/api/v1/staff/orders')[0])).toEqual({ channel: 'bar' })
  })

  it('opens a phone ticket with the trimmed customer name and needs one', async () => {
    const { user, fetcher } = await openList()
    await user.click(screen.getByRole('button', { name: 'Teléfono' }))
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    expect(await screen.findByText('Escribe el nombre del cliente.')).toBeTruthy()
    await user.type(screen.getByLabelText('Nombre del cliente'), '  Xan ')
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    await screen.findByRole('region', { name: 'Cuenta #15' })
    expect(bodyOf(calls(fetcher, 'POST', '/api/v1/staff/orders')[0])).toEqual({
      channel: 'phone',
      customer_name: 'Xan',
    })
  })

  it('keeps the same key when the open is retried after a lost connection', async () => {
    let first = true
    const { user, fetcher } = await openList({
      'POST /api/v1/staff/orders': () => {
        if (first) {
          first = false
          throw new TypeError('offline')
        }
        return json({ ...TICKET, id: 'tn', number: '15', lines: [], total_cents: 0 }, 201)()
      },
    })
    await user.click(screen.getByRole('button', { name: 'Barra' }))
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    expect(await screen.findByText('Sin conexión. Inténtalo de nuevo.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    await screen.findByRole('region', { name: 'Cuenta #15' })
    const [one, two] = calls(fetcher, 'POST', '/api/v1/staff/orders')
    expect(keyOf(one)).toBe(keyOf(two))
  })
})

describe('a ticket', () => {
  it('shows the lines with their state and the total', async () => {
    const { ticket } = await openTicket({}, 'Ver cuenta #13')
    expect(ticket.getByText('Caña')).toBeTruthy()
    expect(ticket.getByText('En cocina')).toBeTruthy()
    expect(ticket.getByText('Servido')).toBeTruthy()
    expect(ticket.getByText('Anulado')).toBeTruthy()
    expect(ticket.getByText('Total')).toBeTruthy()
  })

  it('goes back to the list', async () => {
    const { user } = await openTicket()
    await user.click(screen.getByRole('button', { name: 'Volver a cuentas' }))
    expect(screen.queryByRole('region', { name: 'Cuenta #12' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ver cuenta #12' })).toBeTruthy()
  })

  it('filters the menu by category and marks sold-out dishes', async () => {
    const { user, ticket } = await openTicket()
    expect(ticket.getByRole('button', { name: 'Añadir Croquetas · Ración' })).toBeTruthy()
    const soldOut = ticket.getByRole('button', {
      name: 'Pulpo · Media, agotado',
    }) as HTMLButtonElement
    expect(soldOut.disabled).toBe(true)
    await user.click(ticket.getByRole('button', { name: 'Bebidas' }))
    expect(ticket.queryByRole('button', { name: 'Añadir Croquetas · Ración' })).toBeNull()
    expect(ticket.getByRole('button', { name: 'Añadir Caña' })).toBeTruthy()
  })

  it('adds a dish with its note and a key, and shows the new total', async () => {
    const { user, fetcher, ticket } = await openTicket()
    await user.click(ticket.getByRole('button', { name: 'Bebidas' }))
    await user.type(ticket.getByLabelText('Nota para cocina'), 'sin hielo')
    await user.click(ticket.getByRole('button', { name: 'Añadir Caña' }))
    const lines = within(ticket.getByRole('list', { name: 'Líneas de la cuenta' }))
    expect(await lines.findByText('Caña')).toBeTruthy()
    const call = calls(fetcher, 'POST', '/api/v1/orders/t1/items')[0]
    expect(bodyOf(call)).toEqual({ items: [{ variant_id: 'v-cana', qty: 1, note: 'sin hielo' }] })
    expect(keyOf(call)).toBeTruthy()
    expect((ticket.getByLabelText('Nota para cocina') as HTMLInputElement).value).toBe('')
  })

  it('keeps the lines and retries an add with the same key after a lost connection', async () => {
    let first = true
    const { user, fetcher, ticket } = await openTicket({
      'POST /api/v1/orders/t1/items': () => {
        if (first) {
          first = false
          throw new TypeError('offline')
        }
        return json({ ...TICKET, lines: [] }, 201)()
      },
    })
    await user.click(ticket.getByRole('button', { name: 'Añadir Croquetas · Ración' }))
    expect(await ticket.findByText('Sin conexión. Inténtalo de nuevo.')).toBeTruthy()
    expect(
      within(ticket.getByRole('list', { name: 'Líneas de la cuenta' })).getByText(
        'Croquetas · Ración',
      ),
    ).toBeTruthy()
    await user.click(ticket.getByRole('button', { name: 'Añadir Croquetas · Ración' }))
    await vi.waitFor(() =>
      expect(calls(fetcher, 'POST', '/api/v1/orders/t1/items')).toHaveLength(2),
    )
    const [one, two] = calls(fetcher, 'POST', '/api/v1/orders/t1/items')
    expect(keyOf(one)).toBe(keyOf(two))
  })

  it('says a dish is no longer available and reloads the menu', async () => {
    const { user, fetcher, ticket } = await openTicket({
      'POST /api/v1/orders/t1/items': refusal(409, 'product_unavailable'),
    })
    await user.click(ticket.getByRole('button', { name: 'Añadir Croquetas · Ración' }))
    expect(await ticket.findByText('Ese plato ya no está disponible.')).toBeTruthy()
    await vi.waitFor(() => expect(calls(fetcher, 'GET', '/api/v1/menu').length).toBeGreaterThan(1))
  })

  it('says the ticket is closed and reloads the list', async () => {
    const { user, fetcher, ticket } = await openTicket({
      'POST /api/v1/orders/t1/items': refusal(409, 'ticket_closed'),
    })
    await user.click(ticket.getByRole('button', { name: 'Añadir Croquetas · Ración' }))
    expect(await screen.findByText('La cuenta ya está cerrada.')).toBeTruthy()
    await vi.waitFor(() =>
      expect(calls(fetcher, 'GET', '/api/v1/staff/orders').length).toBeGreaterThan(1),
    )
  })

  it('removes an unsent line with its version', async () => {
    const { user, fetcher, ticket } = await openTicket()
    await user.click(ticket.getByRole('button', { name: 'Quitar Croquetas · Ración' }))
    await vi.waitFor(() =>
      expect(
        within(ticket.getByRole('list', { name: 'Líneas de la cuenta' })).queryByText(
          'Croquetas · Ración',
        ),
      ).toBeNull(),
    )
    expect(bodyOf(calls(fetcher, 'DELETE', '/api/v1/orders/t1/items/l1')[0])).toEqual({
      version: 1,
    })
  })

  it('tells when another tablet changed the line first', async () => {
    const { user, ticket } = await openTicket({
      'DELETE /api/v1/orders/t1/items/l1': refusal(409, 'stale_version'),
    })
    await user.click(ticket.getByRole('button', { name: 'Quitar Croquetas · Ración' }))
    expect(
      await ticket.findByText('Otro dispositivo cambió esta línea. Se ha actualizado la cuenta.'),
    ).toBeTruthy()
  })

  it('sends the new lines to the kitchen', async () => {
    const { user, fetcher, ticket } = await openTicket()
    await user.click(ticket.getByRole('button', { name: 'Enviar a cocina' }))
    expect(await ticket.findByText('En cocina')).toBeTruthy()
    expect(calls(fetcher, 'POST', '/api/v1/orders/t1/send-to-kitchen')).toHaveLength(1)
    expect(
      (ticket.getByRole('button', { name: 'Enviar a cocina' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('does not offer the kitchen when every line is already sent', async () => {
    const { ticket } = await openTicket({}, 'Ver cuenta #13')
    expect(
      (ticket.getByRole('button', { name: 'Enviar a cocina' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('says there is nothing new to send when the kitchen refuses', async () => {
    const { user, ticket } = await openTicket({
      'POST /api/v1/orders/t1/send-to-kitchen': refusal(409, 'nothing_to_send'),
    })
    await user.click(ticket.getByRole('button', { name: 'Enviar a cocina' }))
    expect(await ticket.findByText('No hay platos nuevos para enviar.')).toBeTruthy()
  })

  it('marks a sent line served', async () => {
    const { user, fetcher, ticket } = await openTicket({}, 'Ver cuenta #13')
    await user.click(ticket.getByRole('button', { name: 'Marcar servido: Caña' }))
    await vi.waitFor(() => expect(ticket.getAllByText('Servido')).toHaveLength(2))
    expect(calls(fetcher, 'POST', '/api/v1/orders/t2/items/l2/served')).toHaveLength(1)
  })

  it('does not offer served marks without console.status', async () => {
    stubTakeOrderApi()
    const user = openPage(<TakeOrderPage />, ['orders.take'])
    await user.click(await screen.findByRole('button', { name: 'Ver cuenta #13' }))
    const ticket = within(await screen.findByRole('region', { name: 'Cuenta #13' }))
    expect(ticket.queryByRole('button', { name: /Marcar servido/ })).toBeNull()
  })

  it('shows a generic failure for any other error and keeps the ticket', async () => {
    const { user, ticket } = await openTicket({
      'POST /api/v1/orders/t1/send-to-kitchen': () => new Response(null, { status: 500 }),
    })
    await user.click(ticket.getByRole('button', { name: 'Enviar a cocina' }))
    expect(await ticket.findByText('No se pudo guardar. Inténtalo de nuevo.')).toBeTruthy()
  })

  it('loads the menu failure with a retry', async () => {
    let fail = true
    const { user } = await openList({
      'GET /api/v1/menu': () =>
        fail ? new Response(null, { status: 500 }) : json({ categories: [] })(),
    })
    await user.click(screen.getByRole('button', { name: 'Ver cuenta #12' }))
    const retry = await screen.findByRole('button', { name: /reintentar/i })
    fail = false
    await user.click(retry)
    expect(await screen.findByText('La carta está vacía.')).toBeTruthy()
  })

  it('sends a closed session to sign-in when opening or changing a ticket', async () => {
    const { user } = await openList({
      'POST /api/v1/staff/orders': () => new Response(null, { status: 401 }),
    })
    await user.click(screen.getByRole('button', { name: 'Barra' }))
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    expect(await screen.findByText('Login page')).toBeTruthy()
    cleanup()
    const second = await openTicket({
      'POST /api/v1/orders/t1/send-to-kitchen': () => new Response(null, { status: 401 }),
    })
    await second.user.click(second.ticket.getByRole('button', { name: 'Enviar a cocina' }))
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('says a refusal it does not know in general words and keeps the same key', async () => {
    const { user, fetcher, ticket } = await openTicket({
      'POST /api/v1/orders/t1/items': refusal(409, 'conflict'),
    })
    await user.click(ticket.getByRole('button', { name: 'Añadir Croquetas · Ración' }))
    expect(await ticket.findByText('No se pudo guardar. Inténtalo de nuevo.')).toBeTruthy()
    await user.click(ticket.getByRole('button', { name: 'Añadir Croquetas · Ración' }))
    await vi.waitFor(() =>
      expect(calls(fetcher, 'POST', '/api/v1/orders/t1/items')).toHaveLength(2),
    )
    const [one, two] = calls(fetcher, 'POST', '/api/v1/orders/t1/items')
    expect(keyOf(one)).toBe(keyOf(two))
  })

  it('shows the note of a line', async () => {
    const withNote = { ...TICKET, lines: [{ ...TICKET.lines[0], note: 'sin sal' }] }
    await openTicket({ 'GET /api/v1/staff/orders': json({ tickets: [withNote] }) })
    expect(screen.getByText('sin sal')).toBeTruthy()
  })

  it('says a refusal of the open and keeps the form', async () => {
    const { user } = await openList({ 'POST /api/v1/staff/orders': refusal(409, 'conflict') })
    await user.click(screen.getByRole('button', { name: 'Barra' }))
    await user.click(screen.getByRole('button', { name: 'Abrir cuenta' }))
    expect(await screen.findByText('No se pudo guardar. Inténtalo de nuevo.')).toBeTruthy()
  })
})

describe('a dish with choices', () => {
  const ITEMS = '/api/v1/orders/t1/items'
  const RAXO = 'Raxo · Ración'

  async function openChoices(category: string, label: string, overrides = {}) {
    const opened = await openTicket({
      'GET /api/v1/menu': json(MENU_WITH_CHOICES),
      ...overrides,
    })
    const { user, ticket } = opened
    await user.click(await ticket.findByRole('button', { name: category }))
    await user.click(ticket.getByRole('button', { name: `Añadir ${label}` }))
    const choices = within(await ticket.findByRole('region', { name: `Elige: ${label}` }))
    const addButton = () =>
      choices.getByRole('button', { name: 'Añadir a la cuenta' }) as HTMLButtonElement
    const option = (name: RegExp) => choices.getByLabelText(name) as HTMLInputElement
    return { ...opened, choices, addButton, option }
  }

  const closed = (label = RAXO) =>
    screen.queryByRole('region', { name: `Elige: ${label}` }) === null

  it('asks for the choices and sends nothing until they are made', async () => {
    const { user, fetcher, choices, addButton, option } = await openChoices('Carnes', RAXO)
    expect(choices.getByRole('group', { name: /^Salsa/ })).toBeTruthy()
    expect(option(/^Dulce/).type).toBe('radio')
    expect(option(/^Queso/).type).toBe('checkbox')
    expect(choices.getByText(/\+1,50\s€/)).toBeTruthy()
    expect(addButton().disabled).toBe(true)
    await user.click(option(/^Dulce/))
    expect(addButton().disabled).toBe(false)
    expect(calls(fetcher, 'POST', ITEMS)).toHaveLength(0)
  })

  it('adds the dish with the ids of its choices and the note, and closes', async () => {
    const { user, fetcher, ticket, addButton, option } = await openChoices('Carnes', RAXO)
    await user.type(ticket.getByLabelText('Nota para cocina'), 'sin sal')
    await user.click(option(/^Dulce/))
    await user.click(option(/^Picante/))
    await user.click(option(/^Queso/))
    await user.click(addButton())
    await vi.waitFor(() => expect(closed()).toBe(true))
    expect(bodyOf(calls(fetcher, 'POST', ITEMS)[0])).toEqual({
      items: [
        { variant_id: 'v-raxo', qty: 1, note: 'sin sal', modifiers: ['m-picante', 'm-queso'] },
      ],
    })
  })

  it('blocks the other options at the maximum and frees them again', async () => {
    const { user, option } = await openChoices('Carnes', RAXO)
    await user.click(option(/^Queso/))
    await user.click(option(/^Bacon/))
    expect(option(/^Huevo/).disabled).toBe(true)
    expect(option(/^Queso/).disabled).toBe(false)
    await user.click(option(/^Queso/))
    expect(option(/^Huevo/).disabled).toBe(false)
  })

  it('closes without sending on Cancelar', async () => {
    const { user, fetcher, choices } = await openChoices('Carnes', RAXO)
    await user.click(choices.getByRole('button', { name: 'Cancelar' }))
    expect(closed()).toBe(true)
    expect(calls(fetcher, 'POST', ITEMS)).toHaveLength(0)
  })

  it('adds a combo by its id, with one option of each course and no sold-out one', async () => {
    const label = 'Menú del día'
    const { user, fetcher, addButton, option } = await openChoices('Menús y combos', label)
    expect(option(/^Pulpo/).disabled).toBe(true)
    await user.click(option(/^Caldo/))
    expect(addButton().disabled).toBe(true)
    await user.click(option(/^Raxo/))
    await user.click(addButton())
    await vi.waitFor(() => expect(closed(label)).toBe(true))
    expect(bodyOf(calls(fetcher, 'POST', ITEMS)[0])).toEqual({
      items: [{ variant_id: 'b1', qty: 1, modifiers: ['o-caldo', 'o-raxo'] }],
    })
  })

  it('retries the same choices with the same key and other choices with a new one', async () => {
    const { user, fetcher, ticket, addButton, option } = await openChoices('Carnes', RAXO, {
      [`POST ${ITEMS}`]: () => {
        throw new TypeError('offline')
      },
    })
    await user.click(option(/^Dulce/))
    await user.click(addButton())
    expect(await ticket.findByText('Sin conexión. Inténtalo de nuevo.')).toBeTruthy()
    await user.click(addButton())
    await vi.waitFor(() => expect(calls(fetcher, 'POST', ITEMS)).toHaveLength(2))
    await vi.waitFor(() => expect(addButton().disabled).toBe(false))
    await user.click(option(/^Picante/))
    await user.click(addButton())
    await vi.waitFor(() => expect(calls(fetcher, 'POST', ITEMS)).toHaveLength(3))
    const [one, two, three] = calls(fetcher, 'POST', ITEMS).map(keyOf)
    expect(one).toBe(two)
    expect(three).not.toBe(one)
  })

  it('sends once when the button is pressed twice', async () => {
    const { user, fetcher, addButton, option } = await openChoices('Carnes', RAXO, {
      [`POST ${ITEMS}`]: () => new Promise<Response>(() => {}),
    })
    await user.click(option(/^Dulce/))
    await user.dblClick(addButton())
    expect(calls(fetcher, 'POST', ITEMS)).toHaveLength(1)
  })

  it.each([
    ['modifier_unavailable', 'Una opción elegida ya no está disponible.', 2],
    ['modifier_choices', 'Revisa las opciones elegidas de ese plato.', 2],
    ['bundle_not_served', 'Ese menú no se sirve a esta hora.', 1],
  ])('explains %s and reads the menu again when it is old', async (code, text, reads) => {
    const { user, fetcher, ticket, addButton, option } = await openChoices('Carnes', RAXO, {
      [`POST ${ITEMS}`]: refusal(409, code),
    })
    await user.click(option(/^Dulce/))
    await user.click(addButton())
    expect(await ticket.findByText(text)).toBeTruthy()
    await vi.waitFor(() => expect(calls(fetcher, 'GET', '/api/v1/menu')).toHaveLength(reads))
  })

  it('shows the choices of a line before its note', async () => {
    const line = { ...TICKET.lines[0], note: 'sin sal', modifiers: [{ name: 'Dulce' }] }
    const { ticket } = await openTicket({
      'GET /api/v1/staff/orders': json({ tickets: [{ ...TICKET, lines: [line] }] }),
    })
    const choice = ticket.getByText('+ Dulce')
    expect(choice.compareDocumentPosition(ticket.getByText('sin sal'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })
})

describe('prices by time', () => {
  const ALWAYS = { days: [1, 2, 3, 4, 5, 6, 7], starts_at: '00:00', ends_at: '24:00' }
  const [raciones, ...others] = MENU.categories
  const [croquetas, ...dishes] = raciones?.items ?? []
  const offers = [
    { ...ALWAYS, price_cents: 520, channels: ['table'] },
    { ...ALWAYS, price_cents: 600, channels: ['table', 'bar'] },
  ]
  const variants = croquetas?.variants.map((variant) => ({ ...variant, offers }))
  const menu = {
    categories: [{ ...raciones, items: [{ ...croquetas, variants }, ...dishes] }, ...others],
  }
  const overrides = { 'GET /api/v1/menu': json(menu) }

  const priceRow = async (ticketName: string) => {
    const { ticket } = await openTicket(overrides, ticketName)
    const add = await ticket.findByRole('button', { name: 'Añadir Croquetas · Ración' })
    return within(add.closest('li') as HTMLElement)
  }

  it('strikes the normal price through and shows the lowest offer of a table', async () => {
    const row = await priceRow('Ver cuenta #12')
    expect(row.getByText('6,50 €').tagName).toBe('S')
    expect(row.getByText('5,20 €')).toBeTruthy()
    expect(row.getByText('Antes 6,50 €, ahora 5,20 €').className).toBe('sr-only')
  })

  it('uses the offers of the channel of the ticket', async () => {
    const row = await priceRow('Ver cuenta #13')
    expect(row.getByText('Antes 6,50 €, ahora 6,00 €')).toBeTruthy()
  })

  it('shows only the normal price to a channel without offers', async () => {
    stubTakeOrderApi({
      ...overrides,
      'GET /api/v1/staff/orders': json({ tickets: [PHONE_TICKET] }),
    })
    const user = openPage(<TakeOrderPage />)
    await user.click(await screen.findByRole('button', { name: 'Ver cuenta #14' }))
    const add = await screen.findByRole('button', { name: 'Añadir Croquetas · Ración' })
    const row = within(add.closest('li') as HTMLElement)
    expect(row.getByText('6,50 €').tagName).toBe('SPAN')
    expect(row.queryByText(/^Antes/)).toBeNull()
  })

  it('keeps the total of the server', async () => {
    const { ticket } = await openTicket(overrides)
    await ticket.findByText('5,20 €')
    expect(ticket.getByText('Total').parentElement?.textContent).toContain('13,00')
  })
})

describe('a dish that is already in the kitchen', () => {
  const VOID = 'DELETE /api/v1/orders/t2/items/l2'
  const voided = {
    ...BAR_TICKET,
    lines: [{ ...BAR_TICKET.lines[0], voided_at: BAR_TICKET.placed_at }],
  }

  async function openBar(permissions?: string[]) {
    const { user, fetcher } = await openList(
      { 'GET /api/v1/staff/orders': json({ tickets: [TICKET, BAR_TICKET] }), [VOID]: json(voided) },
      permissions,
    )
    await user.click(screen.getByRole('button', { name: 'Ver cuenta #13' }))
    return { user, fetcher }
  }

  it('is taken off the bill with a reason', async () => {
    const { user, fetcher } = await openBar()
    await user.click(screen.getByRole('button', { name: 'Anular Caña' }))
    const confirm = screen.getByRole<HTMLButtonElement>('button', { name: 'Anular plato' })
    expect(confirm.disabled).toBe(true)
    await user.type(screen.getByLabelText('Motivo'), ' Se cayó ')
    await user.click(confirm)
    expect(await screen.findByText('Anulado')).toBeTruthy()
    expect(bodyOf(calls(fetcher, 'DELETE', '/api/v1/orders/t2/items/l2')[0])).toEqual({
      version: 1,
      reason: 'Se cayó',
    })
  })

  it('stays when the person goes back', async () => {
    const { user, fetcher } = await openBar()
    await user.click(screen.getByRole('button', { name: 'Anular Caña' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls(fetcher, 'DELETE', '/api/v1/orders/t2/items/l2')).toHaveLength(0)
  })

  it('cannot be voided without orders.cancel', async () => {
    await openBar(['orders.take', 'console.status'])
    expect(screen.queryByRole('button', { name: 'Anular Caña' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Marcar servido: Caña' })).toBeTruthy()
  })
})
