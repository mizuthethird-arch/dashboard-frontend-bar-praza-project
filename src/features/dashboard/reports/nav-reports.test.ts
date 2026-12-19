import { describe, expect, it } from 'vitest'
import { PROTECTED_ROUTES, REPORTS_CLOSE_ROUTE, REPORTS_ROUTE } from '../../auth/routes'
import { visibleNav } from '../nav'

describe('Informes in the sidebar', () => {
  it('links Informes to its sales page for reports.view only', () => {
    const item = visibleNav(['reports.view']).find((entry) => entry.key === 'reports')
    expect(item?.href).toBe(REPORTS_ROUTE)
    expect(item?.pages).toContain(REPORTS_CLOSE_ROUTE)
    expect(visibleNav(['orders.view']).some((entry) => entry.key === 'reports')).toBe(false)
  })

  it('keeps the page behind the sign-in', () => {
    expect(PROTECTED_ROUTES).toContain(REPORTS_ROUTE)
    expect(PROTECTED_ROUTES).toContain(REPORTS_CLOSE_ROUTE)
  })
})
