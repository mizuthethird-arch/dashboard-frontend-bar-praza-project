/** A GET /api/v1/staff/auth/me body as bp-identity sends it (StaffMe in @barpraza/contracts). */
export function meBody(role = 'owner', displayName = 'Ana Ruiz', permissions: string[] = []) {
  return {
    staff_id: '0b8f5c1e-2a44-4c55-9a77-1f3e5d6c7b80',
    display_name: displayName,
    role,
    role_name: 'Encargado',
    permissions,
    has_pin: true,
    expires_at: '2030-01-01T00:00:00.000Z',
  }
}
