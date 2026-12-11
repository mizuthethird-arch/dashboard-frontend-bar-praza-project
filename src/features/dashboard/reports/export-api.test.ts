// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EXPORT_URL, READY, stubReportsApi } from '../../../test/reports-api'
import { requestExport } from './export-api'

afterEach(() => {
  vi.unstubAllGlobals()
})

const PERIOD = { from: '2026-12-01', to: '2026-12-09' }

describe('requestExport', () => {
  it('posts the report kind and period and returns the download link', async () => {
    const fetcher = stubReportsApi()
    expect(await requestExport('orders', PERIOD)).toEqual({ url: READY.url })
    const call = fetcher.mock.calls.find(([url]) => url === EXPORT_URL)
    expect(call?.[1]?.method).toBe('POST')
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ kind: 'orders', ...PERIOD })
  })

  it.each([
    [() => new Response(null, { status: 403 }), 'forbidden'],
    [() => new Response(null, { status: 503 }), 'server'],
    [() => Response.json({ id: 'x' }, { status: 201 }), 'contract'],
  ])('fails on a refused or wrong answer', async (answer, kind) => {
    stubReportsApi({ [EXPORT_URL]: answer })
    await expect(requestExport('orders', PERIOD)).rejects.toMatchObject({ kind })
  })

  it('fails with network when the request does not reach the API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(requestExport('orders', PERIOD)).rejects.toMatchObject({ kind: 'network' })
  })
})
