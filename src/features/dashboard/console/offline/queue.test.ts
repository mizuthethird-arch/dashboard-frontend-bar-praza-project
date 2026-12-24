// @vitest-environment jsdom
import { IDBFactory } from 'fake-indexeddb'
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok, refused, stubPanelApi } from '../../../../test/panel-api'
import { addMove, readMoves, sendMoves, type QueuedMove } from './queue'

const SYNC = 'POST /api/v1/sync'
const move = (id: string, over: Partial<QueuedMove> = {}): QueuedMove => ({
  id,
  order_id: `order-${id}`,
  to: 'ready',
  tapped_at: '2026-12-24T20:29:00.000Z',
  number: '42',
  by: 'Iria',
  ...over,
})
const idsLeft = async () => (await readMoves()).map(({ id }) => id)
const resultsOf = (...results: [string, string, string | null][]) =>
  ok({ results: results.map(([id, result, status]) => ({ id, result, status })) })

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the queue of the console', () => {
  it('keeps the taps in the order they were made', async () => {
    for (const id of ['z', 'a', 'm']) await addMove(move(id))
    expect(await idsLeft()).toEqual(['z', 'a', 'm'])
  })

  it('does not keep the same tap twice', async () => {
    await addMove(move('a'))
    await expect(addMove(move('a'))).rejects.toBeTruthy()
    expect(await idsLeft()).toEqual(['a'])
  })

  it('sends the taps in order, without the name of the person, and empties the queue', async () => {
    await addMove(move('a', { to: 'preparing' }))
    await addMove(move('b'))
    const { sent } = stubPanelApi({
      [SYNC]: resultsOf(['a', 'applied', 'preparing'], ['b', 'applied', 'ready']),
    })
    expect(await sendMoves()).toEqual({ applied: 2, conflicts: [], left: 0 })
    const op = { kind: 'order_status', tapped_at: '2026-12-24T20:29:00.000Z' }
    expect(sent(SYNC)).toEqual([
      {
        ops: [
          { ...op, id: 'a', order_id: 'order-a', to: 'preparing' },
          { ...op, id: 'b', order_id: 'order-b', to: 'ready' },
        ],
      },
    ])
    expect(await idsLeft()).toEqual([])
  })

  it('reports a conflict and takes it out of the queue', async () => {
    await addMove(move('a'))
    stubPanelApi({ [SYNC]: resultsOf(['a', 'conflict', 'collected']) })
    expect(await sendMoves()).toEqual({
      applied: 0,
      conflicts: [{ id: 'a', number: '42', status: 'collected' }],
      left: 0,
    })
    expect(await idsLeft()).toEqual([])
  })

  it('counts as done a tap the order already had', async () => {
    await addMove(move('a'))
    stubPanelApi({ [SYNC]: resultsOf(['a', 'conflict', 'ready']) })
    expect(await sendMoves()).toMatchObject({ applied: 1, conflicts: [] })
  })

  it('keeps what has to be tried again, with the same id', async () => {
    await addMove(move('a'))
    await addMove(move('b'))
    const { routes, sent } = stubPanelApi({
      [SYNC]: resultsOf(['a', 'applied', 'ready'], ['b', 'retry', null]),
    })
    expect(await sendMoves()).toEqual({ applied: 1, conflicts: [], left: 1 })
    expect(await idsLeft()).toEqual(['b'])
    routes[SYNC] = resultsOf(['b', 'applied', 'ready'])
    await sendMoves()
    expect(sent(SYNC)[1]).toMatchObject({ ops: [{ id: 'b' }] })
  })

  it('sends at most 50 taps in one call', async () => {
    const ids = Array.from({ length: 51 }, (_, index) => `t${index}`)
    for (const id of ids) await addMove(move(id))
    const batches: number[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const { ops } = JSON.parse(String(init.body)) as { ops: { id: string }[] }
        batches.push(ops.length)
        const results = ops.map(({ id }) => ({ id, result: 'applied', status: 'ready' }))
        return new Response(JSON.stringify({ results }))
      }),
    )
    expect(await sendMoves()).toEqual({ applied: 51, conflicts: [], left: 0 })
    expect(batches).toEqual([50, 1])
  })

  it.each([
    ['the server fails', refused(500, 'internal')],
    ['the session ended', refused(401, 'unauthorized')],
    ['the answer is not the one of the contract', ok({ results: [{ id: 'a' }] })],
    ['the answer has no results', ok({})],
  ])('loses nothing when %s', async (_name, answer) => {
    await addMove(move('a'))
    stubPanelApi({ [SYNC]: answer })
    await expect(sendMoves()).rejects.toBeTruthy()
    expect(await idsLeft()).toEqual(['a'])
  })

  it('stops at a result it does not know', async () => {
    await addMove(move('a'))
    stubPanelApi({ [SYNC]: resultsOf(['other', 'applied', 'ready']) })
    expect(await sendMoves()).toMatchObject({ applied: 0, left: 1 })
  })

  it('calls nobody when there is nothing to send', async () => {
    const { sent } = stubPanelApi({})
    expect(await sendMoves()).toEqual({ applied: 0, conflicts: [], left: 0 })
    expect(sent(SYNC)).toEqual([])
  })
})
