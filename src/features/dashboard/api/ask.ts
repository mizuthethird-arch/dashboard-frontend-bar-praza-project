import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt, errorDetail } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'

export type Answer = {
  status: number
  ok: boolean
  body: unknown
  /** The code of a refusal, or an empty text. */
  code: string
}

/** Calls the staff API and gives back what it answered, refusals too. Throws only when nothing answered. */
export async function ask(path: string, method = 'GET', body?: object): Promise<Answer> {
  const response = await attempt(path, {
    method,
    cache: 'no-store',
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  const answer: unknown = await response.json().catch(() => undefined)
  const code = errorDetail(answer, 'code')
  return {
    status: response.status,
    ok: response.ok,
    body: answer,
    code: typeof code === 'string' ? code : '',
  }
}

/** The body of an answer that went well and has the shape the page needs. Throws the error of any other. */
export function bodyOf<T>(answer: Answer, isBody: (body: unknown) => body is T): T {
  if (answer.status === 400) throw new ApiError('invalid')
  if (!answer.ok) throw errorForStatus(answer.status)
  if (!isBody(answer.body)) throw new ApiError('contract')
  return answer.body
}

/** Throws the words the page has for a refusal, when it has some for its code. */
export function explain(answer: Answer, words: Record<string, string>): void {
  if (Object.hasOwn(words, answer.code)) throw new Error(words[answer.code])
}

/** Whether a body is an object whose `key` is a list where every item passes the check. */
export const hasList =
  <T>(key: string, isItem: (item: unknown) => item is T) =>
  (body: unknown): body is Record<string, unknown> =>
    isRecord(body) && Array.isArray(body[key]) && body[key].every(isItem)
