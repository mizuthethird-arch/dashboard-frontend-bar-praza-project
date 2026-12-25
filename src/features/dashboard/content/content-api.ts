import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'

export const CATEGORIES = ['football', 'music', 'special_menu', 'party'] as const
export const STATUSES = ['draft', 'scheduled', 'published'] as const
export type Category = (typeof CATEGORIES)[number]
export type EventStatus = (typeof STATUSES)[number]
export type Locale = 'es' | 'gl'

export const CATEGORY_LABELS: Record<Category, string> = {
  football: 'Fútbol',
  music: 'Música',
  special_menu: 'Carta especial',
  party: 'Fiesta',
}
export const STATUS_LABELS: Record<EventStatus, string> = {
  draft: 'Borrador',
  scheduled: 'Programado',
  published: 'Publicado',
}

export type EventInput = {
  title: string
  category: Category
  description: string
  starts_at: string
  ends_at: string | null
  location: string | null
  capacity: number | null
  image_url: string | null
  featured: boolean
  rsvp_enabled: boolean
  status: EventStatus
  publish_at: string | null
}
/** The values of a new event in the form. */
export const EMPTY_EVENT: EventInput = {
  title: '',
  category: 'football',
  description: '',
  starts_at: '',
  ends_at: null,
  location: null,
  capacity: null,
  image_url: null,
  featured: false,
  rsvp_enabled: false,
  status: 'draft',
  publish_at: null,
}

export type AgendaEvent = EventInput & {
  id: string
  published_at: string | null
  updated_at: string
}
export type PageVersion = {
  locale: Locale
  draft_md: string
  published_md: string | null
  published_at: string | null
  updated_by: string
  updated_at: string
}

async function call(path: string, method = 'GET', body?: object): Promise<unknown> {
  const response = await attempt(`/api/v1${path}`, {
    method,
    cache: 'no-store',
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 422) throw new ApiError('invalid')
  if (!response.ok) throw errorForStatus(response.status)
  return response.json().catch(() => undefined)
}

export type AnnouncementInput = {
  text_es: string
  text_gl: string
  active: boolean
  ends_at: string | null
}

export type Announcement = AnnouncementInput & {
  id: string
  archived_at?: string | null
  updated_by: string
  updated_at: string
}

function isAnnouncement(row: unknown): row is Announcement {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    typeof row.text_es === 'string' &&
    typeof row.text_gl === 'string' &&
    typeof row.active === 'boolean'
  )
}

function announcementOf(body: unknown): Announcement {
  if (!isAnnouncement(body)) throw new ApiError('contract')
  return body
}

function isEvent(row: unknown): row is AgendaEvent {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    typeof row.title === 'string' &&
    typeof row.starts_at === 'string' &&
    CATEGORIES.includes(row.category as Category) &&
    STATUSES.includes(row.status as EventStatus)
  )
}

function eventOf(body: unknown): AgendaEvent {
  if (!isEvent(body)) throw new ApiError('contract')
  return body
}

function versionsOf(body: unknown): PageVersion[] {
  const rows = isRecord(body) ? body.versions : undefined
  const fine = (row: unknown) =>
    isRecord(row) &&
    (row.locale === 'es' || row.locale === 'gl') &&
    typeof row.draft_md === 'string'
  if (!Array.isArray(rows) || !rows.every(fine)) throw new ApiError('contract')
  return rows as PageVersion[]
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_BYTES = 8 * 1024 * 1024

/** The reason the file cannot be uploaded: it has to be a JPEG, PNG or WebP of at most 8 MB. */
export function imageProblem(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_BYTES) {
    return 'La imagen tiene que ser JPEG, PNG o WebP de 8 MB como máximo.'
  }
  return null
}

/**
 * Asks for a signed address, sends the file straight to the storage with it, confirms the upload
 * and answers the public path of the image to use as the image of an event.
 */
export async function uploadImage(file: File): Promise<string> {
  const ticket = await call('/media/uploads', 'POST', { content_type: file.type, bytes: file.size })
  if (
    !isRecord(ticket) ||
    typeof ticket.media_id !== 'string' ||
    typeof ticket.upload_url !== 'string'
  )
    throw new ApiError('contract')
  const sent = await fetch(ticket.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  }).catch(() => null)
  if (sent === null) throw new ApiError('network')
  if (!sent.ok) throw new ApiError('server')
  const image = await call(
    `/media/uploads/${encodeURIComponent(ticket.media_id)}/confirm`,
    'POST',
    {},
  )
  if (!isRecord(image) || typeof image.url !== 'string') throw new ApiError('contract')
  return image.url
}

/** Every event of the bar for the panel, the latest start first. */
export async function loadEvents(): Promise<AgendaEvent[]> {
  const body = await call('/content/events')
  const rows = isRecord(body) ? body.items : undefined
  if (!Array.isArray(rows) || !rows.every(isEvent)) throw new ApiError('contract')
  return rows
}

export const createEvent = async (input: EventInput) =>
  eventOf(await call('/events', 'POST', input))

export const updateEvent = async (id: string, input: EventInput) =>
  eventOf(await call(`/events/${encodeURIComponent(id)}`, 'PATCH', input))

export async function deleteEvent(id: string): Promise<void> {
  await call(`/events/${encodeURIComponent(id)}`, 'DELETE')
}

export const loadPage = async (slug: string) =>
  versionsOf(await call(`/content/pages/${encodeURIComponent(slug)}`))

export const savePage = async (
  slug: string,
  input: { locale: Locale; body_md: string; publish: boolean },
) => versionsOf(await call(`/pages/${encodeURIComponent(slug)}`, 'PUT', input))

/** Every announcement of the bar for the panel, the newest first. */
export const loadAnnouncements = () => announcementsAt('/content/announcements')

/** The archived announcements, the last archived first. */
export const loadArchivedAnnouncements = () =>
  announcementsAt('/content/announcements?archived=true')

async function announcementsAt(path: string): Promise<Announcement[]> {
  const body = await call(path)
  const rows = isRecord(body) ? body.items : undefined
  if (!Array.isArray(rows) || !rows.every(isAnnouncement)) throw new ApiError('contract')
  return rows
}

export const createAnnouncement = async (input: AnnouncementInput) =>
  announcementOf(await call('/announcements', 'POST', input))

export const switchAnnouncement = async (id: string, active: boolean) =>
  announcementOf(await call(`/announcements/${encodeURIComponent(id)}`, 'PATCH', { active }))

/** Takes an announcement off the web and keeps its record. */
export async function archiveAnnouncement(id: string): Promise<void> {
  await call(`/announcements/${encodeURIComponent(id)}`, 'DELETE')
}
