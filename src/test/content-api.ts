import { vi } from 'vitest'
import { json } from './bar-api'

export { json }

export const EVENT = {
  id: '7a2c0000-0000-4000-8000-000000000001',
  title: 'Celta – Deportivo',
  category: 'football',
  description: 'Partidazo en pantalla grande.',
  starts_at: '2026-11-28T20:00:00.000Z',
  ends_at: null,
  location: null,
  capacity: null,
  image_url: null,
  featured: true,
  rsvp_enabled: false,
  status: 'published',
  publish_at: null,
  published_at: '2026-11-20T10:00:00.000Z',
  updated_at: '2026-11-20T10:00:00.000Z',
}

export const DRAFT = {
  ...EVENT,
  id: '7a2c0000-0000-4000-8000-000000000002',
  title: 'Magosto na praza',
  category: 'party',
  starts_at: '2026-11-30T17:00:00.000Z',
  featured: false,
  status: 'scheduled',
  publish_at: '2026-11-24T09:00:00.000Z',
  published_at: null,
}

export const VERSIONS = [
  {
    locale: 'es',
    draft_md: '# Nuestra historia\n\nAbrimos en **1970**.',
    published_md: '# Nuestra historia\n\nAbrimos en **1970**.',
    published_at: '2026-11-18T10:00:00.000Z',
    updated_by: 'Uxía',
    updated_at: '2026-11-18T10:00:00.000Z',
  },
  {
    locale: 'gl',
    draft_md: '# A nosa historia',
    published_md: null,
    published_at: null,
    updated_by: 'Uxía',
    updated_at: '2026-11-18T10:00:00.000Z',
  },
]

export const NOTICE = {
  id: '9b3d0000-0000-4000-8000-000000000001',
  text_es: 'Hoy cerramos a las 23:00',
  text_gl: 'Hoxe pechamos ás 23:00',
  active: true,
  ends_at: '2026-12-12T10:00:00.000Z',
  updated_by: 'Uxía',
  updated_at: '2026-12-11T09:00:00.000Z',
}

export const QUIET = {
  ...NOTICE,
  id: '9b3d0000-0000-4000-8000-000000000002',
  text_es: 'Partido del Celta en la tele',
  text_gl: 'Partido do Celta na tele',
  active: false,
  ends_at: null,
}

type Answer = () => Response | Promise<Response>

/** Answers by "METHOD path". Returns the fetch mock so a test can read what was sent. */
export function stubContentApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    'GET /api/v1/content/events': json({ items: [DRAFT, EVENT] }),
    'POST /api/v1/events': json({
      ...EVENT,
      id: '7a2c0000-0000-4000-8000-000000000003',
      title: 'Nuevo',
    }),
    [`PATCH /api/v1/events/${EVENT.id}`]: json({ ...EVENT, title: 'Celta – Depor' }),
    [`DELETE /api/v1/events/${EVENT.id}`]: () => new Response(null, { status: 204 }),
    'POST /api/v1/media/uploads': json({
      media_id: 'm1',
      upload_url: 'https://media.bp.localhost/bp-media/content/m1/original?sig=1',
      expires_at: '2026-12-11T10:10:00.000Z',
    }),
    'PUT https://media.bp.localhost/bp-media/content/m1/original?sig=1': () =>
      new Response(null, { status: 200 }),
    'POST /api/v1/media/uploads/m1/confirm': json({
      id: 'm1',
      url: '/media/content/m1/1600.webp',
      content_type: 'image/webp',
    }),
    'GET /api/v1/content/pages/historia': json({ slug: 'historia', versions: VERSIONS }),
    'PUT /api/v1/pages/historia': json({ slug: 'historia', versions: VERSIONS }),
    'GET /api/v1/feature-flags': json({ items: [] }),
    'GET /api/v1/social/posts': json({ items: [] }),
    'GET /api/v1/content/announcements': json({ items: [NOTICE, QUIET] }),
    'POST /api/v1/announcements': json({
      ...QUIET,
      id: '9b3d0000-0000-4000-8000-000000000003',
      text_es: 'Nuevo aviso',
      text_gl: 'Novo aviso',
    }),
    [`PATCH /api/v1/announcements/${QUIET.id}`]: json({ ...QUIET, active: true }),
    [`DELETE /api/v1/announcements/${NOTICE.id}`]: () => new Response(null, { status: 204 }),
    ...overrides,
  }
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[`${init?.method ?? 'GET'} ${url}`]
    return answer ? answer() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  document.cookie = 'bp_csrf=test'
  return fetcher
}
