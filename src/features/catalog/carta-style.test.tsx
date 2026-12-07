// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CatalogPage } from './CatalogPage'
import { ProductForm } from './ProductForm'
import { emptyDish } from './dish-form'
import { loadCarta, loadDishForm, loadTodayPicks, saveDish } from './carta-api'

vi.mock('./carta-api', () => ({
  loadCarta: vi.fn(),
  loadDishForm: vi.fn(),
  loadTodayPicks: vi.fn(),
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
      is_available: true,
      badge: null,
      channel_visibility: ['app'],
    },
  ],
}

const classesOf = (element: HTMLElement) => element.className

describe('carta style guide', () => {
  beforeEach(() => {
    vi.mocked(loadCarta).mockReset().mockResolvedValue(carta)
    vi.mocked(loadTodayPicks).mockReset().mockResolvedValue({ plato_del_dia: null, specials: [] })
    vi.mocked(loadDishForm).mockReset()
    vi.mocked(saveDish).mockReset()
  })

  afterEach(cleanup)

  const renderPage = async () => {
    render(<CatalogPage />)
    return screen.findByRole('heading', { level: 1, name: 'Carta y productos' })
  }

  it('titles the page with the display type, in capitals', async () => {
    const title = await renderPage()
    expect(classesOf(title)).toContain('--text-display-m')
    expect(classesOf(title)).toContain('uppercase')
  })

  it('draws every section as a card: sunken paper, hairline border and block shadow', async () => {
    await renderPage()
    for (const name of ['Orden de las categorías', 'Platos', 'Hoy en la barra']) {
      const card = screen.getByRole('heading', { name }).closest('section') as HTMLElement
      expect(classesOf(card)).toContain('bg-paper-deep')
      expect(classesOf(card)).toContain('shadow-block')
      expect(classesOf(card)).toContain('border-ink')
    }
  })

  it('names each card with the subheading type', async () => {
    await renderPage()
    const heading = screen.getByRole('heading', { name: 'Platos' })
    expect(classesOf(heading)).toContain('--text-subheading')
  })

  it('makes the main action the orange block button', async () => {
    await renderPage()
    const add = screen.getByRole('button', { name: 'Nuevo plato' })
    expect(classesOf(add)).toContain('bg-action')
    expect(classesOf(add)).toContain('shadow-block')
    expect(classesOf(add)).toContain('min-h-[var(--control-min-height)]')
  })

  it('draws the other buttons as outlined controls with no fill', async () => {
    await renderPage()
    const edit = screen.getByRole('button', { name: 'Editar Pulpo á feira' })
    expect(classesOf(edit)).toContain('border-ink')
    expect(classesOf(edit)).not.toContain('bg-action')
    expect(classesOf(edit)).toContain('min-h-[var(--control-min-height)]')
  })

  it('shows the dish availability switch as pressed with the olive fill', async () => {
    await renderPage()
    const box = screen.getByRole('button', { name: 'Disponible' })
    expect(classesOf(box)).toContain('aria-pressed:bg-olive')
  })

  it('draws the select and the checkboxes of Hoy en la barra with the field style', async () => {
    await renderPage()
    const select = screen.getByLabelText('Plato del día')
    expect(classesOf(select)).toContain('border-ink-muted')
    expect(classesOf(select)).toContain('bg-paper')
    expect(classesOf(select)).toContain('min-h-[var(--control-min-height)]')
  })

  it('shows a failure in the error colour', async () => {
    vi.mocked(loadCarta).mockReset().mockResolvedValue({ ...carta, items: [] })
    vi.mocked(saveDish).mockRejectedValue(new Error('boom'))
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo plato' }))
    await screen.findByRole('heading', { name: 'Nuevo plato' })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar plato' }))
    const alert = await screen.findByText(/Escribe el nombre|nombre/i)
    await waitFor(() => expect(classesOf(alert)).toContain('text-vino'))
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

  it('wraps the form in a card with the block shadow', () => {
    renderForm()
    const form = screen.getByRole('heading', { name: 'Nuevo plato' }).closest('form') as HTMLElement
    expect(classesOf(form)).toContain('bg-paper-deep')
    expect(classesOf(form)).toContain('shadow-block')
  })

  it('makes Guardar plato the orange block button and Cancelar an outlined one', () => {
    renderForm()
    expect(classesOf(screen.getByRole('button', { name: 'Guardar plato' }))).toContain('bg-action')
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    expect(classesOf(cancel)).not.toContain('bg-action')
    expect(classesOf(cancel)).toContain('border-ink')
  })

  it('shows field errors in the error colour', () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar plato' }))
    const alerts = screen.getAllByRole('alert')
    expect(alerts.length).toBeGreaterThan(0)
    for (const alert of alerts) expect(classesOf(alert)).toContain('text-vino')
  })
})
