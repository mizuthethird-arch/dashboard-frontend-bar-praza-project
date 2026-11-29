// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  inviteMember,
  loadTeam,
  MAX_MEMBERS,
  MAX_ROLES,
  removeMember,
  setMemberPin,
  updateMember,
} from './team'

type Call = { method: string; path: string; body?: unknown }
type Answer = (call: Call) => Response | Promise<Response>

// Answers every call the module makes, and records them. The CSRF request is answered here too.
function stubApi(answer: Answer) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      if (path.endsWith('/auth/csrf')) return new Response(null, { status: 204 })
      const call: Call = {
        method: init.method ?? 'GET',
        path,
        body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      }
      calls.push(call)
      return answer(call)
    }),
  )
  return calls
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const STAFF_PATH = '/api/v1/staff'
const ROLES_PATH = '/api/v1/roles'
const PERSON_ID = '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f'
const OTHER_ID = '0b9d6f3a-2c1e-4f5a-8b7c-9d0e1f2a3b4c'
const FLOOR_ROLE_ID = '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f'
const KITCHEN_ROLE_ID = '4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a'

function person(overrides: Record<string, unknown> = {}) {
  return {
    id: PERSON_ID,
    display_name: 'Antía Varela',
    email: 'antia@correo.example',
    role: { id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra' },
    is_active: true,
    has_pin: true,
    pin_locked: false,
    last_access_at: '2026-11-29T19:41:00.000Z',
    ...overrides,
  }
}

function role(overrides: Record<string, unknown> = {}) {
  return {
    id: FLOOR_ROLE_ID,
    key: 'floor',
    name: 'Sala y barra',
    is_system: true,
    permissions: ['orders.view'],
    ...overrides,
  }
}

// The two lists of the page: the people and the roles.
function lists({
  staff = [person()],
  roles = [role()],
}: {
  staff?: unknown[]
  roles?: unknown[]
} = {}): Answer {
  return ({ path }) =>
    path === STAFF_PATH ? json(200, { staff }) : json(200, { roles, permissions: [] })
}

// The failure kind of an outcome, or 'ok'.
const kindOf = (outcome: { ok: true } | { ok: false; error: { kind: string } }) =>
  outcome.ok ? 'ok' : outcome.error.kind

const refusalOf = (outcome: { ok: true } | { ok: false; refusal?: string }) =>
  outcome.ok ? undefined : outcome.refusal

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loading the team', () => {
  it('reads the people and the roles, and names each person by their own fields', async () => {
    const calls = stubApi(lists())

    const outcome = await loadTeam()

    expect(outcome).toEqual({
      ok: true,
      members: [
        {
          id: PERSON_ID,
          name: 'Antía Varela',
          email: 'antia@correo.example',
          role: { id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra' },
          active: true,
          hasPin: true,
          pinLocked: false,
          lastAccessAt: new Date('2026-11-29T19:41:00.000Z'),
        },
      ],
      roles: [{ id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra' }],
    })
    expect(calls.map((call) => `${call.method} ${call.path}`).sort()).toEqual([
      `GET ${ROLES_PATH}`,
      `GET ${STAFF_PATH}`,
    ])
  })

  it('shows a person who has never signed in with no last access', async () => {
    stubApi(lists({ staff: [person({ last_access_at: null, has_pin: false })] }))

    const outcome = await loadTeam()

    expect(outcome.ok && outcome.members[0]).toMatchObject({ lastAccessAt: null, hasPin: false })
  })

  it('lists an empty team as an empty list, not a failure', async () => {
    stubApi(lists({ staff: [] }))

    expect(await loadTeam()).toEqual({
      ok: true,
      members: [],
      roles: [{ id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra' }],
    })
  })

  it.each([
    ['an id that is not a uuid', { id: 'abc' }],
    ['an id that tries a path', { id: '../roles' }],
    ['a blank name', { display_name: '   ' }],
    ['a name over 80 characters', { display_name: 'a'.repeat(81) }],
    ['an email that is not text', { email: 12 }],
    ['no role', { role: null }],
    ['a role id that is not a uuid', { role: { id: 'x', key: 'floor', name: 'Sala' } }],
    ['a role that is text', { role: 'Sala y barra' }],
    ['an active flag that is not a boolean', { is_active: 'yes' }],
    ['a missing PIN flag', { has_pin: undefined }],
    ['a last access that is not a date', { last_access_at: 'ayer' }],
  ])('fails the whole list on a row with %s', async (_label, change) => {
    stubApi(lists({ staff: [person(change)] }))

    expect(kindOf(await loadTeam())).toBe('contract')
  })

  it.each([
    ['permissions that are not a list', { permissions: 'orders.view' }],
    ['a permission that is not text', { permissions: [5] }],
    ['more permissions than the cap', { permissions: Array.from({ length: 201 }, () => 'x') }],
    ['a system flag that is not a boolean', { is_system: 'yes' }],
    ['an empty key', { key: '' }],
    ['a blank name', { name: '   ' }],
  ])('fails the roles on a role with %s', async (_label, change) => {
    stubApi(lists({ roles: [role(change)] }))

    expect(kindOf(await loadTeam())).toBe('contract')
  })

  it('fails the list when a role or a person in it is text, not an object', async () => {
    stubApi(lists({ roles: ['Sala y barra'] }))
    expect(kindOf(await loadTeam())).toBe('contract')

    stubApi(lists({ staff: ['Antía Varela'] }))
    expect(kindOf(await loadTeam())).toBe('contract')
  })

  it('fails the list when the people are not a list', async () => {
    stubApi(({ path }) =>
      path === STAFF_PATH ? json(200, { staff: 'Antía' }) : json(200, { roles: [role()] }),
    )

    expect(kindOf(await loadTeam())).toBe('contract')
  })

  it('fails the list when the answer is not JSON', async () => {
    stubApi(({ path }) =>
      path === STAFF_PATH
        ? new Response('<html>', { status: 200 })
        : json(200, { roles: [role()] }),
    )

    expect(kindOf(await loadTeam())).toBe('contract')
  })

  it('fails the list when two people share one id', async () => {
    stubApi(lists({ staff: [person(), person({ display_name: 'Otra persona' })] }))

    expect(kindOf(await loadTeam())).toBe('contract')
  })

  it('caps the people at the page limit', async () => {
    const many = Array.from({ length: MAX_MEMBERS + 1 }, (_, index) =>
      person({ id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}` }),
    )
    stubApi(lists({ staff: many }))

    expect(kindOf(await loadTeam())).toBe('contract')
  })

  it('caps the roles at the page limit', async () => {
    const many = Array.from({ length: MAX_ROLES + 1 }, (_, index) =>
      role({ id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}` }),
    )
    stubApi(lists({ roles: many }))

    expect(kindOf(await loadTeam())).toBe('contract')
  })

  it('fails the whole load when the roles are refused, even if the people came back', async () => {
    stubApi(({ path }) =>
      path === STAFF_PATH ? json(200, { staff: [person()] }) : json(403, { error: {} }),
    )

    expect(kindOf(await loadTeam())).toBe('forbidden')
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [429, 'rate-limited'],
    [500, 'server'],
  ])('maps a %i answer to %s', async (status, kind) => {
    stubApi(() => json(status, { error: { message: 'texto del servidor' } }))

    const outcome = await loadTeam()

    expect(kindOf(outcome)).toBe(kind)
    expect(outcome.ok ? '' : outcome.error.message).not.toContain('texto del servidor')
  })

  it('reports a connection that was refused as a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    expect(kindOf(await loadTeam())).toBe('network')
  })

  it('reports a timed-out connection as a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('The operation timed out.', 'TimeoutError')
      }),
    )

    expect(kindOf(await loadTeam())).toBe('network')
  })
})

