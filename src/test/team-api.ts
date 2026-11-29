import { vi } from 'vitest'

// Stands in for the staff endpoints the team page calls. It keeps the people in memory, so a
// change made by one call shows in the next list, the way the API would.

export const OWNER_ROLE_ID = '1a2b3c4d-0000-4000-8000-000000000001'
export const FLOOR_ROLE_ID = '1a2b3c4d-0000-4000-8000-000000000002'
export const KITCHEN_ROLE_ID = '1a2b3c4d-0000-4000-8000-000000000003'
export const NEW_STAFF_ID = '9f8e7d6c-0000-4000-8000-000000000009'

export type StaffRow = {
  id: string
  display_name: string
  email: string
  role: { id: string; key: string; name: string }
  is_active: boolean
  has_pin: boolean
  pin_locked: boolean
  last_access_at: string | null
}

export const ROLES = [
  { id: OWNER_ROLE_ID, key: 'owner', name: 'Encargado', is_system: true, permissions: [] },
  { id: FLOOR_ROLE_ID, key: 'floor', name: 'Sala y barra', is_system: true, permissions: [] },
  { id: KITCHEN_ROLE_ID, key: 'kitchen', name: 'Cocina', is_system: true, permissions: [] },
]

export type Call = { method: string; path: string; body?: unknown }

/** Answers the team calls from the in-memory people. `override` may answer one call first. */
export function stubTeamApi({
  staff = [],
  override,
}: {
  staff?: StaffRow[]
  override?: (call: Call) => Response | undefined
} = {}) {
  const people = [...staff]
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
      return override?.(call) ?? answerFromStore(call, people)
    }),
  )
  return { calls, people }
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const ONE_PERSON = /^\/api\/v1\/staff\/([^/]+)(\/pin)?$/

function answerFromStore(call: Call, people: StaffRow[]): Response {
  if (call.path === '/api/v1/roles') return json(200, { roles: ROLES, permissions: [] })
  if (call.path === '/api/v1/staff' && call.method === 'GET') return json(200, { staff: people })
  if (call.path === '/api/v1/staff' && call.method === 'POST') {
    const body = call.body as { display_name: string; email: string; role_id: string }
    const role = ROLES.find((item) => item.id === body.role_id)
    people.push({
      id: NEW_STAFF_ID,
      display_name: body.display_name,
      email: body.email,
      role: { id: body.role_id, key: role?.key ?? '', name: role?.name ?? '' },
      is_active: false,
      has_pin: false,
      pin_locked: false,
      last_access_at: null,
    })
    return json(201, { staff_id: NEW_STAFF_ID, expires_at: '2026-12-01T21:14:00.000Z' })
  }
  const match = ONE_PERSON.exec(call.path)
  if (!match) return json(404)
  const [, id, pinPath] = match
  const index = people.findIndex((person) => person.id === id)
  if (index === -1) return json(404)
  if (pinPath) return new Response(null, { status: 204 })
  if (call.method === 'DELETE') {
    people.splice(index, 1)
    return new Response(null, { status: 204 })
  }
  if (call.method === 'PATCH') {
    const body = call.body as { role_id?: string; is_active?: boolean }
    const role = ROLES.find((item) => item.id === body.role_id)
    const current = people[index]
    people[index] = {
      ...current,
      role: role ? { id: role.id, key: role.key, name: role.name } : current.role,
      is_active: body.is_active ?? current.is_active,
    }
    return json(200, people[index])
  }
  return json(405)
}
