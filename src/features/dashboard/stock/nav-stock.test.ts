import { describe, expect, it } from 'vitest'
import { PROTECTED_ROUTES, STOCK_ROUTE } from '../../auth/routes'
import { visibleNav } from '../nav'

describe('Stock in the sidebar', () => {
  it('links Stock to its page for stock.adjust or stock.manage only', () => {
    for (const permission of ['stock.adjust', 'stock.manage']) {
      expect(visibleNav([permission]).find((entry) => entry.key === 'stock')?.href).toBe(
        STOCK_ROUTE,
      )
    }
    expect(visibleNav(['orders.view']).some((entry) => entry.key === 'stock')).toBe(false)
  })

  it('keeps the page behind the sign-in', () => {
    expect(PROTECTED_ROUTES).toContain(STOCK_ROUTE)
  })
})
