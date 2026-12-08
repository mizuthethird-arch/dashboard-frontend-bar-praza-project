// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadRoles, MAX_SAVED_PERMISSIONS, saveRolePermissions, saveRoles } from './roles'
import { MAX_ROLES } from '../team/team'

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

const ROLES_PATH = '/api/v1/roles'
const ROLE_ID = '5b1c2d3e-0000-4000-8000-00000000000a'
const OTHER_ROLE_ID = '5b1c2d3e-0000-4000-8000-00000000000b'
const PERMISSION = {
  key: 'orders.view',
  label: 'Ver pedidos',
  group: 'Orders',
  owner_locked: false,
}

// A uuid for the n-th row of a long list, so no two rows share an id.
const uuidOf = (n: number) => `6e5d0000-0000-4000-8000-${String(n).padStart(12, '0')}`

function roleRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ROLE_ID,
    key: 'floor',
    name: 'Sala y barra',
    is_system: true,
    permissions: ['orders.view'],
    ...overrides,
  }
}

function listAnswer(roles: unknown[], permissions: unknown[] = [PERMISSION]) {
  return json(200, { roles, permissions })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loading the roles', () => {
  it('reads the roles with their permissions and the permission catalogue', async () => {
    const calls = stubApi(() => listAnswer([roleRow()]))

    const outcome = await loadRoles()

    expect(calls).toEqual([{ method: 'GET', path: ROLES_PATH, body: undefined }])
    expect(outcome).toEqual({
      ok: true,
      roles: [
        {
          id: ROLE_ID,
          key: 'floor',
          name: 'Sala y barra',
          system: true,
          permissions: ['orders.view'],
        },
      ],
      permissions: [
        { key: 'orders.view', label: 'Ver pedidos', group: 'Orders', ownerLocked: false },
      ],
    })
  })

  it('fails with a contract error when a role has an id that is not a uuid', async () => {
    stubApi(() => listAnswer([roleRow({ id: 'not-a-uuid' })]))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it.each([
    ['a blank name', { name: '  ' }],
    ['a name that is not text', { name: 4 }],
    ['a system flag that is not a boolean', { is_system: 'yes' }],
    ['a key that is empty', { key: '' }],
    ['a permission that is not a key', { permissions: [''] }],
    ['a permission key over the length cap', { permissions: ['x'.repeat(65)] }],
    ['a permission list that is not a list', { permissions: 'orders.view' }],
  ])('fails with a contract error for a role with %s', async (_, overrides) => {
    stubApi(() => listAnswer([roleRow(overrides)]))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it('fails with a contract error when the answer has no list of roles or no catalogue', async () => {
    stubApi(() => json(200, { roles: 'floor', permissions: [] }))
    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })

    stubApi(() => json(200, { roles: [], permissions: {} }))
    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it('fails with a contract error when the answer is not an object', async () => {
    stubApi(() => json(200, ['roles']))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it('fails with a contract error when a role in the list is not an object', async () => {
    stubApi(() => listAnswer(['floor']))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it('fails with a contract error when a catalogue row is not an object', async () => {
    stubApi(() => listAnswer([roleRow()], ['orders.view']))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it('fails with a contract error when there are more roles than the page draws', async () => {
    const roles = Array.from({ length: MAX_ROLES + 1 }, (_, index) =>
      roleRow({ id: uuidOf(index + 1) }),
    )
    stubApi(() => listAnswer(roles))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it('fails with a contract error when two roles share an id', async () => {
    stubApi(() => listAnswer([roleRow(), roleRow({ name: 'Cocina' })]))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it.each([
    ['a blank label', { label: ' ' }],
    ['a label that is not text', { label: 12 }],
    ['a label over the length cap', { label: 'x'.repeat(121) }],
    ['a group that is empty', { group: '' }],
    ['a key that is empty', { key: '' }],
    ['an owner flag that is not a boolean', { owner_locked: 'yes' }],
  ])('fails with a contract error for a catalogue row with %s', async (_, overrides) => {
    stubApi(() => listAnswer([roleRow()], [{ ...PERMISSION, ...overrides }]))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it('fails with a contract error when two catalogue rows share a key', async () => {
    stubApi(() => listAnswer([roleRow()], [PERMISSION, { ...PERMISSION, label: 'Otra' }]))

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [429, 'rate-limited'],
    [500, 'server'],
  ])('fails with the kind of a %s answer', async (status, kind) => {
    stubApi(() => json(status, { error: { code: 'x', message: 'Texto del servidor' } }))

    const outcome = await loadRoles()

    expect(outcome).toMatchObject({ ok: false, error: { kind } })
    expect(outcome.ok === false && outcome.error.message).not.toContain('Texto del servidor')
  })

  it('fails with a network error when the call does not reach the server', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline')
      }),
    )

    expect(await loadRoles()).toMatchObject({ ok: false, error: { kind: 'network' } })
  })
})

describe('saving the permissions of one role', () => {
  it('sends the whole list once and answers with the role as the API now has it', async () => {
    const calls = stubApi(() =>
      json(200, roleRow({ permissions: ['orders.view', 'catalog.manage'] })),
    )

    const outcome = await saveRolePermissions(ROLE_ID, ['orders.view', 'catalog.manage'], 'proof')

    expect(calls).toEqual([
      {
        method: 'PUT',
        path: `${ROLES_PATH}/${ROLE_ID}/permissions`,
        body: { permissions: ['orders.view', 'catalog.manage'] },
      },
    ])
    expect(outcome).toEqual({
      ok: true,
      role: {
        id: ROLE_ID,
        key: 'floor',
        name: 'Sala y barra',
        system: true,
        permissions: ['orders.view', 'catalog.manage'],
      },
    })
  })

  it('refuses an id that is not a uuid without calling the API', async () => {
    const calls = stubApi(() => json(200, roleRow()))

    expect(await saveRolePermissions('../roles', [], 'proof')).toMatchObject({
      ok: false,
      refusal: 'invalid',
    })
    expect(calls).toHaveLength(0)
  })

  it.each([
    [
      'more keys than the cap',
      Array.from({ length: MAX_SAVED_PERMISSIONS + 1 }, (_, i) => `k${i}`),
    ],
    ['an empty key', ['']],
    ['a key over the length cap', ['x'.repeat(65)]],
  ])('refuses a list with %s without calling the API', async (_, permissions) => {
    const calls = stubApi(() => json(200, roleRow()))

    expect(await saveRolePermissions(ROLE_ID, permissions, 'proof')).toMatchObject({
      ok: false,
      refusal: 'invalid',
    })
    expect(calls).toHaveLength(0)
  })

  it('answers the owner-locked refusal with its own kind and fixed copy', async () => {
    stubApi(() =>
      json(422, {
        error: { code: 'owner_locked_permission', message: 'Texto interno del servidor' },
      }),
    )

    const outcome = await saveRolePermissions(ROLE_ID, ['orders.view'], 'proof')

    expect(outcome).toMatchObject({ ok: false, refusal: 'owner_locked' })
    expect(outcome.ok === false && outcome.error.kind).toBe('server')
    expect(outcome.ok === false && outcome.error.message).not.toContain('Texto interno')
  })

  it.each([
    [422, 'unknown_permission', 'unknown_permission'],
    [404, 'role_not_found', 'role_not_found'],
    [400, 'validation_error', 'invalid'],
  ])('answers a %s with code %s as the %s refusal', async (status, code, refusal) => {
    stubApi(() => json(status, { error: { code, message: 'x' } }))

    expect(await saveRolePermissions(ROLE_ID, ['orders.view'], 'proof')).toMatchObject({
      ok: false,
      refusal,
    })
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [429, 'rate-limited'],
    [500, 'server'],
    [422, 'server'],
  ])('answers a %s without a known refusal code by its kind', async (status, kind) => {
    stubApi(() => json(status, { error: { code: 'other', message: 'x' } }))

    const outcome = await saveRolePermissions(ROLE_ID, ['orders.view'], 'proof')

    expect(outcome).toMatchObject({ ok: false, error: { kind } })
    expect(outcome.ok === false && outcome.refusal).toBeUndefined()
  })

  it('fails with a contract error when the saved role is malformed', async () => {
    stubApi(() => json(200, { id: ROLE_ID }))

    expect(await saveRolePermissions(ROLE_ID, ['orders.view'], 'proof')).toMatchObject({
      ok: false,
      error: { kind: 'contract' },
    })
  })

  it('fails with a network error when the call does not reach the server', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path.endsWith('/auth/csrf')) return new Response(null, { status: 204 })
        throw new TypeError('offline')
      }),
    )

    expect(await saveRolePermissions(ROLE_ID, ['orders.view'], 'proof')).toMatchObject({
      ok: false,
      error: { kind: 'network' },
    })
  })
})

describe('saving several roles', () => {
  it('saves each role in order and returns them all', async () => {
    const calls = stubApi((call) => json(200, roleRow({ id: call.path.split('/')[4] })))

    const outcome = await saveRoles(
      [
        { id: ROLE_ID, permissions: ['orders.view'] },
        { id: OTHER_ROLE_ID, permissions: [] },
      ],
      'proof',
    )

    expect(calls.map((call) => call.path)).toEqual([
      `${ROLES_PATH}/${ROLE_ID}/permissions`,
      `${ROLES_PATH}/${OTHER_ROLE_ID}/permissions`,
    ])
    expect(outcome.failure).toBeUndefined()
    expect(outcome.saved.map((role) => role.id)).toEqual([ROLE_ID, OTHER_ROLE_ID])
  })

  it('stops at the first refusal and keeps the roles saved before it', async () => {
    const calls = stubApi((call) => {
      if (call.path.includes(OTHER_ROLE_ID)) {
        return json(422, { error: { code: 'owner_locked_permission', message: 'x' } })
      }
      return json(200, roleRow())
    })

    const outcome = await saveRoles(
      [
        { id: ROLE_ID, permissions: ['orders.view'] },
        { id: OTHER_ROLE_ID, permissions: [] },
        { id: uuidOf(9), permissions: [] },
      ],
      'proof',
    )

    expect(calls).toHaveLength(2)
    expect(outcome.saved).toHaveLength(1)
    expect(outcome.failure).toMatchObject({ ok: false, refusal: 'owner_locked' })
  })

  it('calls nothing and reports no failure when there is nothing to save', async () => {
    const calls = stubApi(() => json(200, roleRow()))

    expect(await saveRoles([], 'proof')).toEqual({ saved: [] })
    expect(calls).toHaveLength(0)
  })
})
