// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError, type ApiErrorKind } from '../../shared/api/errors'
import { loadBundles, loadChoices, saveBundle } from './bundles-api'
import { BundlesTab } from './BundlesTab'

vi.mock('./bundles-api', () => ({
  loadBundles: vi.fn(),
  loadChoices: vi.fn(),
  saveBundle: vi.fn(),
}))

const NO_TEXTS = { name: null, description: null, courses: [null] }
const NO_TRANSLATIONS = { gl: NO_TEXTS, en: NO_TEXTS, pt: NO_TEXTS }
const MENU = {
  id: 'b1',
  name: 'Menú del día',
  description: 'Con pan y café',
  price_cents: 1350,
  is_active: true,
  days: [1, 2, 3, 4, 5],
  starts_at: '13:00',
  ends_at: '16:00',
  starts_on: null,
  ends_on: null,
  translations: NO_TRANSLATIONS,
  courses: [
    {
      name: 'Primero',
      options: [
        { id: 'o1', variant_id: 'v1', name: 'Caldo', price_delta_cents: 0 },
        { id: 'o2', variant_id: 'v2', name: 'Pulpo · Media', price_delta_cents: 150 },
      ],
    },
  ],
}
const INPUT = {
  name: 'Menú del día',
  description: 'Con pan y café',
  price_cents: 1350,
  is_active: true,
  days: [1, 2, 3, 4, 5],
  starts_at: '13:00',
  ends_at: '16:00',
  starts_on: null,
  ends_on: null,
  translations: NO_TRANSLATIONS,
  courses: [
    {
      name: 'Primero',
      options: [
        { variant_id: 'v1', price_delta_cents: 0 },
        { variant_id: 'v2', price_delta_cents: 150 },
      ],
    },
  ],
}

const translationsOf = (courses: (string | null)[]) => {
  const texts = { name: null, description: null, courses }
  return { gl: texts, en: texts, pt: texts }
}
const DATED = {
  starts_on: '2026-12-24',
  ends_on: '2026-12-31',
  translations: {
    gl: { name: 'Menú do día', description: 'Con pan e café', courses: ['Primeiro'] },
    en: { name: 'Set menu', description: null, courses: ['Starter'] },
    pt: { name: null, description: null, courses: [null] },
  },
}

const FAILED = 'No se pudo guardar el menú. Inténtalo de nuevo.'

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const pick = (label: string, option: string) =>
  userEvent.selectOptions(screen.getByLabelText(label), option)
const picked = (label: string) =>
  (screen.getByLabelText(label) as HTMLSelectElement).selectedOptions[0]?.textContent
const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
const activeSwitch = () => screen.getByRole('switch', { name: 'Activar Menú del día' })

async function openMenu() {
  render(<BundlesTab />)
  fireEvent.click(await screen.findByRole('button', { name: 'Editar Menú del día' }))
}

