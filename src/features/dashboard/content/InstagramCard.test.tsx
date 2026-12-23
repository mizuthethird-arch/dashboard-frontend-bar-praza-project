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
    const done = { ...POST, id: 'p3', caption: 'Caldo', status: 'published' }
    await open({
      [`GET ${POSTS}`]: json({ items: [POST, failed, done] }),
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
