import { describe, expect, it } from 'vitest'
import { canOpen, NAV_ITEMS, roleLabel, visibleNav } from './nav'
import { ALL_PERMISSIONS } from './api/permissions'
import {
  AUDIT_ROUTE,
  CONSOLE_ROUTE,
  DEVICES_ROUTE,
  FLAGS_ROUTE,
  KEYS_ROUTE,
  INTEGRATIONS_ROUTE,
  MY_TIME_ROUTE,
  ORDERS_ROUTE,
  ROLES_ROUTE,
  SECURITY_ROUTE,
  STOCK_ROUTE,
  RESERVATIONS_ROUTE,
  TABLES_ROUTE,
  TAKE_ORDER_ROUTE,
  TEAM_ROUTE,
  TIMECLOCK_ROUTE,
} from '../auth/routes'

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

  it('gives every item a page, so none is shown as Próximamente', () => {
    expect(NAV_ITEMS.filter((item) => !item.href).map((item) => item.key)).toEqual([])
  })

  it('links Pedidos, Stock and Tomar pedido to their pages', () => {
    const hrefOf = (key: string) => NAV_ITEMS.find((item) => item.key === key)?.href
    expect(hrefOf('orders')).toBe(ORDERS_ROUTE)
    expect(hrefOf('stock')).toBe(STOCK_ROUTE)
    expect(hrefOf('take')).toBe(TAKE_ORDER_ROUTE)
  })

  it('links the live console to its page', () => {
    expect(NAV_ITEMS.find((item) => item.key === 'console')?.href).toBe(CONSOLE_ROUTE)
  })

  it('links Personal y ajustes to the team page, and marks it on the roles and devices pages too', () => {
    const settings = NAV_ITEMS.find((item) => item.key === 'staff')

    expect(settings?.href).toBe(TEAM_ROUTE)
    expect(settings?.pages).toEqual([
      TEAM_ROUTE,
      ROLES_ROUTE,
      DEVICES_ROUTE,
      KEYS_ROUTE,
      INTEGRATIONS_ROUTE,
      FLAGS_ROUTE,
      SECURITY_ROUTE,
      AUDIT_ROUTE,
    ])
  })

  it('opens Funciones y tareas for settings.manage only', () => {
    expect(canOpen(FLAGS_ROUTE, ['settings.manage'])).toBe(true)
    expect(canOpen(FLAGS_ROUTE, ['staff.manage'])).toBe(false)
  })

  it('puts Reservas y mesas right after the hours, and the QR codes for settings.manage only', () => {
    const keys = NAV_ITEMS.map((item) => item.key)
    expect(keys.indexOf('tables')).toBe(keys.indexOf('hours') + 1)
    expect(NAV_ITEMS.find((item) => item.key === 'tables')).toMatchObject({
      section: 'El bar',
      label: 'Reservas y mesas',
      href: RESERVATIONS_ROUTE,
      anyOf: ['reservations.manage'],
    })
    expect(canOpen(TABLES_ROUTE, ['reservations.manage'])).toBe(false)
    expect(visibleNav(['settings.manage']).find((item) => item.key === 'tables')?.href).toBe(
      TABLES_ROUTE,
    )
    expect(visibleNav(['hours.manage']).some((item) => item.key === 'tables')).toBe(false)
  })

  it('puts Turnos y jornada right after the customers, for schedule.manage only', () => {
    const keys = NAV_ITEMS.map((item) => item.key)
    expect(keys.indexOf('timeclock')).toBe(keys.indexOf('customers') + 1)
    expect(NAV_ITEMS.find((item) => item.key === 'timeclock')).toMatchObject({
      section: 'El bar',
      label: 'Turnos y jornada',
      href: TIMECLOCK_ROUTE,
      anyOf: ['schedule.manage'],
    })
    expect(visibleNav(['timeclock.self']).some((item) => item.key === 'timeclock')).toBe(false)
  })

  it('shows Canales to who manages the integrations and Opiniones to who sees the reports', () => {
    const keysOf = (permission: string) => visibleNav([permission]).map((item) => item.key)
    expect(keysOf('integrations.manage')).toContain('channels')
    expect(keysOf('reports.view')).toContain('reviews')
    expect(keysOf('orders.view')).not.toContain('channels')
    expect(keysOf('orders.view')).not.toContain('reviews')
  })

  it('puts Mi jornada right after the orders, for timeclock.self only', () => {
    const keys = NAV_ITEMS.map((item) => item.key)
    expect(keys.indexOf('mytime')).toBe(keys.indexOf('orders') + 1)
    expect(NAV_ITEMS.find((item) => item.key === 'mytime')).toMatchObject({
      section: 'Hoy',
      label: 'Mi jornada',
      href: MY_TIME_ROUTE,
      anyOf: ['timeclock.self'],
    })
    expect(visibleNav(['schedule.manage']).some((item) => item.key === 'mytime')).toBe(false)
  })

  it('names the roles in Spanish and shows an unknown role as its own text', () => {
    expect(roleLabel('owner')).toBe('Encargado')
    expect(roleLabel('floor')).toBe('Sala y barra')
    expect(roleLabel('kitchen')).toBe('Cocina')
    expect(roleLabel('custom')).toBe('custom')
  })
})