describe('inviting a person', () => {
  const NEW_PERSON = {
    name: '  Lucía Souto  ',
    email: ' lucia.souto@correo.example ',
    roleId: FLOOR_ROLE_ID,
  }

  it('posts the trimmed name and email with the chosen role', async () => {
    const calls = stubApi(() =>
      json(201, { staff_id: OTHER_ID, expires_at: '2026-12-01T21:14:00.000Z' }),
    )

    expect(await inviteMember(NEW_PERSON)).toEqual({ ok: true })
    expect(calls).toContainEqual({
      method: 'POST',
      path: STAFF_PATH,
      body: {
        display_name: 'Lucía Souto',
        email: 'lucia.souto@correo.example',
        role_id: FLOOR_ROLE_ID,
      },
    })
  })

  it('sends a name with markup in it as plain data, unchanged', async () => {
    const calls = stubApi(() =>
      json(201, { staff_id: OTHER_ID, expires_at: '2026-12-01T21:14:00.000Z' }),
    )

    await inviteMember({ ...NEW_PERSON, name: '<img src=x onerror=alert(1)>' })

    expect(calls[0]?.body).toMatchObject({ display_name: '<img src=x onerror=alert(1)>' })
  })

  it.each([
    ['a blank name', { name: '   ' }],
    ['a name over 80 characters', { name: 'a'.repeat(81) }],
    ['an email without @', { email: 'no-es-un-correo' }],
    ['an email with a space inside', { email: 'lucia souto@correo.example' }],
    ['an email over 254 characters', { email: `${'a'.repeat(250)}@x.es` }],
    ['a role id that is not a uuid', { roleId: 'floor' }],
  ])('refuses %s before any call is made', async (_label, change) => {
    const calls = stubApi(() => json(201, {}))

    const outcome = await inviteMember({ ...NEW_PERSON, ...change })

    expect(refusalOf(outcome)).toBe('invalid')
    expect(calls).toEqual([])
  })

  it.each([
    [409, 'already_staff'],
    [422, 'role_not_found'],
    [400, 'invalid'],
  ])('shows the refusal for a %i answer as %s', async (status, refusal) => {
    stubApi(() => json(status, { error: { code: refusal, message: 'texto del servidor' } }))

    expect(refusalOf(await inviteMember(NEW_PERSON))).toBe(refusal)
  })

  it('reports an owner invitation the caller may not make as forbidden', async () => {
    stubApi(() => json(403, { error: { code: 'forbidden' } }))

    expect(kindOf(await inviteMember(NEW_PERSON))).toBe('forbidden')
  })

  it('fails the invitation when the answer is not JSON', async () => {
    stubApi(() => new Response('ok', { status: 201 }))

    expect(kindOf(await inviteMember(NEW_PERSON))).toBe('contract')
  })

  it('fails the invitation when the answer has no valid person id', async () => {
    stubApi(() => json(201, { staff_id: 'nope', expires_at: '2026-12-01T21:14:00.000Z' }))

    expect(kindOf(await inviteMember(NEW_PERSON))).toBe('contract')
  })

  it('fails the invitation when the answer has no valid expiry', async () => {
    stubApi(() => json(201, { staff_id: OTHER_ID, expires_at: 'mañana' }))

    expect(kindOf(await inviteMember(NEW_PERSON))).toBe('contract')
  })

  it('reports a connection that was refused as a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path.endsWith('/auth/csrf')) return new Response(null, { status: 204 })
        throw new TypeError('Failed to fetch')
      }),
    )

    expect(kindOf(await inviteMember(NEW_PERSON))).toBe('network')
  })
})