describe('BundlesTab', () => {
  beforeEach(() => {
    vi.mocked(loadBundles).mockReset().mockResolvedValue([MENU])
    vi.mocked(loadChoices)
      .mockReset()
      .mockResolvedValue([
        { variantId: 'v1', label: 'Caldo' },
        { variantId: 'v2', label: 'Pulpo · Media' },
        { variantId: 'v3', label: 'Raxo' },
      ])
    vi.mocked(saveBundle).mockReset()
  })

  afterEach(cleanup)

  it('lists the menus with price, days and hours', async () => {
    render(<BundlesTab />)
    const row = within(
      (await screen.findByText('Lun–Vie · 13:00–16:00')).closest('tr') as HTMLElement,
    )
    expect(row.getByText('13,50 €')).toBeTruthy()
    expect(activeSwitch().getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('heading', { level: 2, name: 'Menús y combos' })).toBeTruthy()
  })

  it('changes the days, the hours and one course, and leaves the other course as it was', async () => {
    const second = {
      name: 'Segundo',
      options: [{ id: 'o3', variant_id: 'v3', name: 'Raxo', price_delta_cents: 0 }],
    }
    vi.mocked(loadBundles).mockResolvedValue([{ ...MENU, courses: [...MENU.courses, second] }])
    await openMenu()
    await pick('Días', 'Sábado y domingo')
    fill('Desde', '12:30')
    fill('Hasta', '15:30')
    fill('Nombre del plato 2', 'Principal')
    press('Guardar menú')
    expect(await screen.findByText('Menú guardado.')).toBeTruthy()
    expect(saveBundle).toHaveBeenCalledWith(
      {
        ...INPUT,
        days: [6, 7],
        starts_at: '12:30',
        ends_at: '15:30',
        translations: translationsOf([null, null]),
        courses: [
          ...INPUT.courses,
          { name: 'Principal', options: [{ variant_id: 'v3', price_delta_cents: 0 }] },
        ],
      },
      'b1',
    )
  })

  it('says when there are no menus yet', async () => {
    vi.mocked(loadBundles).mockResolvedValue([])
    render(<BundlesTab />)
    expect(await screen.findByText('Aún no hay menús.')).toBeTruthy()
  })

  it.each<ApiErrorKind>(['unauthorized', 'forbidden', 'server', 'network', 'contract'])(
    'shows an error when the menus cannot be read: %s',
    async (kind) => {
      vi.mocked(loadBundles).mockRejectedValue(new ApiError(kind))
      render(<BundlesTab />)
      expect(await screen.findByRole('alert')).toBeTruthy()
      expect(screen.queryByText('Aún no hay menús.')).toBeNull()
    },
  )

  it('turns a menu off at once, sending the whole menu', async () => {
    render(<BundlesTab />)
    await screen.findByText('Lun–Vie · 13:00–16:00')
    vi.mocked(loadBundles).mockResolvedValue([{ ...MENU, is_active: false }])
    fireEvent.click(activeSwitch())
    await waitFor(() => expect(activeSwitch().getAttribute('aria-checked')).toBe('false'))
    expect(saveBundle).toHaveBeenCalledWith({ ...INPUT, is_active: false }, 'b1')
  })

  it('leaves the switch as it was when that save fails', async () => {
    vi.mocked(saveBundle).mockRejectedValue(new ApiError('server'))
    render(<BundlesTab />)
    await screen.findByText('Lun–Vie · 13:00–16:00')
    fireEvent.click(activeSwitch())
    expect((await screen.findByRole('alert')).textContent).toBe(FAILED)
    expect(activeSwitch().getAttribute('aria-checked')).toBe('true')
  })

  it('opens a menu with everything it has', async () => {
    await openMenu()
    expect(screen.getByRole('heading', { name: 'Editar · Menú del día' })).toBeTruthy()
    expect(valueOf('Nombre')).toBe('Menú del día')
    expect(valueOf('Precio (IVA incl.)')).toBe('13,50')
    expect(picked('Días')).toBe('Lunes a viernes')
    expect(valueOf('Desde')).toBe('13:00')
    expect(valueOf('Hasta')).toBe('16:00')
    expect(valueOf('Nombre del plato 1')).toBe('Primero')
    expect(picked('Opción 2 del plato 1')).toBe('Pulpo · Media')
    expect(valueOf('Suplemento 2 del plato 1')).toBe('1,50')
    expect(
      screen.getByText('Se cobra el precio del menú más los suplementos elegidos.'),
    ).toBeTruthy()
  })

  it('saves the changes and keeps the description, which the form does not show', async () => {
    await openMenu()
    fill('Precio (IVA incl.)', '14')
    await pick('Días', 'Sábado y domingo')
    press('Quitar la opción 1 del plato 1')
    press('Añadir opción al plato 1')
    await pick('Opción 2 del plato 1', 'Raxo')
    press('Guardar menú')
    expect(await screen.findByText('Menú guardado.')).toBeTruthy()
    expect(saveBundle).toHaveBeenCalledWith(
      {
        ...INPUT,
        price_cents: 1400,
        days: [6, 7],
        courses: [
          {
            name: 'Primero',
            options: [
              { variant_id: 'v2', price_delta_cents: 150 },
              { variant_id: 'v3', price_delta_cents: 0 },
            ],
          },
        ],
      },
      'b1',
    )
    await waitFor(() => expect(loadBundles).toHaveBeenCalledTimes(2))
  })

  it('creates a menu', async () => {
    render(<BundlesTab />)
    await screen.findByText('Lun–Vie · 13:00–16:00')
    press('Nuevo menú')
    expect(screen.getByRole('heading', { name: 'Nuevo menú' })).toBeTruthy()
    fill('Nombre', 'Combo caña')
    fill('Precio (IVA incl.)', '5')
    await pick('Días', 'Solo lunes')
    fill('Desde', '20:00')
    fill('Hasta', '22:00')
    press('Añadir plato')
    fill('Nombre del plato 1', 'Tapa')
    await pick('Opción 1 del plato 1', 'Caldo')
    press('Guardar menú')
    await waitFor(() =>
      expect(saveBundle).toHaveBeenCalledWith(
        {
          name: 'Combo caña',
          description: null,
          price_cents: 500,
          is_active: true,
          days: [1],
          starts_at: '20:00',
          ends_at: '22:00',
          starts_on: null,
          ends_on: null,
          translations: NO_TRANSLATIONS,
          courses: [{ name: 'Tapa', options: [{ variant_id: 'v1', price_delta_cents: 0 }] }],
        },
        null,
      ),
    )
  })

  it('does not send a menu with a problem', async () => {
    await openMenu()
    press('Quitar el plato 1')
    press('Guardar menú')
    expect((await screen.findByRole('alert')).textContent).toBe('Añade al menos un plato al menú.')
    expect(saveBundle).not.toHaveBeenCalled()
  })

  it.each<ApiErrorKind>(['forbidden', 'invalid', 'server', 'network'])(
    'keeps what was typed when the save fails: %s',
    async (kind) => {
      vi.mocked(saveBundle).mockRejectedValue(new ApiError(kind))
      await openMenu()
      fill('Nombre', 'Menú de noche')
      press('Guardar menú')
      expect((await screen.findByRole('alert')).textContent).toBe(FAILED)
      expect(valueOf('Nombre')).toBe('Menú de noche')
      expect(screen.queryByText('Menú guardado.')).toBeNull()
    },
  )

  it('saves once when the button is pressed twice', async () => {
    vi.mocked(saveBundle).mockReturnValue(new Promise(() => {}))
    await openMenu()
    press('Guardar menú')
    press('Guardar menú')
    expect(saveBundle).toHaveBeenCalledTimes(1)
  })

  it('keeps days that are not in the list and a dish that left the carta', async () => {
    const option = { id: 'o9', variant_id: 'gone', name: 'Flan', price_delta_cents: 0 }
    vi.mocked(loadBundles).mockResolvedValue([
      { ...MENU, days: [1, 3], courses: [{ name: 'Postre', options: [option] }] },
    ])
    await openMenu()
    expect(picked('Días')).toBe('Lun, Mié')
    expect(picked('Opción 1 del plato 1')).toBe('Flan (fuera de carta)')
    press('Guardar menú')
    await waitFor(() =>
      expect(saveBundle).toHaveBeenCalledWith(
        {
          ...INPUT,
          days: [1, 3],
          courses: [{ name: 'Postre', options: [{ variant_id: 'gone', price_delta_cents: 0 }] }],
        },
        'b1',
      ),
    )
  })

  it.each([
    ['2026-12-24', '2026-12-31', ' · 24/12/2026 – 31/12/2026'],
    ['2026-12-24', null, ' · desde 24/12/2026'],
    [null, '2026-12-31', ' · hasta 31/12/2026'],
    [null, null, ''],
  ])('lists a menu from %s to %s', async (starts_on, ends_on, dates) => {
    vi.mocked(loadBundles).mockResolvedValue([{ ...MENU, starts_on, ends_on }])
    render(<BundlesTab />)
    expect(await screen.findByText(`Lun–Vie · 13:00–16:00${dates}`)).toBeTruthy()
  })

  it('opens and saves the dates, and an empty one is no limit', async () => {
    vi.mocked(loadBundles).mockResolvedValue([{ ...MENU, ...DATED }])
    await openMenu()
    expect((screen.getByLabelText('Primer día') as HTMLInputElement).type).toBe('date')
    expect((screen.getByLabelText('Último día') as HTMLInputElement).type).toBe('date')
    expect(valueOf('Primer día')).toBe('2026-12-24')
    expect(valueOf('Último día')).toBe('2026-12-31')
    fill('Primer día', '2026-12-26')
    fill('Último día', '')
    press('Guardar menú')
    await waitFor(() =>
      expect(saveBundle).toHaveBeenCalledWith(
        { ...INPUT, ...DATED, starts_on: '2026-12-26', ends_on: null },
        'b1',
      ),
    )
  })

  it('does not send a last day before the first', async () => {
    await openMenu()
    fill('Primer día', '2026-12-24')
    fill('Último día', '2026-12-23')
    press('Guardar menú')
    expect((await screen.findByRole('alert')).textContent).toBe(
      'El último día no puede ser anterior al primero.',
    )
    expect(saveBundle).not.toHaveBeenCalled()
  })

  it('has the translations in a closed disclosure', async () => {
    await openMenu()
    const details = screen.getByText('Traducciones').closest('details') as HTMLDetailsElement
    expect(details.open).toBe(false)
    expect(within(details).getByLabelText('Nombre en galego')).toBeTruthy()
  })

  it.each([
    ['galego', 'gl'],
    ['inglés', 'en'],
    ['portugués', 'pt'],
  ] as const)('saves the texts in %s and leaves the other languages empty', async (name, code) => {
    await openMenu()
    fill(`Nombre en ${name}`, ' Nome ')
    fill(`Descripción en ${name}`, 'Texto')
    fill(`Plato 1 en ${name}`, 'Prato')
    press('Guardar menú')
    const texts = { name: 'Nome', description: 'Texto', courses: ['Prato'] }
    await waitFor(() =>
      expect(saveBundle).toHaveBeenCalledWith(
        { ...INPUT, translations: { ...NO_TRANSLATIONS, [code]: texts } },
        'b1',
      ),
    )
  })

  it('opens the saved translations, and an emptied one is sent as null', async () => {
    vi.mocked(loadBundles).mockResolvedValue([{ ...MENU, ...DATED }])
    await openMenu()
    expect(valueOf('Nombre en galego')).toBe('Menú do día')
    expect(valueOf('Descripción en galego')).toBe('Con pan e café')
    expect(valueOf('Plato 1 en inglés')).toBe('Starter')
    expect(valueOf('Nombre en portugués')).toBe('')
    fill('Nombre en galego', ' ')
    press('Guardar menú')
    const { gl, en, pt } = DATED.translations
    await waitFor(() =>
      expect(saveBundle).toHaveBeenCalledWith(
        { ...INPUT, ...DATED, translations: { gl: { ...gl, name: null }, en, pt } },
        'b1',
      ),
    )
  })

  it('keeps the dates and the translations when a menu is turned off', async () => {
    vi.mocked(loadBundles).mockResolvedValue([{ ...MENU, ...DATED }])
    render(<BundlesTab />)
    await screen.findByRole('button', { name: 'Editar Menú del día' })
    fireEvent.click(activeSwitch())
    await waitFor(() =>
      expect(saveBundle).toHaveBeenCalledWith({ ...INPUT, ...DATED, is_active: false }, 'b1'),
    )
  })

  it('removes the translated names of a removed course, and the others keep theirs', async () => {
    const second = {
      name: 'Segundo',
      options: [{ id: 'o3', variant_id: 'v3', name: 'Raxo', price_delta_cents: 0 }],
    }
    vi.mocked(loadBundles).mockResolvedValue([
      {
        ...MENU,
        courses: [...MENU.courses, second],
        translations: {
          ...translationsOf([null, null]),
          gl: { name: null, description: null, courses: ['Primeiro', 'Principal'] },
        },
      },
    ])
    await openMenu()
    press('Quitar el plato 1')
    expect(valueOf('Plato 1 en galego')).toBe('Principal')
    expect(screen.queryByLabelText('Plato 2 en galego')).toBeNull()
    press('Guardar menú')
    await waitFor(() =>
      expect(saveBundle).toHaveBeenCalledWith(
        {
          ...INPUT,
          courses: [{ name: 'Segundo', options: [{ variant_id: 'v3', price_delta_cents: 0 }] }],
          translations: {
            ...NO_TRANSLATIONS,
            gl: { name: null, description: null, courses: ['Principal'] },
          },
        },
        'b1',
      ),
    )
  })

  it('has an empty translated name for a new course', async () => {
    vi.mocked(loadBundles).mockResolvedValue([{ ...MENU, ...DATED }])
    await openMenu()
    press('Añadir plato')
    expect(valueOf('Plato 1 en galego')).toBe('Primeiro')
    expect(valueOf('Plato 2 en galego')).toBe('')
  })

  it('limits the translated texts like the Spanish ones', async () => {
    await openMenu()
    const limitOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).maxLength
    expect(limitOf('Nombre en galego')).toBe(80)
    expect(limitOf('Descripción en galego')).toBe(500)
    expect(limitOf('Plato 1 en galego')).toBe(40)
  })

  it('stops at 8 courses', async () => {
    await openMenu()
    for (let count = 1; count < 8; count += 1) press('Añadir plato')
    expect(screen.getByLabelText('Nombre del plato 8')).toBeTruthy()
    const add = screen.getByRole('button', { name: 'Añadir plato' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
  })

  it('shows a name with HTML as text', async () => {
    const name = '<img src=x onerror=alert(1)>'
    vi.mocked(loadBundles).mockResolvedValue([{ ...MENU, name }])
    const { container } = render(<BundlesTab />)
    expect(await screen.findByRole('button', { name: `Editar ${name}` })).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })
})
