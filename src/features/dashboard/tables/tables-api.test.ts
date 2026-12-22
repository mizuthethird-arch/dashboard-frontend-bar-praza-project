// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../../shared/api/errors'
import { json, qrFor, stubTablesApi } from '../../../test/tables-api'
import { createTableQr } from './tables-api'

const PATH = 'POST /api/v1/tables/table-4/qr'

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'bp_csrf=; max-age=0'
})

describe('createTableQr', () => {
  it('creates the code with the CSRF token and answers it', async () => {
    const fetcher = stubTablesApi()

    expect(await createTableQr('table-4')).toEqual(qrFor('4'))
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('/api/v1/tables/table-4/qr')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toMatchObject({ 'X-CSRF-Token': 'test' })
  })

  it('escapes the table id in the address', async () => {
    const path = '/api/v1/tables/..%2Fvenue%3Fx/qr'
    const fetcher = stubTablesApi([], { [`POST ${path}`]: json(qrFor('4'), 201) })

    await createTableQr('../venue?x')

    expect(fetcher.mock.calls[0][0]).toBe(path)
  })

  it.each(['table_id', 'table_label', 'token', 'url'])('refuses a body without %s', async (key) => {
    stubTablesApi([], { [PATH]: json({ ...qrFor('4'), [key]: undefined }, 201) })

    await expect(createTableQr('table-4')).rejects.toEqual(new ApiError('contract'))
  })

  it.each([
    ['a number as label', json({ ...qrFor('4'), table_label: 4 }, 201)],
    ['null', json(null, 201)],
    ['a list', json([qrFor('4')], 201)],
    ['broken JSON', () => new Response('{', { status: 201 })],
  ])('refuses %s', async (_case, answer) => {
    stubTablesApi([], { [PATH]: answer })

    await expect(createTableQr('table-4')).rejects.toEqual(new ApiError('contract'))
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'server'],
    [429, 'rate-limited'],
    [503, 'server'],
  ] as const)('turns a %i into a %s error', async (status, kind) => {
    stubTablesApi([], { [PATH]: json({}, status) })

    await expect(createTableQr('table-4')).rejects.toEqual(new ApiError(kind))
  })

  it('turns a dropped connection into a network error', async () => {
    stubTablesApi([], { [PATH]: () => Promise.reject(new TypeError('down')) })

    await expect(createTableQr('table-4')).rejects.toEqual(new ApiError('network'))
  })
})
