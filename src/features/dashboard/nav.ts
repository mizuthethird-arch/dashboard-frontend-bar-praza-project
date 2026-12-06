import {
  CARTA_ROUTE,
  CONSOLE_ROUTE,
  DASHBOARD_ROUTE,
  DEVICES_ROUTE,
  ROLES_ROUTE,
  TEAM_ROUTE,
} from '../auth/routes'

/**
 * The sidebar items. An item with a route is live; the others are shown and inactive until their
 * page exists. `anyOf` lists the permissions that show the item: one of them is enough, and an
 * empty list shows it to everyone who is signed in.
 */
export type NavItem = {
  key: string
  label: string
  group: 'main' | 'bar'
  href?: string
  /** The pages this item is the current one on, when they are more than its href. */
  pages?: readonly string[]
  anyOf: readonly string[]
}

export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'dashboard', label: 'Resumen', group: 'main', href: DASHBOARD_ROUTE, anyOf: [] },
  { key: 'orders', label: 'Pedidos', group: 'main', anyOf: ['orders.view'] },
  {
    key: 'menu',
    label: 'Carta y productos',
    group: 'main',
    href: CARTA_ROUTE,
    anyOf: ['catalog.manage'],
  },
  { key: 'stock', label: 'Stock', group: 'main', anyOf: ['stock.adjust', 'stock.manage'] },
  { key: 'hours', label: 'Horario y pedidos', group: 'main', anyOf: ['hours.manage'] },
  { key: 'customers', label: 'Clientes', group: 'main', anyOf: ['customers.view'] },
  { key: 'reports', label: 'Informes', group: 'main', anyOf: ['reports.view'] },
  {
    key: 'staff',
    label: 'Personal y ajustes',
    group: 'main',
    href: TEAM_ROUTE,
    pages: [TEAM_ROUTE, ROLES_ROUTE, DEVICES_ROUTE],
    anyOf: ['staff.manage', 'settings.manage'],
  },
  {
    key: 'console',
    label: 'Consola en vivo',
    group: 'bar',
    href: CONSOLE_ROUTE,
    anyOf: ['orders.view'],
  },
  { key: 'take', label: 'Tomar pedido (móvil)', group: 'bar', anyOf: ['orders.take'] },
]

/** The items the visitor may see, in the design's order. */
export function visibleNav(permissions: readonly string[]): NavItem[] {
  return NAV_ITEMS.filter(
    (item) => item.anyOf.length === 0 || item.anyOf.some((key) => permissions.includes(key)),
  )
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Encargado',
  floor: 'Sala y barra',
  kitchen: 'Cocina',
}

/** The name of a role in Spanish; an unknown role is shown as the role's own text. */
export function roleLabel(role: string): string {
  return Object.hasOwn(ROLE_LABELS, role) ? ROLE_LABELS[role] : role
}
