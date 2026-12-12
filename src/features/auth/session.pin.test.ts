// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requireSession } from './session'
import { LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const profile = (hasPin?: boolean) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role: 'owner' },
  staff_id: 's1',
  display_name: 'Ana Ruiz',
  role: 'owner',
  role_name: 'Propietaria',
  permissions: [],
  ...(hasPin === undefined ? {} : { has_pin: hasPin }),
})

// Where the guard sends a request to the given address, or null when it lets it through.
async function guardAt(path: string) {
  try {
    await requireSession({ request: new Request(`http://localhost${path}`) } as never)
  } catch (thrown) {
    return (thrown as Response).headers.get('Location')
  }
  return null
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the guard and the PIN', () => {
  it('sends a signed-in visitor who has no PIN to the PIN screen first', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, profile(false))),
    )

    expect(await guardAt('/dashboard')).toBe(PIN_NEW_ROUTE)
  })

  it('lets a visitor with a PIN through to the panel', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, profile(true))),
    )

    expect(await guardAt('/dashboard')).toBeNull()
  })

  it('lets a visitor through when /me does not say whether there is a PIN', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, profile())),
    )

    expect(await guardAt('/dashboard')).toBeNull()
  })

  it('does not redirect the PIN screen to itself', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, profile(false))),
    )

    expect(await guardAt(PIN_NEW_ROUTE)).toBeNull()
  })

  it('a signed-out visitor still goes to the sign-in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401)),
    )

    expect(await guardAt('/dashboard')).toBe(LOGIN_ROUTE)
  })
})
