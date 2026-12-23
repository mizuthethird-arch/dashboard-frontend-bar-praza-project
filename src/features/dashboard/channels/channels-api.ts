import { listOf, oneOf } from '../../../shared/api/answers'
import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'

export type ChannelId = 'glovo' | 'uber_eats' | 'just_eat'

export const CHANNEL_NAMES: Record<string, string> = {
  glovo: 'Glovo',
  uber_eats: 'Uber Eats',
  just_eat: 'Just Eat',
}

export type Channel = {
  id: ChannelId
  status: 'disconnected' | 'connected' | 'error'
  accepting: boolean
  store_id: string | null
  commission_pct: number | null
  markup_pct: number | null
  menu_synced_at: string | null
  last_error: string | null
}

export type ChannelInput = {
  store_id: string
  key?: string
  commission_pct: number
  markup_pct: number
}

export type MenuSync = { sent: number; sold_out: number; skipped: string[] }

export type ExternalOrder = {
  id: string
  provider: ChannelId
  external_order_id: string
  order_number: string | null
  total_cents: number
  status: string
  reason: string | null
  received_at: string
}

export type Thread = {
  id: string
  phone_hint: string
  last_message: string
  last_message_at: string
  order_number: string | null
  status: 'open' | 'closed'
}

export type Integration = {
  id: string
  status: 'connected' | 'error' | 'disabled'
  mode: 'mock' | 'real'
  detail: string | null
}

export type ApiKey = {
  id: string
  name: string
  prefix: string
  scopes: string[]
  created_at: string
  expires_at: string | null
  last_used_at: string | null
  revoked_at: string | null
}

export type ApiKeyInput = { name: string; scopes: ['orders.read']; expires_in_days: number | null }

export type Webhook = {
  id: string
  url: string
  events: string[]
  status: 'active' | 'failing' | 'paused' | 'disabled'
  last_status_code: number | null
  last_delivery_at: string | null
}

export type Delivery = {
  id: string
  url: string
  event_type: string
  attempt: number
  status: 'pending' | 'delivered' | 'failed'
  status_code: number | null
  created_at: string
}

const hasText =
  <T>(...fields: (keyof T & string)[]) =>
  (row: unknown): row is T =>
    isRecord(row) && fields.every((field) => typeof row[field] === 'string')

const isChannel = hasText<Channel>('id', 'status')
const isExternalOrder = hasText<ExternalOrder>('id', 'provider', 'status', 'received_at')
const isThread = hasText<Thread>('id', 'phone_hint', 'last_message', 'last_message_at', 'status')
const isIntegration = hasText<Integration>('id', 'status', 'mode')
const isApiKey = hasText<ApiKey>('id', 'name', 'prefix', 'created_at')
const isWebhook = hasText<Webhook>('id', 'url', 'status')
const isDelivery = hasText<Delivery>('id', 'url', 'event_type', 'status', 'created_at')

const post = (path: string, body: object = {}) => callService(path, { method: 'POST', body })
const at = (path: string, id: string, action = '') => `${path}/${encodeURIComponent(id)}${action}`

export const loadChannels = async () => listOf(await callService('/channels'), isChannel)

export const connectChannel = async (id: ChannelId, body: ChannelInput) =>
  oneOf(await callService(at('/channels', id), { method: 'PUT', body }), isChannel)

export const pauseChannel = async (id: ChannelId, paused: boolean) =>
  oneOf(await post(at('/channels', id, '/pause'), { paused }), isChannel)

export async function syncMenu(id: ChannelId): Promise<MenuSync> {
  const body = await post(at('/channels', id, '/menu-sync'))
  if (!isRecord(body) || typeof body.sent !== 'number' || !Array.isArray(body.skipped)) {
    throw new ApiError('contract')
  }
  return body as MenuSync
}

export const loadExternalOrders = async () =>
  listOf(await callService('/external-orders'), isExternalOrder)

export const loadThreads = async () => listOf(await callService('/whatsapp/threads'), isThread)

export const closeThread = (id: string) => post(at('/whatsapp/threads', id, '/close'))

export const loadIntegrations = async () =>
  listOf(await callService('/integrations'), isIntegration)

export const loadApiKeys = async () => listOf(await callService('/api-keys'), isApiKey)

export async function createApiKey(
  input: ApiKeyInput,
): Promise<{ api_key: ApiKey; secret: string }> {
  const body = await post('/api-keys', input)
  if (!isRecord(body) || typeof body.secret !== 'string') throw new ApiError('contract')
  return { api_key: oneOf(body.api_key, isApiKey), secret: body.secret }
}

export const revokeApiKey = (id: string) => post(at('/api-keys', id, '/revoke'))

function withSecret(body: unknown): { subscription: Webhook; secret: string } {
  if (!isRecord(body) || typeof body.secret !== 'string') throw new ApiError('contract')
  return { subscription: oneOf(body.subscription, isWebhook), secret: body.secret }
}

export const loadWebhooks = async () =>
  listOf(await callService('/webhook-subscriptions'), isWebhook)

export const createWebhook = async (input: { url: string; events: string[] }) =>
  withSecret(await post('/webhook-subscriptions', input))

export const rotateSecret = async (id: string) =>
  withSecret(await post(at('/webhook-subscriptions', id, '/rotate-secret')))

export const switchWebhook = async (id: string, active: boolean) =>
  oneOf(
    await callService(at('/webhook-subscriptions', id), { method: 'PATCH', body: { active } }),
    isWebhook,
  )

export const loadDeliveries = async () =>
  listOf(await callService('/webhook-deliveries'), isDelivery)

export const resendDelivery = (id: string) => post(at('/webhook-deliveries', id, '/resend'))
