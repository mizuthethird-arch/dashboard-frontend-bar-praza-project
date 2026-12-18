// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { EVENT, json, stubContentApi } from '../../../test/content-api'
import { openPage } from '../../../test/content-page-harness'
import { AgendaPage } from './AgendaPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const IMAGE_URL = '/media/content/m1/1600.webp'
const UPLOAD_URL = 'https://media.bp.localhost/bp-media/content/m1/original?sig=1'

const picture = (type = 'image/png', size = 100) =>
  new File([new Uint8Array(size)], 'cartel.png', { type })

const sentTo = (fetcher: ReturnType<typeof stubContentApi>, method: string, url: string) =>
  fetcher.mock.calls.filter(([target, init]) => target === url && init?.method === method)

async function openNewEvent() {
  const user = openPage(<AgendaPage />)
  await user.click(await screen.findByRole('button', { name: 'Crear evento' }))
  fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Con cartel' } })
  fireEvent.change(screen.getByLabelText('Empieza'), { target: { value: '2026-12-05T21:00' } })
  return user
}

const choose = (file: File) =>
  fireEvent.change(screen.getByLabelText('Imagen del evento (opcional)'), {
    target: { files: [file] },
  })

describe('the image of an event', () => {
  it('uploads the file straight to the storage, shows it and saves its path with the event', async () => {
    const fetcher = stubContentApi()
    const user = await openNewEvent()
    choose(picture())
    const preview = await screen.findByAltText('Imagen del evento')
    expect(preview.getAttribute('src')).toBe(IMAGE_URL)
    expect(sentTo(fetcher, 'POST', '/api/v1/media/uploads')).toHaveLength(1)
    const [put] = sentTo(fetcher, 'PUT', UPLOAD_URL)
    expect((put[1] as RequestInit).headers).toEqual({ 'Content-Type': 'image/png' })
    expect(sentTo(fetcher, 'POST', '/api/v1/media/uploads/m1/confirm')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Publicar' }))
    await screen.findByText('Evento publicado. Ya aparece en la agenda de la web.')
    const [post] = sentTo(fetcher, 'POST', '/api/v1/events')
    expect(JSON.parse(String((post[1] as RequestInit).body))).toMatchObject({
      image_url: IMAGE_URL,
    })
  })

  it('blocks saving while the image uploads', async () => {
    let finish: (value: Response) => void = () => undefined
    stubContentApi({
      [`PUT ${UPLOAD_URL}`]: () => new Promise<Response>((resolve) => (finish = resolve)),
    })
    await openNewEvent()
    choose(picture())
    expect(await screen.findByText('Subiendo imagen…')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar borrador' }).hasAttribute('disabled')).toBe(
      true,
    )
    expect(screen.getByRole('button', { name: 'Publicar' }).hasAttribute('disabled')).toBe(true)
    finish(new Response(null, { status: 200 }))
    await screen.findByAltText('Imagen del evento')
    expect(screen.getByRole('button', { name: 'Publicar' }).hasAttribute('disabled')).toBe(false)
  })

  it('blocks scheduling while the image uploads', async () => {
    let finish: (value: Response) => void = () => undefined
    stubContentApi({
      [`PUT ${UPLOAD_URL}`]: () => new Promise<Response>((resolve) => (finish = resolve)),
    })
    await openNewEvent()
    fireEvent.change(screen.getByLabelText('Programar publicación (opcional)'), {
      target: { value: '2026-12-01T10:00' },
    })
    choose(picture())
    await screen.findByText('Subiendo imagen…')
    expect(screen.getByRole('button', { name: 'Programar' }).hasAttribute('disabled')).toBe(true)
    finish(new Response(null, { status: 200 }))
    await screen.findByAltText('Imagen del evento')
  })

  it.each([
    ['a GIF', picture('image/gif')],
    ['a file bigger than 8 MB', picture('image/png', 8 * 1024 * 1024 + 1)],
  ])('refuses %s before asking for an upload', async (_name, file) => {
    const fetcher = stubContentApi()
    await openNewEvent()
    choose(file)
    expect((await screen.findByRole('alert')).textContent).toContain(
      'JPEG, PNG o WebP de 8 MB como máximo',
    )
    expect(sentTo(fetcher, 'POST', '/api/v1/media/uploads')).toHaveLength(0)
  })

  it('ignores a cancelled file choice', async () => {
    const fetcher = stubContentApi()
    await openNewEvent()
    fireEvent.change(screen.getByLabelText('Imagen del evento (opcional)'), {
      target: { files: [] },
    })
    expect(sentTo(fetcher, 'POST', '/api/v1/media/uploads')).toHaveLength(0)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    [
      'the storage refuses the file',
      { [`PUT ${UPLOAD_URL}`]: () => new Response(null, { status: 403 }) },
    ],
    [
      'the storage cannot be reached',
      { [`PUT ${UPLOAD_URL}`]: () => Promise.reject(new Error('down')) },
    ],
    [
      'the upload is refused',
      { 'POST /api/v1/media/uploads': () => new Response(null, { status: 403 }) },
    ],
    ['the ticket is not what the contract says', { 'POST /api/v1/media/uploads': json({}) }],
    [
      'the confirmation fails',
      { 'POST /api/v1/media/uploads/m1/confirm': () => new Response(null, { status: 422 }) },
    ],
    [
      'the confirmation has no url',
      { 'POST /api/v1/media/uploads/m1/confirm': json({ id: 'm1' }) },
    ],
  ])('tells the owner when %s and keeps the form usable', async (_name, answers) => {
    stubContentApi(answers)
    await openNewEvent()
    choose(picture())
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo subir la imagen. Prueba otra vez.',
    )
    expect(screen.queryByAltText('Imagen del evento')).toBeNull()
    expect(screen.getByRole('button', { name: 'Publicar' }).hasAttribute('disabled')).toBe(false)
  })

  it('shows the image of an event, replaces it and removes it', async () => {
    const withImage = { ...EVENT, image_url: 'https://cdn.test/cartel.jpg' }
    const fetcher = stubContentApi({
      'GET /api/v1/content/events': json({ items: [withImage] }),
      [`PATCH /api/v1/events/${EVENT.id}`]: json(withImage),
    })
    const user = openPage(<AgendaPage />)
    await user.click(await screen.findByRole('button', { name: 'Editar Celta – Deportivo' }))
    expect(screen.getByAltText('Imagen del evento').getAttribute('src')).toBe(
      'https://cdn.test/cartel.jpg',
    )

    choose(picture())
    await waitFor(() =>
      expect(screen.getByAltText('Imagen del evento').getAttribute('src')).toBe(IMAGE_URL),
    )

    await user.click(screen.getByRole('button', { name: 'Quitar imagen' }))
    expect(screen.queryByAltText('Imagen del evento')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() =>
      expect(sentTo(fetcher, 'PATCH', `/api/v1/events/${EVENT.id}`)).toHaveLength(1),
    )
    const [patch] = sentTo(fetcher, 'PATCH', `/api/v1/events/${EVENT.id}`)
    expect(JSON.parse(String((patch[1] as RequestInit).body))).toMatchObject({ image_url: null })
  })
})
