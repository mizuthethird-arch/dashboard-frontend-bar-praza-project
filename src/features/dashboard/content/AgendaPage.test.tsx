// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { DRAFT, EVENT, json, stubContentApi } from '../../../test/content-api'
import { openPage } from '../../../test/content-page-harness'
import { AgendaPage } from './AgendaPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const sent = (fetcher: ReturnType<typeof stubContentApi>, method: string) =>
  fetcher.mock.calls
    .filter(([, init]) => init?.method === method)
    .map(([url, init]) => ({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined }))

const set = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('AgendaPage', () => {
  it('lists every event with its date, cover flag and status', async () => {
    stubContentApi()
    openPage(<AgendaPage />)
    expect(await screen.findByRole('heading', { name: 'Agenda' })).toBeTruthy()
    const rows = await screen.findAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[1]).getByText('Magosto na praza')).toBeTruthy()
    expect(within(rows[1]).getByText(/Programado/)).toBeTruthy()
    expect(within(rows[1]).getByText(/Se publica mar 24 nov · 10:00/)).toBeTruthy()
    expect(within(rows[2]).getByText('sáb 28 nov · 21:00')).toBeTruthy()
    expect(within(rows[2]).getByText('Destacado')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver en la web' }).getAttribute('href')).toBe(
      'https://public.bp.localhost/agenda',
    )
  })

  it('labels the cells of its table for the phone cards', async () => {
    stubContentApi()
    openPage(<AgendaPage />)
    await screen.findByText('Magosto na praza')
    const table = screen.getByRole('table')
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Evento"')
  })

  it('filters by category and status', async () => {
    stubContentApi()
    const user = openPage(<AgendaPage />)
    await screen.findByText('Magosto na praza')
    await user.click(within(screen.getByRole('group', { name: 'Categoría' })).getByText('Fútbol'))
    expect(screen.queryByText('Magosto na praza')).toBeNull()
    expect(screen.getByText('Celta – Deportivo')).toBeTruthy()
    await user.click(within(screen.getByRole('group', { name: 'Estado' })).getByText('Borrador'))
    expect(screen.getByText('No hay eventos con estos filtros.')).toBeTruthy()
    await user.click(within(screen.getByRole('group', { name: 'Categoría' })).getByText('Todas'))
    await user.click(within(screen.getByRole('group', { name: 'Estado' })).getByText('Todos'))
    expect(screen.getByText('Magosto na praza')).toBeTruthy()
  })

  it('shows the empty agenda', async () => {
    stubContentApi({ 'GET /api/v1/content/events': json({ items: [] }) })
    openPage(<AgendaPage />)
    expect(await screen.findByText('La agenda está vacía')).toBeTruthy()
  })

  it('creates and publishes an event', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Crear evento' }))
    set('Título', '  Nuevo  ')
    await user.click(screen.getByLabelText('Música'))
    set('Empieza', '2026-12-05T21:00')
    set('Termina (opcional)', '2026-12-05T23:30')
    set('Lugar (opcional)', 'Terraza')
    set('Aforo (opcional)', '60')
    set('Descripción', 'Folk en directo')
    await user.click(screen.getByLabelText('Destacado en la portada'))
    await user.click(screen.getByLabelText('Aceptar asistencia (RSVP)'))
    await user.click(screen.getByRole('button', { name: 'Publicar' }))
    expect(
      await screen.findByText('Evento publicado. Ya aparece en la agenda de la web.'),
    ).toBeTruthy()
    const [post] = sent(fetcher, 'POST')
    expect(post.url).toBe('/api/v1/events')
    expect(post.body).toMatchObject({
      title: 'Nuevo',
      category: 'music',
      description: 'Folk en directo',
      location: 'Terraza',
      capacity: 60,
      image_url: null,
      featured: true,
      rsvp_enabled: true,
      status: 'published',
      publish_at: null,
    })
    expect(post.body.starts_at).toBe(new Date('2026-12-05T21:00').toISOString())
    expect(screen.getByText('Nuevo')).toBeTruthy()
  })

  it.each([
    ['no title', {}, 'Pon un título.'],
    ['no start', { Título: 'X' }, 'Elige cuándo empieza.'],
    [
      'an end before the start',
      { Título: 'X', Empieza: '2026-12-05T21:00', 'Termina (opcional)': '2026-12-05T20:00' },
      'El final tiene que ser después del inicio.',
    ],
    [
      'a broken capacity',
      { Título: 'X', Empieza: '2026-12-05T21:00', 'Aforo (opcional)': '2.5' },
      'El aforo es un número entero mayor que cero.',
    ],
  ])('refuses %s before sending', async (_name, fields, words) => {
    const fetcher = stubContentApi()
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Crear evento' }))
    for (const [label, value] of Object.entries(fields)) set(label, value)
    await user.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect(screen.getByRole('alert').textContent).toContain(words)
    expect(sent(fetcher, 'POST')).toHaveLength(0)
  })

  it('schedules an event when a publish time is set', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Crear evento' }))
    set('Título', 'Magosto')
    set('Empieza', '2026-12-05T21:00')
    expect(screen.queryByRole('button', { name: 'Programar' })).toBeNull()
    set('Programar publicación (opcional)', '2026-12-01T10:00')
    await user.click(screen.getByRole('button', { name: 'Programar' }))
    expect(await screen.findByText('Evento programado.')).toBeTruthy()
    expect(sent(fetcher, 'POST')[0].body).toMatchObject({
      status: 'scheduled',
      publish_at: new Date('2026-12-01T10:00').toISOString(),
    })
  })

  it('edits an event with its saved values and shows its calendar file', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Editar Celta – Deportivo' }))
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Celta – Deportivo')
    expect((screen.getByLabelText('Fútbol') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('Destacado en la portada') as HTMLInputElement).checked).toBe(
      true,
    )
    expect(screen.getByText(`/api/v1/events/${EVENT.id}.ics`)).toBeTruthy()
    set('Título', 'Celta – Depor')
    await user.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect(await screen.findByText('Borrador guardado.')).toBeTruthy()
    const [patch] = sent(fetcher, 'PATCH')
    expect(patch.url).toBe(`/api/v1/events/${EVENT.id}`)
    expect(patch.body).toMatchObject({ title: 'Celta – Depor', status: 'draft' })
  })

  it('keeps the form open when the server refuses', async () => {
    stubContentApi({ 'POST /api/v1/events': json({ error: { code: 'validation_error' } }, 422) })
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Crear evento' }))
    set('Título', 'X')
    set('Empieza', '2026-12-05T21:00')
    await user.click(screen.getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByText('Revisa los datos y vuelve a intentarlo.')).toBeTruthy()
    expect(screen.getByRole('form', { name: 'Crear evento' })).toBeTruthy()
  })

  it('asks before deleting, and deletes', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Editar Celta – Deportivo' }))
    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Eliminar «Celta – Deportivo»?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    await user.click(screen.getByRole('button', { name: 'Eliminar evento' }))
    expect(await screen.findByText('Evento eliminado.')).toBeTruthy()
    expect(sent(fetcher, 'DELETE')[0].url).toBe(`/api/v1/events/${EVENT.id}`)
    expect(screen.queryByText('Celta – Deportivo')).toBeNull()
  })

  it('goes back to the list on Cancelar', async () => {
    stubContentApi()
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Editar Magosto na praza' }))
    expect(
      (screen.getByLabelText('Programar publicación (opcional)') as HTMLInputElement).value,
    ).not.toBe('')
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('button', { name: 'Crear evento' })).toBeTruthy()
    expect(DRAFT.status).toBe('scheduled')
  })

  it('says when the saved event does not follow the contract or the network fails', async () => {
    stubContentApi({ 'POST /api/v1/events': json({ id: 1 }, 201) })
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Crear evento' }))
    set('Título', 'X')
    set('Empieza', '2026-12-05T21:00')
    fireEvent.submit(screen.getByRole('form', { name: 'Crear evento' }))
    await user.click(screen.getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    )
    await user.click(screen.getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('refuses a list that does not follow the contract', async () => {
    stubContentApi({ 'GET /api/v1/content/events': json({ items: [{ id: 1 }] }) })
    openPage(<AgendaPage />)
    expect(await screen.findByRole('button', { name: /reintentar/i })).toBeTruthy()
  })

  it('refuses an answer without a list', async () => {
    stubContentApi({ 'GET /api/v1/content/events': json({ items: 'x' }) })
    openPage(<AgendaPage />)
    expect(await screen.findByRole('button', { name: /reintentar/i })).toBeTruthy()
  })

  it('sends a signed-out visitor to sign-in', async () => {
    stubContentApi({ 'GET /api/v1/content/events': json({}, 401) })
    openPage(<AgendaPage />)
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('shows Sin acceso without content.manage', async () => {
    stubContentApi()
    openPage(<AgendaPage />, ['orders.view'])
    expect(await screen.findByText(/sin acceso/i)).toBeTruthy()
  })
})
