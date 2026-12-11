// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { json, NOTICE, QUIET, stubContentApi } from '../../../test/content-api'
import { openPage } from '../../../test/content-page-harness'
import { AnnouncementsPage } from './AnnouncementsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

type Fetcher = ReturnType<typeof stubContentApi>
const sent = (fetcher: Fetcher, method: string) =>
  fetcher.mock.calls
    .filter(([, init]) => init?.method === method)
    .map(([url, init]) => ({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined }))
const set = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('AnnouncementsPage', () => {
  it('lists every announcement with both texts, its end and whether it shows on the web', async () => {
    stubContentApi()
    openPage(<AnnouncementsPage />)
    expect(await screen.findByRole('heading', { name: 'Anuncios' })).toBeTruthy()
    const on = await screen.findByRole('switch', { name: `Visible en la web: ${NOTICE.text_es}` })
    expect(on.getAttribute('aria-checked')).toBe('true')
    const off = screen.getByRole('switch', { name: `Visible en la web: ${QUIET.text_es}` })
    expect(off.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(NOTICE.text_gl)).toBeTruthy()
    expect(screen.getByText('Hasta sáb 12 dic · 11:00')).toBeTruthy()
    expect(screen.getByText('Sin fecha de fin')).toBeTruthy()
  })

  it('switches an announcement on', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AnnouncementsPage />)
    const off = await screen.findByRole('switch', { name: `Visible en la web: ${QUIET.text_es}` })
    await user.click(off)
    expect(await screen.findByText('Anuncio visible en la web.')).toBeTruthy()
    expect(sent(fetcher, 'PATCH')).toEqual([
      { url: `/api/v1/announcements/${QUIET.id}`, body: { active: true } },
    ])
    expect(off.getAttribute('aria-checked')).toBe('true')
  })

  it('switches an announcement off', async () => {
    const fetcher = stubContentApi({
      [`PATCH /api/v1/announcements/${NOTICE.id}`]: json({ ...NOTICE, active: false }),
    })
    const user = openPage(<AnnouncementsPage />)
    await user.click(
      await screen.findByRole('switch', { name: `Visible en la web: ${NOTICE.text_es}` }),
    )
    expect(await screen.findByText('Anuncio oculto.')).toBeTruthy()
    expect(sent(fetcher, 'PATCH')[0]?.body).toEqual({ active: false })
  })

  it('creates an announcement with both texts and an optional end, and lists it first', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AnnouncementsPage />)
    const create = await screen.findByRole('button', { name: 'Crear anuncio' })
    expect((create as HTMLButtonElement).disabled).toBe(true)
    set('Texto en español', '  Nuevo aviso ')
    set('Texto en galego', 'Novo aviso')
    set('Termina (opcional)', '2026-12-20T23:00')
    await user.click(screen.getByLabelText('Mostrar ya en la web'))
    await user.click(create)
    expect(await screen.findByText('Anuncio creado.')).toBeTruthy()
    expect(sent(fetcher, 'POST')).toEqual([
      {
        url: '/api/v1/announcements',
        body: {
          text_es: 'Nuevo aviso',
          text_gl: 'Novo aviso',
          active: true,
          ends_at: new Date('2026-12-20T23:00').toISOString(),
        },
      },
    ])
    const items = screen.getAllByRole('listitem')
    expect(within(items[0] as HTMLElement).getByText('Nuevo aviso')).toBeTruthy()
    expect((screen.getByLabelText('Texto en español') as HTMLInputElement).value).toBe('')
  })

  it('creates without an end and switched off by default', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AnnouncementsPage />)
    await screen.findByRole('button', { name: 'Crear anuncio' })
    set('Texto en español', 'Aviso')
    set('Texto en galego', 'Aviso')
    await user.click(screen.getByRole('button', { name: 'Crear anuncio' }))
    await screen.findByText('Anuncio creado.')
    expect(sent(fetcher, 'POST')[0]?.body).toMatchObject({ active: false, ends_at: null })
  })

  it('asks before deleting, and deletes', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AnnouncementsPage />)
    await user.click(await screen.findByRole('button', { name: `Eliminar: ${NOTICE.text_es}` }))
    const dialog = screen.getByRole('alertdialog', { name: `¿Eliminar «${NOTICE.text_es}»?` })
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: `Eliminar: ${NOTICE.text_es}` }))
    await user.click(screen.getByRole('button', { name: 'Eliminar anuncio' }))
    expect(await screen.findByText('Anuncio eliminado.')).toBeTruthy()
    expect(sent(fetcher, 'DELETE')[0]?.url).toBe(`/api/v1/announcements/${NOTICE.id}`)
    expect(screen.queryByText(NOTICE.text_es)).toBeNull()
  })

  it('shows an empty state when there are none', async () => {
    stubContentApi({ 'GET /api/v1/content/announcements': json({ items: [] }) })
    openPage(<AnnouncementsPage />)
    expect(
      await screen.findByText('Aún no hay anuncios. Crea uno para avisar en la web.'),
    ).toBeTruthy()
  })

  it('refuses an answer that does not follow the contract', async () => {
    stubContentApi({ 'GET /api/v1/content/announcements': json({ items: [{ id: 1 }] }) })
    openPage(<AnnouncementsPage />)
    expect(await screen.findByRole('button', { name: /reintentar/i })).toBeTruthy()
  })

  it('refuses a changed announcement that does not follow the contract', async () => {
    stubContentApi({ [`PATCH /api/v1/announcements/${QUIET.id}`]: json({ nope: true }) })
    const user = openPage(<AnnouncementsPage />)
    await user.click(
      await screen.findByRole('switch', { name: `Visible en la web: ${QUIET.text_es}` }),
    )
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('says when saving fails and keeps the form', async () => {
    stubContentApi({ 'POST /api/v1/announcements': json({}, 422) })
    const user = openPage(<AnnouncementsPage />)
    await screen.findByRole('button', { name: 'Crear anuncio' })
    set('Texto en español', 'Aviso')
    set('Texto en galego', 'Aviso')
    await user.click(screen.getByRole('button', { name: 'Crear anuncio' }))
    expect(await screen.findByText('Revisa los datos y vuelve a intentarlo.')).toBeTruthy()
    expect((screen.getByLabelText('Texto en español') as HTMLInputElement).value).toBe('Aviso')
  })

  it('tells a person without content.manage they cannot edit announcements', async () => {
    stubContentApi({ 'GET /api/v1/content/announcements': json({}, 403) })
    openPage(<AnnouncementsPage />)
    expect(await screen.findByText('No tienes permiso para editar los anuncios.')).toBeTruthy()
  })
})
