// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import { CLOSED_SHIFT, OPEN_SHIFT, SHIFT_ID, stubShiftApi } from '../../../test/shift-api'
import { closeShift, loadCurrentShift, openShift } from './shift-api'

const refusal = (status: number, code: string) =>
  json({ error: { code, message: 'texto' } }, status)
const bodyOf = (fetcher: ReturnType<typeof stubShiftApi>, method: string, url: string) => {
  const call = fetcher.mock.calls.find(
    ([u, init]) => u === url && (init?.method ?? 'GET') === method,
  )
  return JSON.parse(String((call?.[1] as RequestInit).body)) as unknown
}

beforeEach(() => {
  document.cookie = 'bp_csrf=test'
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadCurrentShift', () => {
  it('answers the shift', async () => {
    stubShiftApi()
    expect(await loadCurrentShift()).toEqual(OPEN_SHIFT)
  })

  it('answers null when there is no shift', async () => {
    stubShiftApi({ 'GET /api/v1/shifts/current': json({ shift: null }) })
    expect(await loadCurrentShift()).toBeNull()
  })

  it('asks for a fresh answer', async () => {
    const fetcher = stubShiftApi()
    await loadCurrentShift()
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ cache: 'no-store' })
  })

  it.each([401, 403, 500])('throws for status %i', async (status) => {
    stubShiftApi({ 'GET /api/v1/shifts/current': json({}, status) })
    await expect(loadCurrentShift()).rejects.toMatchObject({
      kind: status === 401 ? 'unauthorized' : status === 403 ? 'forbidden' : 'server',
    })
  })

  it.each([
    ['no shift key', {}],
    ['a body that is not an object', 'texto'],
    ['a shift without totals', { shift: { ...OPEN_SHIFT, totals: undefined } }],
    ['a shift with text for the float', { shift: { ...OPEN_SHIFT, float_cents: 'x' } }],
    ['a shift with another status', { shift: { ...OPEN_SHIFT, status: 'paused' } }],
    ['a shift whose note is a number', { shift: { ...OPEN_SHIFT, note: 3 } }],
    ['a shift whose count is text', { shift: { ...OPEN_SHIFT, counted_cash_cents: 'x' } }],
  ])('throws a contract error for %s', async (_name, body) => {
    stubShiftApi({ 'GET /api/v1/shifts/current': json(body) })
    await expect(loadCurrentShift()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('throws a contract error for a body that is not JSON', async () => {
    stubShiftApi({ 'GET /api/v1/shifts/current': () => new Response('<html>') })
    await expect(loadCurrentShift()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('throws a network error when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadCurrentShift()).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('openShift', () => {
  it('sends the float in cents with the Idempotency-Key', async () => {
    const fetcher = stubShiftApi()
    expect(await openShift(25000, 'key-1')).toEqual({ kind: 'done', value: OPEN_SHIFT })
    expect(bodyOf(fetcher, 'POST', '/api/v1/shifts')).toEqual({ float_cents: 25000 })
    const init = fetcher.mock.calls[0]?.[1] as RequestInit
    expect(init.headers).toMatchObject({ 'Idempotency-Key': 'key-1' })
  })

  it.each([
    [400, 'validation_error'],
    [409, 'shift_already_open'],
    [422, 'idempotency_key_reused'],
  ])('answers a refusal with the code for status %i', async (status, code) => {
    stubShiftApi({ 'POST /api/v1/shifts': refusal(status, code) })
    expect(await openShift(100, 'k')).toEqual({ kind: 'refused', code })
  })

  it('throws for a server failure and for a body that is not a shift', async () => {
    stubShiftApi({ 'POST /api/v1/shifts': json({}, 500) })
    await expect(openShift(100, 'k')).rejects.toMatchObject({ kind: 'server' })
    stubShiftApi({ 'POST /api/v1/shifts': json({ id: 3 }, 201) })
    await expect(openShift(100, 'k')).rejects.toMatchObject({ kind: 'contract' })
  })
})

describe('closeShift', () => {
  const URL = `/api/v1/shifts/${SHIFT_ID}/close`

  it('sends the count and the note', async () => {
    const fetcher = stubShiftApi()
    const outcome = await closeShift(
      SHIFT_ID,
      { counted_cash_cents: 85120, note: 'Cambio mal dado' },
      'key-2',
    )
    expect(outcome).toEqual({ kind: 'done', value: CLOSED_SHIFT })
    expect(bodyOf(fetcher, 'POST', URL)).toEqual({
      counted_cash_cents: 85120,
      note: 'Cambio mal dado',
    })
  })

  it('sends no note when there is none', async () => {
    const fetcher = stubShiftApi()
    await closeShift(SHIFT_ID, { counted_cash_cents: 85540 }, 'key-3')
    expect(bodyOf(fetcher, 'POST', URL)).toEqual({ counted_cash_cents: 85540 })
  })

  it.each([
    [404, 'not_found'],
    [409, 'shift_closed'],
    [422, 'note_required'],
  ])('answers a refusal with the code for status %i', async (status, code) => {
    stubShiftApi({ [`POST ${URL}`]: refusal(status, code) })
    expect(await closeShift(SHIFT_ID, { counted_cash_cents: 1 }, 'k')).toEqual({
      kind: 'refused',
      code,
    })
  })

  it('answers validation_error for a refusal whose body cannot be read', async () => {
    stubShiftApi({ [`POST ${URL}`]: () => new Response('no json', { status: 400 }) })
    expect(await closeShift(SHIFT_ID, { counted_cash_cents: 1 }, 'k')).toEqual({
      kind: 'refused',
      code: 'validation_error',
    })
  })

  it('throws for 403 and for a body that is not a shift', async () => {
    stubShiftApi({ [`POST ${URL}`]: json({}, 403) })
    await expect(closeShift(SHIFT_ID, { counted_cash_cents: 1 }, 'k')).rejects.toMatchObject({
      kind: 'forbidden',
    })
    stubShiftApi({ [`POST ${URL}`]: json({ ok: true }) })
    await expect(closeShift(SHIFT_ID, { counted_cash_cents: 1 }, 'k')).rejects.toMatchObject({
      kind: 'contract',
    })
  })
})
