// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'

import { json, stubContentApi } from '../../../test/content-api'
import { AnnouncementsPage } from './AnnouncementsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const POST = {
  id: 'p1',
  provider: 'instagram',
  kind: 'daily_dish',
  caption: 'Pulpo á feira',
  image_id: 'm1',
  scheduled_at: '2999-01-01T12:00:00.000Z',
  published_at: null,
  status: 'scheduled',
  last_error: null,
}
const POSTS = '/api/v1/social/posts'
const ARCHIVED = `${POSTS}?archived=true`
const DONE = { ...POST, id: 'p3', caption: 'Caldo', status: 'published' }
const OLD = { ...DONE, archived_at: '2026-12-12T10:00:00.000Z' }
const card = () => within(screen.getByRole('region', { name: 'Publicaciones en Instagram' }))
const photo = (kind = 'image/jpeg') => new File(['x'], 'plato', { type: kind })
const choose = (file?: File) =>
  fireEvent.change(screen.getByLabelText('Imagen del plato del día'), {
    target: { files: file ? [file] : [] },
  })
const form = () => within(screen.getByRole('form', { name: 'Programar publicación' }))
const submit = () => fireEvent.click(form().getByRole('button', { name: 'Programar' }))

async function open(overrides = {}) {
  const fetcher = stubContentApi(overrides)
  openPage(<AnnouncementsPage />)
  await screen.findByRole('form', { name: 'Programar publicación' })
  return fetcher
}

