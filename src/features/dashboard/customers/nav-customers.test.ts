import { describe, expect, it } from 'vitest'
import { CUSTOMERS_ROUTE, PROTECTED_ROUTES } from '../../auth/routes'
import { visibleNav } from '../nav'

describe('Clientes in the sidebar', () => {
  it('links Clientes to its page for customers.view only', () => {
    const item = visibleNav(['customers.view']).find((entry) => entry.key === 'customers')
    expect(item?.href).toBe(CUSTOMERS_ROUTE)
    expect(visibleNav(['orders.view']).some((entry) => entry.key === 'customers')).toBe(false)
  })

  it('keeps the page behind the sign-in', () => {
    expect(PROTECTED_ROUTES).toContain(CUSTOMERS_ROUTE)
  })
})
