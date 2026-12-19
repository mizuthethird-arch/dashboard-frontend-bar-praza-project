// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import { ACCESS_REQUEST, DONE_REQUEST, stubDataRequestsApi } from '../../../test/data-requests-api'
import { closeDataRequest, loadDataRequests } from './data-requests-api'

afterEach(() => vi.unstubAllGlobals())

const failure = (status: number) => () => new Response(null, { status })

describe('data requests api', () => {
  it('lists every request, or only one status', async () => {
    const fetcher = stubDataRequestsApi({
      'GET /api/v1/data-requests?status=done': json({ requests: [DONE_REQUEST] }),
    })
    expect(await loadDataRequests('')).toHaveLength(3)
    expect(await loadDataRequests('done')).toEqual([DONE_REQUEST])
    expect(fetcher.mock.calls.map(([url]) => url)).toContain('/api/v1/data-requests?status=done')
  })

  it('refuses a body that is not a list of requests', async () => {
    stubDataRequestsApi({ 'GET /api/v1/data-requests': json({ requests: [{ id: 1 }] }) })
    await expect(loadDataRequests('')).rejects.toMatchObject({ kind: 'contract' })
    stubDataRequestsApi({ 'GET /api/v1/data-requests': json({}) })
    await expect(loadDataRequests('')).rejects.toMatchObject({ kind: 'contract' })
  })

  it('raises the error of a refused list', async () => {
    stubDataRequestsApi({ 'GET /api/v1/data-requests': failure(403) })
    await expect(loadDataRequests('')).rejects.toMatchObject({ kind: 'forbidden' })
    stubDataRequestsApi({ 'GET /api/v1/data-requests': failure(401) })
    await expect(loadDataRequests('')).rejects.toMatchObject({ kind: 'unauthorized' })
  })

  it('raises a network error when there is no answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadDataRequests('')).rejects.toMatchObject({ kind: 'network' })
  })

  it('closes a request with a trimmed note', async () => {
    const fetcher = stubDataRequestsApi()
    const result = await closeDataRequest('r1', 'done', '  Enviado por correo  ')
    expect(result).toEqual({ kind: 'done', request: { ...ACCESS_REQUEST, status: 'done' } })
    const call = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      status: 'done',
      note: 'Enviado por correo',
    })
  })

  it('sends no note when it is empty', async () => {
    const fetcher = stubDataRequestsApi()
    await closeDataRequest('r1', 'rejected', '   ')
    const call = fetcher.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ status: 'rejected' })
  })

  it('reports a conflict or a missing request as a conflict', async () => {
    stubDataRequestsApi({ 'PATCH /api/v1/data-requests/r1': failure(409) })
    expect(await closeDataRequest('r1', 'done', '')).toEqual({ kind: 'conflict' })
    stubDataRequestsApi({ 'PATCH /api/v1/data-requests/r1': failure(404) })
    expect(await closeDataRequest('r1', 'done', '')).toEqual({ kind: 'conflict' })
  })

  it('raises the other errors and a bad body', async () => {
    stubDataRequestsApi({ 'PATCH /api/v1/data-requests/r1': failure(403) })
    await expect(closeDataRequest('r1', 'done', '')).rejects.toMatchObject({ kind: 'forbidden' })
    stubDataRequestsApi({ 'PATCH /api/v1/data-requests/r1': json({ nope: true }) })
    await expect(closeDataRequest('r1', 'done', '')).rejects.toMatchObject({ kind: 'contract' })
  })

  it('refuses an answer that is not JSON', async () => {
    stubDataRequestsApi({
      'GET /api/v1/data-requests': () => new Response('<html>', { status: 200 }),
      'PATCH /api/v1/data-requests/r1': () => new Response('<html>', { status: 200 }),
    })
    await expect(loadDataRequests('')).rejects.toMatchObject({ kind: 'contract' })
    await expect(closeDataRequest('r1', 'done', '')).rejects.toMatchObject({ kind: 'contract' })
  })
})
