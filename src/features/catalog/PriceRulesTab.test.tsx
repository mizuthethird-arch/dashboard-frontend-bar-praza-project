// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError, type ApiErrorKind } from '../../shared/api/errors'
import { loadMenuSizes, loadPriceRules, savePriceRule, type PriceRule } from './price-rules-api'
import { PriceRulesTab } from './PriceRulesTab'

vi.mock('./price-rules-api', () => ({
  loadMenuSizes: vi.fn(),
  loadPriceRules: vi.fn(),
  savePriceRule: vi.fn(),
}))

const CATEGORIES = [{ id: 'c1', slug: 'vermu', name: 'Vermú y cócteles', sort: 0, count: 1 }]
const PULPO = { dishId: 'd2', dishName: 'Pulpo', category: 'raciones' }
const SIZES = [
  {
    id: 'v1',
    name: 'Copa',
    price_cents: 300,
    dishId: 'd1',
    dishName: 'Vermú de grifo',
    category: 'vermu',
  },
  { id: 'v2', name: 'Media', price_cents: 1100, ...PULPO },
  { id: 'v3', name: 'Ración', price_cents: 1900, ...PULPO },
]
const INPUT = {
  name: 'Hora del vermú',
  kind: 'percent' as const,
  value: 20,
  scope: 'category' as const,
  target_id: 'c1',
  days: [6, 7],
  starts_at: '12:00',
  ends_at: '14:00',
  channels: ['bar' as const, 'table' as const],
  is_active: true,
}
const RULE: PriceRule = { ...INPUT, id: 'r1', target_name: 'Vermú y cócteles' }
const FAILED = 'No se pudo guardar la regla. Inténtalo de nuevo.'
const SATURDAY_NOON = new Date('2026-12-19T11:00:00Z')

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const pick = (label: string, option: string) =>
  userEvent.selectOptions(screen.getByLabelText(label), option)
const picked = (label: string) =>
  (screen.getByLabelText(label) as HTMLSelectElement).selectedOptions[0]?.textContent
const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
const wholeDay = () => screen.getByLabelText('Todo el día') as HTMLInputElement
const activeSwitch = () => screen.getByRole('switch', { name: 'Activar Hora del vermú' })
const row = (name: string) =>
  within(screen.getByRole('button', { name: `Editar ${name}` }).closest('tr') as HTMLElement)

async function openTab() {
  render(<PriceRulesTab categories={CATEGORIES} />)
  await screen.findByRole('table')
}
async function openRule() {
  await openTab()
  press('Editar Hora del vermú')
}

