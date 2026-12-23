import { describe, expect, it } from 'vitest'
import { canOpen, permissionsFor } from '../features/dashboard/nav'
import {
  AUDIT_ROUTE,
  CONSOLE_ROUTE,
  DASHBOARD_ROUTE,
  ORDERS_ROUTE,
  PIN_NEW_ROUTE,
  STOCK_ROUTE,
  SWITCH_ROUTE,
  TAKE_ORDER_ROUTE,
  TEAM_ROUTE,
} from '../features/auth/routes'

describe('permissionsFor', () => {
  it('reads the permissions of the sidebar item that links to the page', () => {
    expect(permissionsFor(ORDERS_ROUTE)).toEqual(['orders.view'])
    expect(permissionsFor(STOCK_ROUTE)).toEqual(['stock.adjust', 'stock.manage'])
    expect(permissionsFor(TAKE_ORDER_ROUTE)).toEqual(['orders.take'])
    expect(permissionsFor(CONSOLE_ROUTE)).toEqual(['orders.view'])
  })

  it('reads the item a page is marked under when it is not the item link', () => {
    expect(permissionsFor(AUDIT_ROUTE)).toEqual(['staff.manage', 'settings.manage'])
  })

  it('asks nothing for Resumen and for pages outside the sidebar', () => {
    expect(permissionsFor(DASHBOARD_ROUTE)).toEqual([])
    expect(permissionsFor(PIN_NEW_ROUTE)).toEqual([])
    expect(permissionsFor(SWITCH_ROUTE)).toEqual([])
  })
})

describe('canOpen', () => {
  it('opens a page when one of its permissions is held', () => {
    expect(canOpen(STOCK_ROUTE, ['stock.adjust'])).toBe(true)
    expect(canOpen(TEAM_ROUTE, ['settings.manage'])).toBe(true)
  })

  it('refuses a page when none of its permissions is held', () => {
    expect(canOpen(TAKE_ORDER_ROUTE, ['orders.view'])).toBe(false)
    expect(canOpen(ORDERS_ROUTE, [])).toBe(false)
  })

  it('opens the pages that ask nothing to anyone signed in', () => {
    expect(canOpen(DASHBOARD_ROUTE, [])).toBe(true)
  })

  it('does not match a permission by prefix or case', () => {
    expect(canOpen(ORDERS_ROUTE, ['orders', 'ORDERS.VIEW', 'orders.view.extra'])).toBe(false)
  })
})
