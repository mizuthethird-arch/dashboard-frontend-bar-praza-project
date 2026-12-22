// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CatalogPage } from './CatalogPage'
import { ProductForm } from './ProductForm'
import { emptyDish } from './dish-form'
import { loadCarta, loadDishForm, loadDailyPicks, saveDish, setAvailability } from './carta-api'

vi.mock('./carta-api', () => ({
  loadCarta: vi.fn(),
  loadDishForm: vi.fn(),
  loadDailyPicks: vi.fn(),
  saveCategoryOrder: vi.fn(),
  saveDailyPicks: vi.fn(),
  saveDish: vi.fn(),
  setAvailability: vi.fn(),
}))

const carta = {
  categories: [
    { id: 'c1', slug: 'raciones', name: 'Raciones', sort: 0, count: 1 },
    { id: 'c2', slug: 'postres', name: 'Postres', sort: 1, count: 0 },
  ],
  items: [
    {
      id: 'd1',
      name: 'Pulpo á feira',
      category: 'raciones',
      prices_cents: [1100],
      allergens: ['moluscos'],
      allergens_confirmed: true,
      photo: null,
      is_available: true,
      badge: null,
      channel_visibility: ['app'],
    },
    {
      id: 'd2',
      name: 'Flan',
      category: 'postres',
      prices_cents: [350],
      allergens: [],
      allergens_confirmed: true,
      photo: null,
      is_available: false,
      badge: null,
      channel_visibility: [],
    },
  ],
}

const classesOf = (element: HTMLElement) => element.className

describe('carta style guide', () => {
  beforeEach(() => {
    vi.mocked(loadCarta).mockReset().mockResolvedValue(carta)
    vi.mocked(loadDailyPicks).mockReset().mockResolvedValue([])
    vi.mocked(loadDishForm).mockReset()
    vi.mocked(saveDish).mockReset()
  })

  afterEach(cleanup)

  const renderPage = async () => {
    render(<CatalogPage />)
    return screen.findByRole('heading', { level: 1, name: 'Carta' })
  }

  it('titles the page with the display type, in capitals, above a caption with the counts', async () => {
    const title = await renderPage()
    expect(classesOf(title)).toContain('--text-display-m')
    expect(classesOf(title)).toContain('uppercase')
    const caption = screen.getByText(/Carta y productos · 2 platos en 2 categorías/)
    expect(classesOf(caption)).toContain('uppercase')
  })

  it('draws the categories as a bordered panel with the selected one outlined in orange', async () => {
    await renderPage()
    const panel = screen
      .getByRole('heading', { name: 'Categorías' })
      .closest('section') as HTMLElement
    expect(classesOf(panel)).toContain('bg-paper-deep')
    expect(classesOf(panel)).toContain('border-ink')
    const selected = screen.getByRole('button', { name: 'Raciones' }).closest('li') as HTMLElement
    expect(classesOf(selected)).toContain('outline-naranja')
  })

  it('draws Hoy en la barra as a card with the subheading title', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Hoy en la barra' }))
    const heading = screen.getByRole('heading', { name: 'Hoy en la barra' })
    expect(classesOf(heading)).toContain('--text-subheading')
    const card = heading.closest('section') as HTMLElement
    expect(classesOf(card)).toContain('shadow-block')
    const select = screen.getByLabelText('Plato del día')
    expect(classesOf(select)).toContain('border-ink-muted')
    expect(classesOf(select)).toContain('min-h-[var(--control-min-height)]')
  })

  it('shows the tabs of the design, with the unbuilt ones announced as unavailable', async () => {
    await renderPage()
    expect(screen.getByRole('tab', { name: 'Platos' }).getAttribute('aria-selected')).toBe('true')
    for (const name of ['Modificadores', 'Menús y combos']) {
      expect(screen.getByRole('tab', { name }).getAttribute('aria-selected')).toBe('false')
    }
    for (const name of ['Precios por horario', 'Ver como cliente']) {
      expect(screen.getByRole('button', { name }).getAttribute('aria-disabled')).toBe('true')
    }
  })

  it('makes Añadir plato the one orange block button', async () => {
    await renderPage()
    const add = screen.getByRole('button', { name: 'Añadir plato' })
    expect(classesOf(add)).toContain('bg-action')
    expect(classesOf(add)).toContain('text-action-text')
    expect(classesOf(add).split(' ')).not.toContain('text-ink')
    expect(classesOf(add)).toContain('shadow-block')
    expect(classesOf(add)).toContain('min-h-[var(--control-min-height)]')
    expect(
      screen.getAllByRole('button').filter((b) => classesOf(b).includes('bg-action')),
    ).toHaveLength(1)
  })

  it('draws the table with capital column headings and a highlighted sold-out row', async () => {
    await renderPage()
    const head = screen.getByRole('columnheader', { name: 'Variantes y precios' })
    expect(classesOf(head)).toContain('uppercase')
    expect(classesOf(head)).toContain('bg-paper-deep')
    fireEvent.click(screen.getByRole('button', { name: 'Postres' }))
    const row = screen.getByRole('button', { name: 'Flan' }).closest('tr') as HTMLElement
    expect(classesOf(row)).toContain('bg-naranja/25')
  })

  it('keeps the wide dish table inside its own scroll box so the page never scrolls sideways', async () => {
    await renderPage()
    const scroller = screen.getByRole('table').parentElement as HTMLElement
    expect(classesOf(scroller)).toContain('overflow-x-auto')
    expect(classesOf(scroller)).toContain('relative')
  })

  it('shows the dish name as a link-styled button and the edit button as a small outlined icon', async () => {
    await renderPage()
    expect(classesOf(screen.getByRole('button', { name: 'Pulpo á feira' }))).toContain('underline')
    const edit = screen.getByRole('button', { name: 'Editar Pulpo á feira' })
    expect(classesOf(edit)).toContain('border-ink')
    expect(classesOf(edit)).toContain('min-h-9')
    expect(classesOf(edit)).not.toContain('bg-action')
  })

  it('shows the availability as a switch that is olive when on', async () => {
    await renderPage()
    const box = screen.getByRole('switch', { name: 'Disponible: Pulpo á feira' })
    expect(classesOf(box)).toContain('aria-checked:bg-olive')
    expect(classesOf(box)).toContain('rounded-pill')
  })

  it('draws the filters with the field style', async () => {
    await renderPage()
    for (const label of ['Buscar plato', 'Disponibilidad', 'Visible en', 'Alérgeno']) {
      const field = screen.getByLabelText(label)
      expect(classesOf(field)).toContain('border-ink-muted')
      expect(classesOf(field)).toContain('min-h-[var(--control-min-height)]')
    }
  })

  it('shows a failure in the error colour', async () => {
    vi.mocked(setAvailability).mockReset().mockRejectedValue(new Error('boom'))
    await renderPage()
    fireEvent.click(screen.getByRole('switch', { name: 'Disponible: Pulpo á feira' }))
    const alert = await screen.findByRole('alert')
    expect(classesOf(alert)).toContain('text-vino')
  })
})

