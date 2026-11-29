// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useTeam } from './use-team'
import type { Member, Role } from './team'

const PERSON_ID = '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f'
const OTHER_ID = '0b9d6f3a-2c1e-4f5a-8b7c-9d0e1f2a3b4c'
const FLOOR_ROLE_ID = '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f'

const ROLE: Role = { id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra' }
const ROLE_ROW = { ...ROLE, is_system: true, permissions: [] }

function row(id: string, name: string) {
  return {
    id,
    display_name: name,
    email: `${name.split(' ')[0].toLowerCase()}@correo.example`,
    role: { id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra' },
    is_active: true,
    has_pin: true,
    pin_locked: false,
    last_access_at: null,
  }
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

// A call whose answer the test releases by hand, so it can finish after a newer one.
function deferred<T>() {
  let release!: (value: T) => void
  const promise = new Promise<T>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

// Answers the team lists with whatever the test gives for each load, in order.
function stubLists(answers: Array<() => Promise<Response>>) {
  let next = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path.endsWith('/auth/csrf')) return new Response(null, { status: 204 })
      if (path === '/api/v1/roles') return json(200, { roles: [ROLE_ROW], permissions: [] })
      const answer = answers[Math.min(next, answers.length - 1)]
      next += 1
      return answer()
    }),
  )
}

const peopleAnswer = (people: unknown[]) => async () => json(200, { staff: people })

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the team as the page draws it', () => {
  it('starts loading, then holds the people, the roles and the time of the answer', async () => {
    stubLists([peopleAnswer([row(PERSON_ID, 'Antía Varela')])])

    const { result } = renderHook(() => useTeam())
    expect(result.current.listing).toEqual({ status: 'loading' })

    await settle()

    expect(result.current.listing.status).toBe('ready')
    if (result.current.listing.status !== 'ready') return
    expect(result.current.listing.members.map((member: Member) => member.name)).toEqual([
      'Antía Varela',
    ])
    expect(result.current.listing.roles).toEqual([ROLE])
    expect(result.current.listing.at).toBeInstanceOf(Date)
  })

  it('holds the failure of the load, with its error', async () => {
    stubLists([async () => json(403, { error: {} })])

    const { result } = renderHook(() => useTeam())
    await settle()

    expect(result.current.listing).toMatchObject({
      status: 'failed',
      error: { kind: 'forbidden' },
    })
  })

  it('asks again on reload and shows the new answer', async () => {
    stubLists([
      peopleAnswer([row(PERSON_ID, 'Antía Varela')]),
      peopleAnswer([row(PERSON_ID, 'Antía Varela'), row(OTHER_ID, 'Iago Lema')]),
    ])

    const { result } = renderHook(() => useTeam())
    await settle()
    act(() => result.current.reload())
    await settle()

    expect(
      result.current.listing.status === 'ready' && result.current.listing.members,
    ).toHaveLength(2)
  })

  it('ignores an older answer that arrives after a newer load has started', async () => {
    const older = deferred<Response>()
    stubLists([() => older.promise, peopleAnswer([row(OTHER_ID, 'Iago Lema')])])

    const { result } = renderHook(() => useTeam())
    act(() => result.current.reload())
    await settle()
    await act(async () => {
      older.release(json(200, { staff: [row(PERSON_ID, 'Antía Varela')] }))
    })
    await settle()

    expect(
      result.current.listing.status === 'ready' && result.current.listing.members[0]?.name,
    ).toBe('Iago Lema')
  })

  it('replaces one person in place when the API has changed them', async () => {
    stubLists([peopleAnswer([row(PERSON_ID, 'Antía Varela'), row(OTHER_ID, 'Iago Lema')])])

    const { result } = renderHook(() => useTeam())
    await settle()
    const changed: Member = {
      id: OTHER_ID,
      name: 'Iago Lema',
      email: 'iago@correo.example',
      role: { id: FLOOR_ROLE_ID, key: 'kitchen', name: 'Cocina' },
      active: false,
      hasPin: true,
      pinLocked: false,
      lastAccessAt: null,
    }
    act(() => result.current.replace(changed))

    expect(
      result.current.listing.status === 'ready' &&
        result.current.listing.members.map((member) => [member.id, member.active]),
    ).toEqual([
      [PERSON_ID, true],
      [OTHER_ID, false],
    ])
  })

  it('drops a person the API has just removed, before the next load', async () => {
    stubLists([peopleAnswer([row(PERSON_ID, 'Antía Varela'), row(OTHER_ID, 'Iago Lema')])])

    const { result } = renderHook(() => useTeam())
    await settle()
    act(() => result.current.forget(OTHER_ID))

    expect(
      result.current.listing.status === 'ready' &&
        result.current.listing.members.map((member) => member.id),
    ).toEqual([PERSON_ID])
  })

  it('leaves a failed list as it is when a person is replaced or forgotten', async () => {
    stubLists([async () => json(500)])

    const { result } = renderHook(() => useTeam())
    await settle()
    act(() => result.current.forget(OTHER_ID))
    act(() =>
      result.current.replace({
        id: OTHER_ID,
        name: 'Iago Lema',
        email: 'iago@correo.example',
        role: ROLE,
        active: true,
        hasPin: true,
        pinLocked: false,
        lastAccessAt: null,
      }),
    )

    expect(result.current.listing.status).toBe('failed')
  })
})