describe('changing a person', () => {
  it('sends only the role when only the role changes', async () => {
    const calls = stubApi(() =>
      json(200, person({ role: { id: KITCHEN_ROLE_ID, key: 'kitchen', name: 'Cocina' } })),
    )

    await updateMember(PERSON_ID, { roleId: KITCHEN_ROLE_ID })

    expect(calls).toEqual([
      { method: 'PATCH', path: `${STAFF_PATH}/${PERSON_ID}`, body: { role_id: KITCHEN_ROLE_ID } },
    ])
  })

  it('sends only the active flag when only the active flag changes', async () => {
    const calls = stubApi(() => json(200, person({ is_active: false })))

    await updateMember(PERSON_ID, { active: false })

    expect(calls[0]?.body).toEqual({ is_active: false })
  })

  it('sends both when both change, and returns the person as the API now has them', async () => {
    const calls = stubApi(() =>
      json(
        200,
        person({ is_active: false, role: { id: KITCHEN_ROLE_ID, key: 'kitchen', name: 'Cocina' } }),
      ),
    )

    const outcome = await updateMember(PERSON_ID, { roleId: KITCHEN_ROLE_ID, active: false })

    expect(calls[0]?.body).toEqual({ role_id: KITCHEN_ROLE_ID, is_active: false })
    expect(outcome).toMatchObject({
      ok: true,
      member: { id: PERSON_ID, active: false, role: { name: 'Cocina' } },
    })
  })

  it('refuses a role id that is not a uuid before any call', async () => {
    const calls = stubApi(() => json(200, person()))

    expect(refusalOf(await updateMember(PERSON_ID, { roleId: 'floor' }))).toBe('invalid')
    expect(calls).toEqual([])
  })

  it('refuses a change with nothing in it, before any call', async () => {
    const calls = stubApi(() => json(200, person()))

    expect(refusalOf(await updateMember(PERSON_ID, {}))).toBe('invalid')
    expect(calls).toEqual([])
  })

  it.each(['../roles', 'abc', `${PERSON_ID}/pin`])(
    'refuses the id %s before any call',
    async (id) => {
      const calls = stubApi(() => json(200, person()))

      expect(refusalOf(await updateMember(id, { active: true }))).toBe('invalid')
      expect(calls).toEqual([])
    },
  )

  it('shows the last-owner refusal as last_owner', async () => {
    stubApi(() => json(409, { error: { code: 'last_owner', message: 'texto del servidor' } }))

    expect(refusalOf(await updateMember(PERSON_ID, { active: false }))).toBe('last_owner')
  })

  it('shows a role that no longer exists as role_not_found', async () => {
    stubApi(() => json(422, { error: { code: 'role_not_found' } }))

    expect(refusalOf(await updateMember(PERSON_ID, { roleId: KITCHEN_ROLE_ID }))).toBe(
      'role_not_found',
    )
  })

  it('reports a person the API no longer has as a server failure', async () => {
    stubApi(() => json(404, { error: { code: 'staff_not_found' } }))

    expect(kindOf(await updateMember(PERSON_ID, { active: true }))).toBe('server')
  })

  it('fails the change when the answer does not have the person shape', async () => {
    stubApi(() => json(200, { id: 'nope' }))

    expect(kindOf(await updateMember(PERSON_ID, { active: true }))).toBe('contract')
  })

  it('reports a session that ended as unauthorized', async () => {
    stubApi(() => json(401, { error: { code: 'unauthenticated' } }))

    expect(kindOf(await updateMember(PERSON_ID, { active: true }))).toBe('unauthorized')
  })
})

