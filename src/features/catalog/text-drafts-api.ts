import { ApiError } from '../../shared/api/errors'
import { callService } from '../../shared/api/service-call'
import { isRecord } from '../auth/device'
import type { TranslatedLocale } from './dish-form'

export type DraftKind = 'description' | 'translation' | 'caption' | 'prep_note'

export type DraftRequest = { kind: DraftKind; product_id: string; locale?: TranslatedLocale }

export type TextDraft = { id: string; kind: DraftKind; locale: string; text: string }

function draftOf(body: unknown): TextDraft {
  if (
    !isRecord(body) ||
    typeof body.id !== 'string' ||
    typeof body.kind !== 'string' ||
    typeof body.locale !== 'string' ||
    typeof body.text !== 'string'
  ) {
    throw new ApiError('contract')
  }
  return body as TextDraft
}

/** Asks for a text. It changes nothing in the menu. */
export const askForDraft = async (request: DraftRequest) =>
  draftOf(await callService('/ai/drafts', { method: 'POST', body: request }))

/** Accepts the text as the person left it: a description or a translation is saved in the menu. */
export const acceptDraft = async (id: string, text: string) =>
  draftOf(
    await callService(`/ai/drafts/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
      body: { text },
    }),
  )
