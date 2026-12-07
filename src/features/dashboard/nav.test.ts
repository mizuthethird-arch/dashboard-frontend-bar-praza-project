import { describe, expect, it } from 'vitest'
import { NAV_ITEMS, roleLabel, visibleNav } from './nav'
import { ALL_PERMISSIONS } from './api/permissions'
import { AUDIT_ROUTE, CONSOLE_ROUTE, DEVICES_ROUTE, ROLES_ROUTE, TEAM_ROUTE } from '../auth/routes'

describe('the navigation rules', () => {
  it('shows only Resumen to someone with no permission', () => {
    expect(visibleNav([]).map((item) => item.key)).toEqual(['dashboard'])
  })

  it('shows an item when any one of its permissions is held', () => {
    expect(visibleNav(['stock.manage']).map((item) => item.key)).toEqual(['dashboard', 'stock'])
  })

  it('shows every item to a holder of every permission, in the design order', () => {
    expect(visibleNav(ALL_PERMISSIONS).map((item) => item.key)).toEqual(
      NAV_ITEMS.map((item) => item.key),
    )
  })

  it('links the live console to its page', () => {
    expect(NAV_ITEMS.find((item) => item.key === 'console')?.href).toBe(CONSOLE_ROUTE)
  })

  it('links Personal y ajustes to the team page, and marks it on the roles and devices pages too', () => {
    const settings = NAV_ITEMS.find((item) => item.key === 'staff')

    expect(settings?.href).toBe(TEAM_ROUTE)
    expect(settings?.pages).toEqual([TEAM_ROUTE, ROLES_ROUTE, DEVICES_ROUTE, AUDIT_ROUTE])
  })

  it('names the roles in Spanish and shows an unknown role as its own text', () => {
    expect(roleLabel('owner')).toBe('Encargado')
    expect(roleLabel('floor')).toBe('Sala y barra')
    expect(roleLabel('kitchen')).toBe('Cocina')
    expect(roleLabel('custom')).toBe('custom')
  })
})