describe('the Instagram posts', () => {
  it('schedules a post with its image', async () => {
    const fetcher = await open({ [`POST ${POSTS}`]: json(POST) })
    expect(screen.getByText('Todavía no hay publicaciones.')).toBeTruthy()
    submit()
    expect(form().getByRole('alert').textContent).toBe('Sube la imagen de la publicación.')
    choose()
    choose(photo('image/gif'))
    expect(form().getByRole('alert').textContent).toContain('JPEG')
    choose(photo())
    expect(await form().findByText('Imagen subida.')).toBeTruthy()
    submit()
    expect(form().getByRole('alert').textContent).toBe('Escribe el texto de la publicación.')
    type('Texto de la publicación', ' Pulpo á feira ')
    submit()
    expect(form().getByRole('alert').textContent).toContain('Elige una hora')
    type('Fecha y hora', '2020-01-01T12:00')
    submit()
    expect(form().getByRole('alert').textContent).toContain('Elige una hora')
    type('Fecha y hora', '2999-01-01T12:00')
    submit()
    expect(await form().findByText('Publicación programada.')).toBeTruthy()
    expect(screen.getByText('Programada', { selector: 'td' })).toBeTruthy()
    const sent = fetcher.mock.calls.find(([url, init]) => url === POSTS && init?.method === 'POST')
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({
      caption: 'Pulpo á feira',
      image_id: 'm1',
      scheduled_at: new Date('2999-01-01T12:00').toISOString(),
    })
  })

  it('tries a failed post again, and cancels one', async () => {
    const failed = { ...POST, id: 'p2', caption: 'Empanada', status: 'failed' }
    await open({
      [`GET ${POSTS}`]: json({ items: [POST, failed, DONE] }),
      [`POST ${POSTS}/p2/retry`]: json({ ...failed, status: 'scheduled' }),
      [`DELETE ${POSTS}/p1`]: () => new Response(null, { status: 204 }),
    })
    expect(screen.getByText('Falló: reinténtalo o publícala a mano')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancelar publicación: Caldo' })).toBeNull()
    press('Reintentar: Empanada')
    expect(await screen.findByText('Se publica en menos de un minuto.')).toBeTruthy()
    press('Cancelar publicación: Pulpo á feira')
    await waitFor(() => expect(screen.queryByText('Pulpo á feira')).toBeNull())
    expect(screen.getByText('Empanada')).toBeTruthy()
  })

  it('archives a published post, and only a published one', async () => {
    const failed = { ...POST, id: 'p2', caption: 'Empanada', status: 'failed' }
    const fetcher = await open({
      [`GET ${POSTS}`]: json({ items: [POST, failed, DONE] }),
      [`DELETE ${POSTS}/p3`]: () => new Response(null, { status: 204 }),
    })
    expect(screen.queryByRole('button', { name: 'Archivar publicación: Pulpo á feira' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Archivar publicación: Empanada' })).toBeNull()
    press('Archivar publicación: Caldo')
    expect(
      await screen.findByText(
        'Publicación archivada. En Instagram sigue publicada: si hace falta, bórrala allí.',
      ),
    ).toBeTruthy()
    expect(screen.queryByText('Caldo')).toBeNull()
    expect(screen.getByText('Empanada')).toBeTruthy()
    const sent = fetcher.mock.calls.filter(([, init]) => init?.method === 'DELETE')
    expect(sent.map(([url]) => url)).toEqual([`${POSTS}/p3`])
  })

  it('keeps the post when archiving fails', async () => {
    await open({
      [`GET ${POSTS}`]: json({ items: [DONE] }),
      [`DELETE ${POSTS}/p3`]: json({}, 500),
    })
    press('Archivar publicación: Caldo')
    expect(await card().findByRole('alert')).toBeTruthy()
    expect(screen.getByText('Caldo')).toBeTruthy()
  })

  it('shows the archived posts to read only, and hides them', async () => {
    await open({ [`GET ${ARCHIVED}`]: json({ items: [OLD] }) })
    fireEvent.click(card().getByRole('button', { name: 'Ver archivados' }))
    expect(await card().findByText('Caldo')).toBeTruthy()
    expect(card().getByText(/Archivado el sáb 12 dic · 11:00/)).toBeTruthy()
    expect(card().queryByRole('button', { name: /Caldo/ })).toBeNull()
    fireEvent.click(card().getByRole('button', { name: 'Ocultar archivados' }))
    expect(card().queryByText('Caldo')).toBeNull()
  })

  it('says when no post is archived', async () => {
    await open({ [`GET ${ARCHIVED}`]: json({ items: [] }) })
    fireEvent.click(card().getByRole('button', { name: 'Ver archivados' }))
    expect(await card().findByText('No hay nada archivado.')).toBeTruthy()
  })

  it('says when the archived posts cannot be loaded', async () => {
    await open({ [`GET ${ARCHIVED}`]: json({}, 500) })
    fireEvent.click(card().getByRole('button', { name: 'Ver archivados' }))
    expect((await card().findByRole('alert')).textContent).toBe(
      'No se pudieron cargar los archivados.',
    )
  })

  it('loads an open archived list again when a post is archived', async () => {
    let items: object[] = []
    const fetcher = await open({
      [`GET ${POSTS}`]: json({ items: [DONE] }),
      [`GET ${ARCHIVED}`]: () => json({ items })(),
      [`DELETE ${POSTS}/p3`]: () => {
        items = [OLD]
        return new Response(null, { status: 204 })
      },
    })
    fireEvent.click(card().getByRole('button', { name: 'Ver archivados' }))
    await card().findByText('No hay nada archivado.')
    press('Archivar publicación: Caldo')
    expect(await card().findByText(/Archivado el sáb 12 dic · 11:00/)).toBeTruthy()
    expect(fetcher.mock.calls.filter(([url]) => url === ARCHIVED)).toHaveLength(2)
  })

  it('is not shown while the feature is off', async () => {
    stubContentApi({
      'GET /api/v1/feature-flags': json({ items: [{ key: 'content.instagram', enabled: false }] }),
    })
    openPage(<AnnouncementsPage />)
    await screen.findByRole('heading', { name: 'Anuncios' })
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Publicaciones en Instagram' })).toBeNull(),
    )
  })
})
