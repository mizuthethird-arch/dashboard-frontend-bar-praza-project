/** A GET /api/v1/staff/auth/me body as bp-identity sends it (StaffMe in @barpraza/contracts), for tests. */
export function meBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    staff_id: 'staff-1',
    display_name: 'Ana Ruiz',
    role: 'owner',
    role_name: 'Propietaria',
    permissions: ['reports.view', 'admin:settings.manage'],
    has_pin: true,
    expires_at: '2026-12-10T12:00:00.000Z',
    ...overrides,
  }
}
