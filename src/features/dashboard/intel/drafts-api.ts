import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import type { TranslatedLocale } from '../../catalog/dish-form'

export type DraftKind = 'description' | 'translation' | 'caption' | 'prep_note'
export type DraftTone = 'friendly' | 'formal'

export type DraftRequest = {
  kind: DraftKind
  product_id: string
  locale?: TranslatedLocale
  tone: DraftTone
}

export type TextDraft = {
  id: string
  kind: DraftKind
  product_name: string
  locale: string
  text: string
  status: 'draft' | 'accepted' | 'rejected'
  reject_reason: string | null
  decided_by_name: string | null
  created_at: string
}

const isDraft = (row: unknown): row is TextDraft =>
  isRecord(row) &&
  [row.id, row.kind, row.product_name, row.locale, row.text, row.status].every(
    (value) => typeof value === 'string',
  )

function draftOf(body: unknown): TextDraft {
  if (!isDraft(body)) throw new ApiError('contract')
  return body
}

const at = (id: string, action: string) => `/ai/drafts/${encodeURIComponent(id)}/${action}`

/** The texts asked for, the newest first. */
export async function loadDrafts(): Promise<TextDraft[]> {
  const body = await callService('/ai/drafts')
  if (!isRecord(body) || !Array.isArray(body.items) || !body.items.every(isDraft)) {
    throw new ApiError('contract')
  }
  return body.items
}

/** Asks for a text. It changes nothing in the menu. */
export const askForDraft = async (request: DraftRequest) =>
  draftOf(await callService('/ai/drafts', { method: 'POST', body: request }))

/** Accepts the text as the person left it: a description or a translation is saved in the menu. */
export const acceptDraft = async (id: string, text: string) =>
  draftOf(await callService(at(id, 'accept'), { method: 'POST', body: { text } }))

export const rejectDraft = async (id: string, reason: string) =>
  draftOf(
    await callService(at(id, 'reject'), { method: 'POST', body: { ...(reason && { reason }) } }),
  )
