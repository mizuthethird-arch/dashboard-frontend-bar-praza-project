// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { meBody } from '../test/me-body'
import { guardRoute } from './route-guard'
import { LOGIN_ROUTE, PIN_NEW_ROUTE, STOCK_ROUTE } from '../features/auth/routes'

afterEach(() => vi.unstubAllGlobals())

function stubMe(status: number, body?: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      body === undefined ? new Response(null, { status }) : Response.json(body, { status }),
    ),
  )
}

const at = (path: string) => ({ request: new Request(`https://bp.localhost${path}`) })

async function outcome(path: string) {
  try {
    return await guardRoute(at(path))
  } catch (thrown) {
    return { redirect: (thrown as Response).headers.get('Location') }
  }
}

describe('guardRoute', () => {
  it('lets a visitor with the permission open the page', async () => {
    stubMe(200, meBody({ permissions: ['stock.manage'] }))
    expect(await outcome(STOCK_ROUTE)).toEqual({ allowed: true })
  })

  it('marks the page refused when the visitor lacks the permission', async () => {
    stubMe(200, meBody({ permissions: ['orders.view'] }))
    expect(await outcome(STOCK_ROUTE)).toEqual({ allowed: false })
  })

  it('refuses when /me sends no permission list, or a list that is not text', async () => {
    stubMe(200, meBody({ permissions: undefined }))
    expect(await outcome(STOCK_ROUTE)).toEqual({ allowed: false })
    stubMe(200, meBody({ permissions: 'stock.manage' }))
    expect(await outcome(STOCK_ROUTE)).toEqual({ allowed: false })
    stubMe(200, meBody({ permissions: [42, { key: 'stock.manage' }] }))
    expect(await outcome(STOCK_ROUTE)).toEqual({ allowed: false })
  })

  it('refuses when the /me body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 200 })),
    )
    expect(await outcome(STOCK_ROUTE)).toEqual({ allowed: false })
  })

  it('still sends a signed-out visitor to the login page', async () => {
    stubMe(401)
    expect(await outcome(STOCK_ROUTE)).toEqual({ redirect: LOGIN_ROUTE })
  })

  it('still sends a visitor without a PIN to set one first', async () => {
    stubMe(200, meBody({ has_pin: false, permissions: ['stock.manage'] }))
    expect(await outcome(STOCK_ROUTE)).toEqual({ redirect: PIN_NEW_ROUTE })
  })

  it('reads /me once per navigation', async () => {
    stubMe(200, meBody({ permissions: ['stock.manage'] }))
    await outcome(STOCK_ROUTE)
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1)
  })
})