describe('setting a PIN', () => {
  it('puts the four digits to the person PIN route and reports success on 204', async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))

    expect(await setMemberPin(PERSON_ID, '4821')).toEqual({ ok: true })
    expect(calls).toEqual([
      { method: 'PUT', path: `${STAFF_PATH}/${PERSON_ID}/pin`, body: { pin: '4821' } },
    ])
  })

  it.each(['', '123', '12345', '12a4', '1234 ', ' 1234', '٣٣٣٣'])(
    'refuses the PIN %j before any call',
    async (pin) => {
      const calls = stubApi(() => new Response(null, { status: 204 }))

      expect(refusalOf(await setMemberPin(PERSON_ID, pin))).toBe('invalid')
      expect(calls).toEqual([])
    },
  )

  it('keeps only the reason codes that are text when the PIN is weak', async () => {
    stubApi(() => json(422, { error: { code: 'weak_pin', reasons: ['sequential', 5, 'common'] } }))

    const outcome = await setMemberPin(PERSON_ID, '1234')

    expect(outcome).toMatchObject({
      ok: false,
      refusal: 'weak_pin',
      reasons: ['sequential', 'common'],
    })
  })

  it('reports a refused PIN change as forbidden', async () => {
    stubApi(() => json(403, { error: { code: 'forbidden' } }))

    expect(kindOf(await setMemberPin(PERSON_ID, '4821'))).toBe('forbidden')
  })

  it('reports a PIN answer that is neither 204 nor a refusal as a server failure', async () => {
    stubApi(() => json(500))

    expect(kindOf(await setMemberPin(PERSON_ID, '4821'))).toBe('server')
  })

  it('refuses a person id that is not a uuid before any call', async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))

    expect(refusalOf(await setMemberPin('abc', '4821'))).toBe('invalid')
    expect(calls).toEqual([])
  })
})

describe('removing a person', () => {
  it('deletes the person and reports success on 204', async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))

    expect(await removeMember(PERSON_ID)).toEqual({ ok: true })
    expect(calls).toEqual([
      { method: 'DELETE', path: `${STAFF_PATH}/${PERSON_ID}`, body: undefined },
    ])
  })

  it('counts a person already gone as removed', async () => {
    stubApi(() => json(404, { error: { code: 'staff_not_found' } }))

    expect(await removeMember(PERSON_ID)).toEqual({ ok: true })
  })

  it('shows the last-owner refusal when the last owner is removed', async () => {
    stubApi(() => json(409, { error: { code: 'last_owner' } }))

    expect(refusalOf(await removeMember(PERSON_ID))).toBe('last_owner')
  })

  it('reports a failed delete as a server failure', async () => {
    stubApi(() => json(500))

    expect(kindOf(await removeMember(PERSON_ID))).toBe('server')
  })

  it('refuses a person id that is not a uuid before any call', async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))

    expect(refusalOf(await removeMember('../x'))).toBe('invalid')
    expect(calls).toEqual([])
  })
})

describe('when the connection drops during a change', () => {
  // The CSRF request still answers; every call after it fails the way a dropped connection does.
  function stubOffline() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path.endsWith('/auth/csrf')) return new Response(null, { status: 204 })
        throw new TypeError('Failed to fetch')
      }),
    )
  }

  it('reports a dropped role or account change as a network failure', async () => {
    stubOffline()

    expect(kindOf(await updateMember(PERSON_ID, { active: false }))).toBe('network')
  })

  it('reports a dropped PIN change as a network failure', async () => {
    stubOffline()

    expect(kindOf(await setMemberPin(PERSON_ID, '4821'))).toBe('network')
  })

  it('reports a dropped removal as a network failure', async () => {
    stubOffline()

    expect(kindOf(await removeMember(PERSON_ID))).toBe('network')
  })
})