describe('dish form style guide', () => {
  afterEach(cleanup)

  const renderForm = () =>
    render(
      <ProductForm
        initial={emptyDish('raciones')}
        dishId={null}
        categories={[{ id: 'c1', slug: 'raciones', name: 'Raciones', sort: 0, count: 0 }]}
        onSaved={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

  it('draws text fields with the muted border, paper fill and 48 px height', () => {
    renderForm()
    const name = screen.getByLabelText('Nombre en español')
    expect(classesOf(name)).toContain('border-ink-muted')
    expect(classesOf(name)).toContain('bg-paper')
    expect(classesOf(name)).toContain('min-h-[var(--control-min-height)]')
  })

  it('labels each field with the small semibold type', () => {
    renderForm()
    const label = screen.getByText('Nombre en español').closest('label') as HTMLElement
    expect(classesOf(label)).toContain('--text-small')
  })

  it('splits the form into cards with the block shadow, and puts the allergens beside them', () => {
    renderForm()
    for (const name of ['Datos del plato', 'Variantes y precios', 'Foto', 'Alérgenos (14 UE)']) {
      const card = screen.getByRole('heading', { name }).closest('section') as HTMLElement
      expect(classesOf(card)).toContain('bg-paper-deep')
      expect(classesOf(card)).toContain('shadow-block')
    }
  })

  it('titles the editor with the display type and a breadcrumb back to the carta', () => {
    renderForm()
    const title = screen.getByRole('heading', { level: 1, name: 'Nuevo plato' })
    expect(classesOf(title)).toContain('--text-display-m')
    expect(screen.getByRole('navigation', { name: 'Ruta' })).toBeTruthy()
  })

  it('makes Guardar cambios the orange block button and Cancelar an outlined one', () => {
    renderForm()
    expect(classesOf(screen.getByRole('button', { name: 'Guardar cambios' }))).toContain(
      'bg-action',
    )
    const cancel = screen.getByRole('button', { name: 'Descartar' })
    expect(classesOf(cancel)).not.toContain('bg-action')
    expect(classesOf(cancel)).toContain('border-ink')
  })

  it('shows field errors in the error colour', () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    const alerts = screen.getAllByRole('alert')
    expect(alerts.length).toBeGreaterThan(0)
    for (const alert of alerts) expect(classesOf(alert)).toContain('text-vino')
  })
})
