// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import { listPath, loadCustomer, loadCustomers } from './customers-api'

afterEach(() => vi.unstubAllGlobals())

const answer = (response: () => Response) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => response()),
  )

describe('customers api', () => {
  it('builds the list path with only the filters that are set', () => {
    expect(listPath({ kind: '', q: '  ', cursor: null })).toBe('/customers')
    expect(listPath({ kind: 'account', q: ' 731 ', cursor: 'c' })).toBe(
      '/customers?kind=account&q=731&cursor=c',
    )
  })

  it('refuses a list that does not match the contract', async () => {
    answer(json({ items: [{ id: 1 }] }))
    await expect(loadCustomers({ kind: '', q: '', cursor: null })).rejects.toMatchObject({
      kind: 'contract',
    })
    answer(json(null))
    await expect(loadCustomers({ kind: '', q: '', cursor: null })).rejects.toMatchObject({
      kind: 'contract',
    })
  })

  it('reads a missing next cursor as the last page', async () => {
    answer(json({ items: [] }))
    expect(await loadCustomers({ kind: '', q: '', cursor: null })).toEqual({
      items: [],
      next_cursor: null,
    })
  })

  it('refuses a detail without usual items and maps server failures', async () => {
    answer(json({ id: 'x', kind: 'guest', orders_count: 1, last_order_at: 'now' }))
    await expect(loadCustomer('x')).rejects.toMatchObject({ kind: 'contract' })
    answer(() => new Response(null, { status: 403 }))
    await expect(loadCustomer('x')).rejects.toMatchObject({ kind: 'forbidden' })
  })

  it('reports a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    )
    await expect(loadCustomer('x')).rejects.toMatchObject({ kind: 'network' })
  })
})
