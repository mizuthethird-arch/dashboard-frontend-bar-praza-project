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
}

const isPost = (row: unknown): row is SocialPost =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.caption === 'string' &&
  typeof row.scheduled_at === 'string' &&
  typeof row.status === 'string'

const at = (id: string, action = '') => `/social/posts/${encodeURIComponent(id)}${action}`

export const loadPosts = async () => listOf(await callService('/social/posts'), isPost)

export const schedulePost = async (body: {
  caption: string
  image_id: string
  scheduled_at: string
}) => oneOf(await callService('/social/posts', { method: 'POST', body }), isPost)

export const retryPost = async (id: string) =>
  oneOf(await callService(at(id, '/retry'), { method: 'POST', body: {} }), isPost)

export const cancelPost = (id: string) => callService(at(id), { method: 'DELETE' })

/** The id of an uploaded image, from its public path /media/content/<id>/1600.webp. */
export const imageIdOf = (path: string) => path.split('/')[3] ?? ''
