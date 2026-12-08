import { vi } from 'vitest'
import { pinAccepted } from './pin-prompt'

// Stands in for the roles endpoints the roles page calls. It keeps the roles in memory, so a save
// shows in the next list, and it refuses the owner's locked permissions the way the API does.

export const OWNER_ROLE_ID = '7a1b2c3d-0000-4000-8000-000000000001'
export const FLOOR_ROLE_ID = '7a1b2c3d-0000-4000-8000-000000000002'
export const KITCHEN_ROLE_ID = '7a1b2c3d-0000-4000-8000-000000000003'
export const SHIFT_ROLE_ID = '7a1b2c3d-0000-4000-8000-000000000004'

export type PermissionRow = { key: string; label: string; group: string; owner_locked: boolean }
export type RoleRow = {
  id: string
  key: string
  name: string
  is_system: boolean
  permissions: string[]
}
export type Call = { method: string; path: string; body?: unknown }

export const PERMISSION_ROWS: PermissionRow[] = [
  { key: 'orders.view', label: 'Ver pedidos', group: 'Orders', owner_locked: false },
  { key: 'orders.cancel', label: 'Cancelar pedidos', group: 'Orders', owner_locked: false },
  { key: 'payments.refund', label: 'Devoluciones', group: 'Payments', owner_locked: true },
  { key: 'staff.manage', label: 'Gestionar personal', group: 'Admin', owner_locked: true },
  {
    key: 'catalog.manage',
    label: 'Editar carta y precios',
    group: 'Management',
    owner_locked: false,
  },
]

const LOCKED_KEYS = PERMISSION_ROWS.filter((row) => row.owner_locked).map((row) => row.key)

export const ROLE_ROWS: RoleRow[] = [
  {
    id: OWNER_ROLE_ID,
    key: 'owner',
    name: 'Encargado',
    is_system: true,
    permissions: PERMISSION_ROWS.map((row) => row.key),
  },
  {
    id: FLOOR_ROLE_ID,
    key: 'floor',
    name: 'Sala y barra',
    is_system: true,
    permissions: ['orders.view', 'orders.cancel'],
  },
  {
    id: KITCHEN_ROLE_ID,
    key: 'kitchen',
    name: 'Cocina',
    is_system: true,
    permissions: ['orders.view'],
  },
  {
    id: SHIFT_ROLE_ID,
    key: 'shift-evening',
    name: 'Turno de tarde',
    is_system: false,
    permissions: ['orders.view', 'catalog.manage'],
  },
]

/** Answers the roles calls from the in-memory roles. `override` may answer one call first. */
export function stubRolesApi({
  roles = ROLE_ROWS,
  override,
}: {
  roles?: RoleRow[]
  override?: (call: Call) => Response | undefined
} = {}) {
  const store = roles.map((role) => ({ ...role, permissions: [...role.permissions] }))
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      if (path.endsWith('/auth/csrf')) return new Response(null, { status: 204 })
      if (path.endsWith('/confirm-pin')) return pinAccepted()
      const call: Call = {
        method: init.method ?? 'GET',
        path,
        body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      }
      calls.push(call)
      return override?.(call) ?? answerFromStore(call, store)
    }),
  )
  return { calls, store }
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const PERMISSION_PATH = /^\/api\/v1\/roles\/([^/]+)\/permissions$/

function answerFromStore(call: Call, store: RoleRow[]): Response {
  if (call.path === '/api/v1/roles' && call.method === 'GET') {
    return json(200, { roles: store, permissions: PERMISSION_ROWS })
  }
  const match = PERMISSION_PATH.exec(call.path)
  if (!match || call.method !== 'PUT') {
    return json(404, { error: { code: 'not_found', message: 'Not found' } })
  }
  const role = store.find((item) => item.id === match[1])
  if (!role) return json(404, { error: { code: 'role_not_found', message: 'Role not found' } })
  const keys = (call.body as { permissions: string[] }).permissions
  const unknown = keys.filter((key) => !PERMISSION_ROWS.some((row) => row.key === key))
  if (unknown.length > 0) {
    return json(422, {
      error: { code: 'unknown_permission', message: 'Unknown permission', reasons: unknown },
    })
  }
  if (role.key === 'owner' && LOCKED_KEYS.some((key) => !keys.includes(key))) {
    return json(422, {
      error: {
        code: 'owner_locked_permission',
        message: 'The owner role must keep its locked permissions',
      },
    })
  }
  role.permissions = [...keys].sort()
  return json(200, role)
}
