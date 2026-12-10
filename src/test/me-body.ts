/** A GET /api/v1/staff/auth/me body as bp-identity sends it, for tests. */
export function meBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    user: { id: 'user-1', email: 'ana@barpraza.test', displayName: 'Ana Ruiz' },
    staff_member: { id: 'staff-1', venueId: 'venue-1' },
    staff_id: 'staff-1',
    expires_at: '2026-12-10T12:00:00.000Z',
    role: 'owner',
    role_name: 'Propietaria',
    display_name: 'Ana Ruiz',
    permissions: ['reports.view', 'admin:settings.manage'],
    venue: { id: 'venue-1', name: 'Bar Praza' },
    device: null,
    has_pin: true,
    session: { id: 'session-1', surface: 'panel', auth_method: 'password' },
    ...overrides,
  }
}
