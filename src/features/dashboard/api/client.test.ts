// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, createDashboardApi } from './client'

const REPORT = {
  business_date: '2026-10-19',
  orders: { total: 0, new: 0, in_progress: 0, ready: 0, collected: 0, cancelled: 0 },
  app_sales_cents: 0,
  revenue_cents: 0,
  average_ticket_cents: 0,
  app_vs_whatsapp: { status: 'pending', days_counted: 0, days_required: 7, app_pct: null },
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function stubFetch(answer: () => Response | Promise<Response>) {
  const fetchMock = vi.fn(async () => answer())
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  document.cookie = 'bp_csrf=test-csrf; path=/'
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the live dashboard client', () => {
  it('reads the reports from the reports endpoint with the session cookies', async () => {
    const fetchMock = stubFetch(() => json(REPORT))

    const report = await createDashboardApi('live').today()

    expect(report.businessDate).toBe('2026-10-19')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/reports/today')
    expect(init.credentials).toBe('include')
  })

  it('reads five of the day orders by default and the asked number for the Pedidos page', async () => {
    const fetchMock = stubFetch(() => json({ data: [], next_cursor: null }))

    await createDashboardApi('live').orders()
    await createDashboardApi('live').orders(50)

    const urls = fetchMock.mock.calls.map((call) => (call as unknown as [string])[0])
    expect(urls).toEqual([
      '/api/v1/orders?period=today&limit=5',
      '/api/v1/orders?period=today&limit=50',
    ])
  })

  it('sends the pause duration as the body of the pause call and returns the new status', async () => {
    const fetchMock = stubFetch(() =>
      json({
        accepting_orders: false,
        paused: true,
        pause: { until: null, reason: null, by: null },
        open_now: true,
        closes_at: null,
        demo_mode: false,
      }),
    )

    const status = await createDashboardApi('live').pause('30m')

    expect(status.paused).toBe(true)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/venue/pause')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ duration: '30m' })
  })

  it('resumes with DELETE on the pause endpoint', async () => {
    const fetchMock = stubFetch(() =>
      json({
        accepting_orders: true,
        paused: false,
        pause: null,
        open_now: true,
        closes_at: null,
        demo_mode: false,
      }),
    )

    await createDashboardApi('live').resume()

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/venue/pause')
    expect(init.method).toBe('DELETE')
  })

  it('sends the availability as the body of the PATCH call', async () => {
    const fetchMock = stubFetch(() => new Response(null, { status: 204 }))

    await createDashboardApi('live').setAvailability('p-5', false)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/products/p-5/availability')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ is_available: false })
  })

  it('sorts a refused answer into a kind the page can show', async () => {
    const cases: [Response | 'throw', ApiError['kind']][] = [
      [new Response(null, { status: 401 }), 'unauthorized'],
      [new Response(null, { status: 403 }), 'forbidden'],
      [new Response(null, { status: 500 }), 'server'],
      [new Response(null, { status: 422 }), 'server'],
      ['throw', 'network'],
    ]
    for (const [answer, kind] of cases) {
      stubFetch(() => {
        if (answer === 'throw') throw new TypeError('Failed to fetch')
        return answer
      })
      await expect(createDashboardApi('live').today()).rejects.toMatchObject({ kind })
    }
  })

  it('treats a 200 with a body the page does not understand as a contract error', async () => {
    stubFetch(() => json({ nope: true }))

    await expect(createDashboardApi('live').today()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('treats a 200 with no JSON body as a contract error', async () => {
    stubFetch(() => new Response('<html>', { status: 200 }))

    await expect(createDashboardApi('live').venueStatus()).rejects.toMatchObject({
      kind: 'contract',
    })
  })

  it('never shows the server text in the error', async () => {
    stubFetch(() => json({ error: { message: 'stack trace: db password=secret' } }, 500))

    const error = await createDashboardApi('live')
      .today()
      .catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(String((error as Error).message)).not.toContain('secret')
  })
})
