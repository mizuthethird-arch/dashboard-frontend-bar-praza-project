// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TALLY_URL, WEEK, WEEK_URL, stubReportsApi } from '../../../test/reports-api'
import { loadWeek, saveTally } from './tally-api'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadWeek', () => {
  it('reads the 7 days that end today, newest first', async () => {
    stubReportsApi()
    const week = await loadWeek('2026-12-09')
    expect(week.map((row) => row.businessDate)).toEqual([
      '2026-12-09',
      '2026-12-08',
      '2026-12-07',
      '2026-12-06',
      '2026-12-05',
      '2026-12-04',
      '2026-12-03',
    ])
    expect(week[1]).toEqual({ businessDate: '2026-12-08', app: 36, whatsapp: 4 })
    expect(week[0]?.whatsapp).toBeNull()
  })

  it('fails with forbidden on 403 and contract on a wrong body', async () => {
    stubReportsApi({ [WEEK_URL]: () => new Response(null, { status: 403 }) })
    await expect(loadWeek('2026-12-09')).rejects.toMatchObject({ kind: 'forbidden' })
    stubReportsApi({ [WEEK_URL]: () => Response.json({ ...WEEK, days: [{ app: 'x' }] }) })
    await expect(loadWeek('2026-12-09')).rejects.toMatchObject({ kind: 'contract' })
  })

  it.each([
    [null],
    [{ days: 'x' }],
    [{ days: [null] }],
    [{ days: [{ business_date: 1, app: 1, whatsapp: null }] }],
    [{ days: [{ business_date: '2026-12-09', app: 1, whatsapp: '3' }] }],
  ])('fails with contract on %j', async (body) => {
    stubReportsApi({ [WEEK_URL]: () => Response.json(body) })
    await expect(loadWeek('2026-12-09')).rejects.toMatchObject({ kind: 'contract' })
  })

  it('fails with network when the request does not reach the API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadWeek('2026-12-09')).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('saveTally', () => {
  it('puts the WhatsApp count of a day', async () => {
    const fetcher = stubReportsApi()
    await saveTally('2026-12-08', 6)
    const put = fetcher.mock.calls.find(([url]) => url === TALLY_URL)
    expect(put?.[1]?.method).toBe('PUT')
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({
      business_date: '2026-12-08',
      channel: 'whatsapp',
      count: 6,
    })
  })

  it('fails with network when the save does not reach the API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(saveTally('2026-12-08', 6)).rejects.toMatchObject({ kind: 'network' })
  })

  it('fails with the error of the status', async () => {
    stubReportsApi({ [TALLY_URL]: () => new Response(null, { status: 422 }) })
    await expect(saveTally('2026-12-08', 6)).rejects.toBeInstanceOf(Error)
  })
})