describe('PriceRulesTab', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: SATURDAY_NOON, toFake: ['Date'] })
    vi.mocked(loadPriceRules).mockReset().mockResolvedValue([RULE])
    vi.mocked(loadMenuSizes).mockReset().mockResolvedValue(SIZES)
    vi.mocked(savePriceRule).mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('lists the rules with the columns of the design', async () => {
    const all: PriceRule['channels'] = ['bar', 'table', 'phone', 'app']
    vi.mocked(loadPriceRules).mockResolvedValue([
      RULE,
      {
        ...RULE,
        id: 'r2',
        name: 'Caña + tapa',
        kind: 'fixed',
        value: 200,
        scope: 'product',
        target_id: 'd1',
        days: [1, 2, 3, 4],
        channels: ['app'],
      },
      {
        ...RULE,
        id: 'r3',
        name: 'Martes de pulpo',
        kind: 'amount',
        value: 300,
        scope: 'variant',
        target_id: 'v3',
        days: [2],
        starts_at: '00:00',
        ends_at: '24:00',
        channels: all,
        is_active: false,
      },
    ])
    await openTab()
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Regla',
      'Aplica a',
      'Cambio',
      'Cuándo',
      'Canales',
      'Estado',
    ])
    for (const text of [
      'Vermú y cócteles',
      '−20 %',
      'Sáb–Dom · 12:00–14:00',
      'Barra, mesa',
      'Activa ahora',
    ])
      expect(row('Hora del vermú').getByText(text)).toBeTruthy()
    for (const text of [
      'Vermú de grifo',
      '2,00 € fijo',
      'Lun–Jue · 12:00–14:00',
      'Solo app',
      'Fuera de horario',
    ])
      expect(row('Caña + tapa').getByText(text)).toBeTruthy()
    for (const text of ['Pulpo · Ración', '−3,00 €', 'Mar · todo el día', 'Todos', 'Pausada'])
      expect(row('Martes de pulpo').getByText(text)).toBeTruthy()
  })

  it('changes the state when the hours of the rule end', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-19T12:59:00Z') })
    render(<PriceRulesTab categories={CATEGORIES} />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByText('Activa ahora')).toBeTruthy()
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(screen.getByText('Fuera de horario')).toBeTruthy()
  })

  it('says it is loading, and then that there are no rules', async () => {
    vi.mocked(loadPriceRules).mockResolvedValue([])
    render(<PriceRulesTab categories={CATEGORIES} />)
    expect(screen.getByText('Cargando los precios por horario…')).toBeTruthy()
    expect(await screen.findByText('Aún no hay precios por horario.')).toBeTruthy()
    expect(screen.queryByText('Cargando los precios por horario…')).toBeNull()
  })

  it.each<ApiErrorKind>(['unauthorized', 'forbidden', 'server', 'network', 'contract'])(
    'shows an error when the rules cannot be read: %s',
    async (kind) => {
      vi.mocked(loadPriceRules).mockRejectedValue(new ApiError(kind))
      render(<PriceRulesTab categories={CATEGORIES} />)
      expect((await screen.findByRole('alert')).textContent).toBe(
        'No se pudieron cargar los precios por horario.',
      )
      expect(screen.queryByText('Aún no hay precios por horario.')).toBeNull()
      const add = screen.getByRole('button', { name: 'Nueva regla' }) as HTMLButtonElement
      expect(add.disabled).toBe(true)
    },
  )

  it('pauses a rule at once, sending the whole rule', async () => {
    await openTab()
    vi.mocked(loadPriceRules).mockResolvedValue([{ ...RULE, is_active: false }])
    fireEvent.click(activeSwitch())
    await waitFor(() => expect(activeSwitch().getAttribute('aria-checked')).toBe('false'))
    expect(savePriceRule).toHaveBeenCalledWith({ ...INPUT, is_active: false }, 'r1')
    expect(screen.getByText('Pausada')).toBeTruthy()
  })

  it('leaves the switch as it was when that save fails', async () => {
    vi.mocked(savePriceRule).mockRejectedValue(new ApiError('server'))
    await openTab()
    fireEvent.click(activeSwitch())
    expect((await screen.findByRole('alert')).textContent).toBe(FAILED)
    expect(activeSwitch().getAttribute('aria-checked')).toBe('true')
  })

  it('opens a rule with everything it has and its preview', async () => {
    await openRule()
    expect(screen.getByRole('heading', { name: 'Editar · Hora del vermú' })).toBeTruthy()
    expect(valueOf('Nombre')).toBe('Hora del vermú')
    expect(picked('Tipo')).toBe('Porcentaje de descuento')
    expect(valueOf('Valor')).toBe('20 %')
    expect(picked('Aplica a')).toBe('Vermú y cócteles')
    expect(picked('Días')).toBe('Sábado y domingo')
    expect(picked('Canales')).toBe('Barra y mesa')
    expect(valueOf('Desde')).toBe('12:00')
    expect(valueOf('Hasta')).toBe('14:00')
    expect(wholeDay().checked).toBe(false)
    const preview = screen.getByText(/^Vista previa/).textContent?.replaceAll('\u00a0', ' ')
    expect(preview).toBe(
      'Vista previa: Vermú de grifo 3,00 € → 2,40 € los sábados y domingos de 12:00 a 14:00. El cliente ve el precio tachado.',
    )
    expect(screen.getByText('La regla no se aplica dentro de menús y combos.')).toBeTruthy()
  })

  it('creates a rule for one size, all day', async () => {
    await openTab()
    press('Nueva regla')
    expect(screen.queryByText(/^Vista previa/)).toBeNull()
    fill('Nombre', 'Martes de pulpo')
    await pick('Tipo', 'Importe de descuento')
    fill('Valor', '3')
    await pick('Aplica a', 'Pulpo · Ración')
    await pick('Días', 'Solo martes')
    await pick('Canales', 'Solo app')
    fireEvent.click(wholeDay())
    expect(wholeDay().checked).toBe(true)
    press('Crear regla')
    expect(await screen.findByText('Regla guardada.')).toBeTruthy()
    expect(savePriceRule).toHaveBeenCalledWith(
      {
        name: 'Martes de pulpo',
        kind: 'amount',
        value: 300,
        scope: 'variant',
        target_id: 'v3',
        days: [2],
        starts_at: '00:00',
        ends_at: '24:00',
        channels: ['app'],
        is_active: true,
      },
      null,
    )
    expect(screen.queryByLabelText('Nombre')).toBeNull()
    expect(loadPriceRules).toHaveBeenCalledTimes(2)
  })

  it('goes back from the whole day to some hours', async () => {
    vi.mocked(loadPriceRules).mockResolvedValue([{ ...RULE, starts_at: '00:00', ends_at: '24:00' }])
    await openRule()
    expect(wholeDay().checked).toBe(true)
    fireEvent.click(wholeDay())
    expect(valueOf('Desde')).toBe('12:00')
    fill('Desde', '18:00')
    fill('Hasta', '20:00')
    press('Guardar regla')
    await screen.findByText('Regla guardada.')
    expect(savePriceRule).toHaveBeenCalledWith(
      { ...INPUT, starts_at: '18:00', ends_at: '20:00' },
      'r1',
    )
  })

  it('keeps a paused rule paused, and the days, channels and target that are not in the lists', async () => {
    const odd: PriceRule = {
      ...RULE,
      scope: 'product',
      target_id: 'gone',
      target_name: 'Flan',
      days: [1, 3],
      channels: ['bar', 'app'],
      is_active: false,
    }
    vi.mocked(loadPriceRules).mockResolvedValue([odd])
    await openRule()
    expect(picked('Aplica a')).toBe('Flan (fuera de carta)')
    expect(picked('Días')).toBe('Lun, Mié')
    expect(picked('Canales')).toBe('Barra, app')
    expect(screen.getByText('Ningún plato de la carta baja de precio con esta regla.')).toBeTruthy()
    press('Guardar regla')
    await screen.findByText('Regla guardada.')
    expect(savePriceRule).toHaveBeenCalledWith(
      {
        ...INPUT,
        scope: 'product',
        target_id: 'gone',
        days: [1, 3],
        channels: ['bar', 'app'],
        is_active: false,
      },
      'r1',
    )
  })

  it('opens a rule for the whole carta', async () => {
    vi.mocked(loadPriceRules).mockResolvedValue([
      { ...RULE, scope: 'all', target_id: null, target_name: null },
    ])
    await openRule()
    expect(row('Hora del vermú').getByText('Toda la carta')).toBeTruthy()
    expect(picked('Aplica a')).toBe('Toda la carta')
  })

  it('does not send a rule with a problem', async () => {
    await openRule()
    fill('Valor', '120')
    press('Guardar regla')
    expect((await screen.findByRole('alert')).textContent).toBe(
      'El porcentaje es un número entero de 1 a 100, como 20.',
    )
    expect(savePriceRule).not.toHaveBeenCalled()
  })

  it.each<ApiErrorKind>(['forbidden', 'invalid', 'server', 'network'])(
    'keeps what was typed when the save fails: %s',
    async (kind) => {
      vi.mocked(savePriceRule).mockRejectedValue(new ApiError(kind))
      await openRule()
      fill('Nombre', 'Vermú de tarde')
      press('Guardar regla')
      expect((await screen.findByRole('alert')).textContent).toBe(FAILED)
      expect(valueOf('Nombre')).toBe('Vermú de tarde')
      expect(screen.queryByText('Regla guardada.')).toBeNull()
    },
  )

  it('says when the list cannot be read again after a save', async () => {
    await openRule()
    vi.mocked(loadPriceRules).mockRejectedValue(new ApiError('network'))
    press('Guardar regla')
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudieron cargar los precios por horario.',
    )
    expect(await screen.findByText('Regla guardada.')).toBeTruthy()
  })

  it('saves once when the button is pressed twice', async () => {
    vi.mocked(savePriceRule).mockReturnValue(new Promise(() => {}))
    await openRule()
    press('Guardar regla')
    press('Guardar regla')
    expect(savePriceRule).toHaveBeenCalledTimes(1)
  })

  it('closes the form without saving', async () => {
    await openRule()
    press('Cancelar')
    expect(screen.queryByLabelText('Nombre')).toBeNull()
    expect(savePriceRule).not.toHaveBeenCalled()
  })

  it('shows a name with HTML as text', async () => {
    const name = '<img src=x onerror=alert(1)>'
    vi.mocked(loadPriceRules).mockResolvedValue([{ ...RULE, name }])
    const { container } = render(<PriceRulesTab categories={CATEGORIES} />)
    expect(await screen.findByRole('button', { name: `Editar ${name}` })).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })
})
