import { listOf, oneOf } from '../../../shared/api/answers'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'

export type SocialPost = {
  id: string
  caption: string
  image_id: string
  scheduled_at: string
  status: 'scheduled' | 'published' | 'failed'
  last_error: string | null
  archived_at?: string | null
}

const isPost = (row: unknown): row is SocialPost =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.caption === 'string' &&
  typeof row.scheduled_at === 'string' &&
  typeof row.status === 'string'

const at = (id: string, action = '') => `/social/posts/${encodeURIComponent(id)}${action}`

export const loadPosts = async () => listOf(await callService('/social/posts'), isPost)

/** The archived posts, the last archived first. */
export const loadArchivedPosts = async () =>
  listOf(await callService('/social/posts?archived=true'), isPost)

export const schedulePost = async (body: {
  caption: string
  image_id: string
  scheduled_at: string
}) => oneOf(await callService('/social/posts', { method: 'POST', body }), isPost)

export const retryPost = async (id: string) =>
  oneOf(await callService(at(id, '/retry'), { method: 'POST', body: {} }), isPost)

export const cancelPost = (id: string) => callService(at(id), { method: 'DELETE' })

/** Hides a published post from the panel and keeps its record. It stays on Instagram. */
export const archivePost = (id: string) => callService(at(id), { method: 'DELETE' })

/** The id of an uploaded image, from its public path /media/content/<id>/1600.webp. */
export const imageIdOf = (path: string) => path.split('/')[3] ?? ''
