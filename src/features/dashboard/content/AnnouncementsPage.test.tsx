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

const ARCHIVED = '/api/v1/content/announcements?archived=true'
const OLD = {
  ...QUIET,
  id: '9b3d0000-0000-4000-8000-000000000004',
  text_es: 'Aviso antiguo',
  text_gl: 'Aviso vello',
  archived_at: '2026-12-12T10:00:00.000Z',
}
const card = () => within(screen.getByRole('region', { name: 'Anuncios de la web' }))
const asked = (fetcher: Fetcher) => fetcher.mock.calls.filter(([url]) => url === ARCHIVED).length
const archive = async (user: ReturnType<typeof openPage>) => {
  await user.click(screen.getByRole('button', { name: `Archivar: ${NOTICE.text_es}` }))
  await user.click(screen.getByRole('button', { name: 'Archivar anuncio' }))
}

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

  it('asks before archiving, and archives', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<AnnouncementsPage />)
    await user.click(await screen.findByRole('button', { name: `Archivar: ${NOTICE.text_es}` }))
    const dialog = screen.getByRole('alertdialog', { name: `¿Archivar «${NOTICE.text_es}»?` })
    expect(
      within(dialog).getByText('Deja de verse en la web. El anuncio se guarda en archivados.'),
    ).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(sent(fetcher, 'DELETE')).toEqual([])
    await archive(user)
    expect(await screen.findByText('Anuncio archivado.')).toBeTruthy()
    expect(sent(fetcher, 'DELETE')).toEqual([
      { url: `/api/v1/announcements/${NOTICE.id}`, body: undefined },
    ])
    expect(screen.queryByText(NOTICE.text_es)).toBeNull()
    expect(screen.getByText(QUIET.text_es)).toBeTruthy()
  })

  it('keeps the announcement when archiving fails', async () => {
    stubContentApi({ [`DELETE /api/v1/announcements/${NOTICE.id}`]: json({}, 500) })
    const user = openPage(<AnnouncementsPage />)
    await screen.findByText(NOTICE.text_es)
    await archive(user)
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(
      screen.getByRole('switch', { name: `Visible en la web: ${NOTICE.text_es}` }),
    ).toBeTruthy()
    expect(screen.queryByText('Anuncio archivado.')).toBeNull()
  })

  it('shows the archived ones to read only, and hides them', async () => {
    const fetcher = stubContentApi({ [`GET ${ARCHIVED}`]: json({ items: [OLD] }) })
    const user = openPage(<AnnouncementsPage />)
    await screen.findByText(NOTICE.text_es)
    expect(asked(fetcher)).toBe(0)
    await user.click(card().getByRole('button', { name: 'Ver archivados' }))
    expect(await card().findByText(OLD.text_es)).toBeTruthy()
    expect(card().getByText(/Archivado el sáb 12 dic · 11:00/)).toBeTruthy()
    expect(card().queryByRole('switch', { name: new RegExp(OLD.text_es) })).toBeNull()
    expect(card().queryByRole('button', { name: new RegExp(OLD.text_es) })).toBeNull()
    await user.click(card().getByRole('button', { name: 'Ocultar archivados' }))
    expect(card().queryByText(OLD.text_es)).toBeNull()
    expect(card().getByRole('button', { name: 'Ver archivados' })).toBeTruthy()
  })

  it('says when nothing is archived', async () => {
    stubContentApi({ [`GET ${ARCHIVED}`]: json({ items: [] }) })
    const user = openPage(<AnnouncementsPage />)
    await screen.findByText(NOTICE.text_es)
    await user.click(card().getByRole('button', { name: 'Ver archivados' }))
    expect(await card().findByText('No hay nada archivado.')).toBeTruthy()
  })

  it.each([
    ['the request fails', json({}, 500)],
    ['the answer does not follow the contract', json({ items: [{ id: 1 }] })],
  ])('says so when %s, and keeps the announcements', async (_name, answer) => {
    stubContentApi({ [`GET ${ARCHIVED}`]: answer })
    const user = openPage(<AnnouncementsPage />)
    await screen.findByText(NOTICE.text_es)
    await user.click(card().getByRole('button', { name: 'Ver archivados' }))
    expect((await card().findByRole('alert')).textContent).toBe(
      'No se pudieron cargar los archivados.',
    )
    expect(screen.getByText(NOTICE.text_es)).toBeTruthy()
  })

  it('loads an open archived list again when an announcement is archived', async () => {
    let items: object[] = []
    const fetcher = stubContentApi({
      [`GET ${ARCHIVED}`]: () => json({ items })(),
      [`DELETE /api/v1/announcements/${NOTICE.id}`]: () => {
        items = [{ ...NOTICE, active: false, archived_at: '2026-12-12T10:00:00.000Z' }]
        return new Response(null, { status: 204 })
      },
    })
    const user = openPage(<AnnouncementsPage />)
    await screen.findByText(NOTICE.text_es)
    await user.click(card().getByRole('button', { name: 'Ver archivados' }))
    await card().findByText('No hay nada archivado.')
    await archive(user)
    expect(await card().findByText(/Archivado el sáb 12 dic · 11:00/)).toBeTruthy()
    expect(card().getByText(NOTICE.text_es)).toBeTruthy()
    expect(asked(fetcher)).toBe(2)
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
