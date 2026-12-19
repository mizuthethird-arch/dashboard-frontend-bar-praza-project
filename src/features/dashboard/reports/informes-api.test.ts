// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import {
  DAYS,
  HOURS,
  PREVIOUS_DAYS,
  PREVIOUS_SUMMARY,
  PRODUCTS,
  stubInformesApi,
  SUMMARY,
} from '../../../test/informes-api'
import { loadReport } from './informes-api'

afterEach(() => vi.unstubAllGlobals())

const PERIOD = { from: '2026-11-15', to: '2026-11-21' }
const PREVIOUS = { from: '2026-11-08', to: '2026-11-14' }
const failure = (status: number) => () => new Response(null, { status })
const CURRENT_SUMMARY = '/api/v1/reports/summary?from=2026-11-15&to=2026-11-21'

describe('loadReport', () => {
  it('loads the period, the one before it, the top products and the hours', async () => {
    stubInformesApi()
    expect(await loadReport(PERIOD, PREVIOUS)).toEqual({
      summary: SUMMARY,
      previousSummary: PREVIOUS_SUMMARY,
      days: DAYS.days,
      previousDays: PREVIOUS_DAYS.days,
      products: PRODUCTS.products,
      hours: HOURS.hours,
    })
  })

  it('raises the error of a refused report', async () => {
    stubInformesApi({ [CURRENT_SUMMARY]: failure(403) })
    await expect(loadReport(PERIOD, PREVIOUS)).rejects.toMatchObject({ kind: 'forbidden' })
    stubInformesApi({ [CURRENT_SUMMARY]: failure(401) })
    await expect(loadReport(PERIOD, PREVIOUS)).rejects.toMatchObject({ kind: 'unauthorized' })
    stubInformesApi({ [CURRENT_SUMMARY]: failure(500) })
    await expect(loadReport(PERIOD, PREVIOUS)).rejects.toMatchObject({ kind: 'server' })
  })

  it('raises a network error when there is no answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadReport(PERIOD, PREVIOUS)).rejects.toMatchObject({ kind: 'network' })
  })

  it('refuses answers that do not match the contract', async () => {
    const bad = [
      [CURRENT_SUMMARY, json({ orders: 'many' })],
      [
        '/api/v1/reports/orders-by-day?from=2026-11-15&to=2026-11-21',
        json({ days: [{ total: 1 }] }),
      ],
      ['/api/v1/reports/orders-by-day?from=2026-11-15&to=2026-11-21', json({})],
      [
        '/api/v1/reports/top-products?from=2026-11-15&to=2026-11-21',
        json({ products: [{ qty: 1 }] }),
      ],
      ['/api/v1/reports/peak-hours?from=2026-11-15&to=2026-11-21', json({ hours: [{ hour: 1 }] })],
      ['/api/v1/reports/peak-hours?from=2026-11-15&to=2026-11-21', () => new Response('null')],
    ] as const
    for (const [url, answer] of bad) {
      stubInformesApi({ [url]: answer })
      await expect(loadReport(PERIOD, PREVIOUS)).rejects.toMatchObject({ kind: 'contract' })
    }
  })

  it('refuses an answer that is not JSON', async () => {
    stubInformesApi({ [CURRENT_SUMMARY]: () => new Response('<html>') })
    await expect(loadReport(PERIOD, PREVIOUS)).rejects.toMatchObject({ kind: 'contract' })
  })
})
