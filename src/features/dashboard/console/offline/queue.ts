import { ApiError } from '../../../../shared/api/errors'
import type { MoveTarget } from '../../../../shared/api/console'
import { callService } from '../../../../shared/api/service-call'
import { isRecord } from '../../../auth/device'

/** A tap made without network. The number and the person are only for the list on the screen. */
export type QueuedMove = {
  id: string
  order_id: string
  to: MoveTarget
  tapped_at: string
  number: string
  by: string
}
export type Conflict = { id: string; number: string; status: string | null }
export type SyncReport = { applied: number; conflicts: Conflict[]; left: number }

type Result = { id: string; result: 'applied' | 'conflict' | 'retry'; status: string | null }

const DATABASE = 'bp-console'
const STORE = 'moves'
/** The most operations one call to /sync takes. */
const BATCH = 50

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** Runs one request on the store. The key grows with each tap, so reading gives them back in order. */
async function withStore<T>(
  mode: IDBTransactionMode,
  request: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const opening = indexedDB.open(DATABASE, 1)
  opening.onupgradeneeded = () => {
    opening.result
      .createObjectStore(STORE, { autoIncrement: true })
      .createIndex('id', 'id', { unique: true })
  }
  const database = await done(opening)
  try {
    return await done(request(database.transaction(STORE, mode).objectStore(STORE)))
  } finally {
    database.close()
  }
}

export const addMove = (move: QueuedMove) => withStore('readwrite', (store) => store.add(move))

export const readMoves = () =>
  withStore<QueuedMove[]>('readonly', (store) => store.getAll() as IDBRequest<QueuedMove[]>)

async function removeMove(id: string): Promise<void> {
  const key = await withStore('readonly', (store) => store.index('id').getKey(id))
  if (key !== undefined) await withStore('readwrite', (store) => store.delete(key))
}

const isResult = (row: unknown): row is Result =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  ['applied', 'conflict', 'retry'].includes(String(row.result))

async function sendBatch(moves: QueuedMove[]): Promise<Result[]> {
  const ops = moves.map(({ id, order_id, to, tapped_at }) => ({
    id,
    kind: 'order_status',
    order_id,
    to,
    tapped_at,
  }))
  const body = await callService('/sync', { method: 'POST', body: { ops } })
  const results = isRecord(body) ? body.results : undefined
  if (!Array.isArray(results) || !results.every(isResult)) throw new ApiError('contract')
  return results
}

/**
 * Sends the queued taps in the order they were made. The applied ones and the conflicts leave the
 * queue; the rest wait for the next try. A tap the order already had is not a conflict.
 */
export async function sendMoves(): Promise<SyncReport> {
  const moves = await readMoves()
  const report: SyncReport = { applied: 0, conflicts: [], left: moves.length }
  for (let from = 0; from < moves.length; from += BATCH) {
    const batch = moves.slice(from, from + BATCH)
    for (const { id, result, status } of await sendBatch(batch)) {
      const move = batch.find((candidate) => candidate.id === id)
      if (result === 'retry' || !move) return report
      await removeMove(id)
      report.left -= 1
      if (result === 'applied' || status === move.to) report.applied += 1
      else report.conflicts.push({ id, number: move.number, status })
    }
  }
  return report
}
