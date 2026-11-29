// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useRoles } from './use-roles'
import type { RoleEntry } from './roles'

const FLOOR_ID = '5b1c2d3e-0000-4000-8000-00000000000a'
const KITCHEN_ID = '5b1c2d3e-0000-4000-8000-00000000000b'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

function roleRow(id: string, name: string, permissions: string[] = []) {
  return { id, key: name.toLowerCase(), name, is_system: true, permissions }
}

// A call whose answer the test releases by hand, so it can finish after a newer one.
function deferred<T>() {
  let release!: (value: T) => void
  const promise = new Promise<T>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

// Answers each roles load with the next answer the test gives, in order.
function stubLoads(answers: Array<() => Promise<Response>>) {
  let next = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path.endsWith('/auth/csrf')) return new Response(null, { status: 204 })
      const answer = answers[Math.min(next, answers.length - 1)]
      next += 1
      return answer()
    }),
  )
  return () => next
}

const listAnswer = (roles: unknown[]) => async () => json(200, { roles, permissions: [] })

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the roles the page draws', () => {
  it('starts loading and then holds the roles and the catalogue', async () => {
    stubLoads([listAnswer([roleRow(FLOOR_ID, 'Sala', ['orders.view'])])])
    const { result } = renderHook(() => useRoles())

    expect(result.current.listing.status).toBe('loading')
    await settle()

    expect(result.current.listing).toMatchObject({
      status: 'ready',
      roles: [{ id: FLOOR_ID, name: 'Sala', permissions: ['orders.view'] }],
      permissions: [],
    })
  })

  it('holds the failure when the load is refused', async () => {
    stubLoads([async () => json(403, { error: { code: 'x', message: 'x' } })])
    const { result } = renderHook(() => useRoles())
    await settle()

    expect(result.current.listing).toMatchObject({
      status: 'failed',
      error: { kind: 'forbidden' },
    })
  })

  it('loads the roles again when asked', async () => {
    const loads = stubLoads([
      listAnswer([roleRow(FLOOR_ID, 'Sala')]),
      listAnswer([roleRow(FLOOR_ID, 'Sala'), roleRow(KITCHEN_ID, 'Cocina')]),
    ])
    const { result } = renderHook(() => useRoles())
    await settle()

    act(() => result.current.reload())
    await settle()

    expect(loads()).toBe(2)
    expect(result.current.listing).toMatchObject({ status: 'ready', roles: [{}, {}] })
  })

  it('replaces a role with the answer of a save and keeps the others', async () => {
    stubLoads([listAnswer([roleRow(FLOOR_ID, 'Sala'), roleRow(KITCHEN_ID, 'Cocina')])])
    const { result } = renderHook(() => useRoles())
    await settle()
    const saved: RoleEntry = {
      id: FLOOR_ID,
      key: 'sala',
      name: 'Sala',
      system: true,
      permissions: ['orders.cancel'],
    }

    act(() => result.current.replace([saved]))

    expect(result.current.listing).toMatchObject({
      status: 'ready',
      roles: [{ id: FLOOR_ID, permissions: ['orders.cancel'] }, { id: KITCHEN_ID }],
    })
  })

  it('keeps the loading state when a role is replaced before the list arrives', () => {
    stubLoads([() => new Promise<Response>(() => {})])
    const { result } = renderHook(() => useRoles())

    act(() =>
      result.current.replace([
        { id: FLOOR_ID, key: 'sala', name: 'Sala', system: true, permissions: [] },
      ]),
    )

    expect(result.current.listing.status).toBe('loading')
  })

  it('ignores an answer that comes after a newer load has started', async () => {
    const older = deferred<Response>()
    stubLoads([() => older.promise, listAnswer([roleRow(KITCHEN_ID, 'Cocina')])])
    const { result } = renderHook(() => useRoles())
    act(() => result.current.reload())
    await settle()

    await act(async () => {
      older.release(json(200, { roles: [roleRow(FLOOR_ID, 'Sala')], permissions: [] }))
    })
    await settle()

    expect(result.current.listing).toMatchObject({ status: 'ready', roles: [{ id: KITCHEN_ID }] })
  })
})
