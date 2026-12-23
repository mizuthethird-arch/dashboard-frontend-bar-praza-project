import {
  AGENDA_ROUTE,
  ALERTS_ROUTE,
  ANNOUNCEMENTS_ROUTE,
  KEYS_ROUTE,
  AUDIT_ROUTE,
  BAR_ORDERS_ROUTE,
  BAR_ROUTE,
  CARTA_ROUTE,
  CHANNELS_ROUTE,
  CONSOLE_ROUTE,
  CUSTOMERS_ROUTE,
  DASHBOARD_ROUTE,
  DEVICES_ROUTE,
  HISTORIA_ROUTE,
  HOURS_ROUTE,
  KITCHEN_ROUTE,
  INTEGRATIONS_ROUTE,
  MY_TIME_ROUTE,
  ORDERS_ROUTE,
  PURCHASES_ROUTE,
  PRINTERS_ROUTE,
  PROMOS_ROUTE,
  REPORTS_CLOSE_ROUTE,
  REPORTS_FORECAST_ROUTE,
  REPORTS_MARGINS_ROUTE,
  REPORTS_ROUTE,
  REVIEWS_ROUTE,
  ROLES_ROUTE,
  ROTA_ROUTE,
  SECURITY_ROUTE,
  STOCK_ROUTE,
  TABLES_ROUTE,
  TAKE_ORDER_ROUTE,
  TEAM_ROUTE,
  TIMECLOCK_ROUTE,
  TIPS_ROUTE,
} from '../auth/routes'

/**
 * The sidebar items, each with its page. `anyOf` lists the permissions that show the item: one of them is enough, and an
 * empty list shows it to everyone who is signed in.
 */
export type NavItem = {
  key: string
  label: string
  group: 'main' | 'bar'
  /** The caption of the group of items it sits under in the main list. */
  section?: 'Hoy' | 'Carta y almacén' | 'El bar' | 'Contenido'
  href: string
  /** The pages this item is the current one on, when they are more than its href. */
  pages?: readonly string[]
  anyOf: readonly string[]
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    key: 'dashboard',
    section: 'Hoy',
    label: 'Resumen',
    group: 'main',
    href: DASHBOARD_ROUTE,
    anyOf: [],
  },
  {
    key: 'orders',
    section: 'Hoy',
    label: 'Pedidos',
    group: 'main',
    href: ORDERS_ROUTE,
    anyOf: ['orders.view'],
  },
  {
    key: 'mytime',
    section: 'Hoy',
    label: 'Mi jornada',
    group: 'main',
    href: MY_TIME_ROUTE,
    anyOf: ['timeclock.self'],
  },
  {
    key: 'menu',
    section: 'Carta y almacén',
    label: 'Carta y productos',
    group: 'main',
    href: CARTA_ROUTE,
    anyOf: ['catalog.manage'],
  },
  {
    key: 'stock',
    section: 'Carta y almacén',
    label: 'Stock',
    group: 'main',
    href: STOCK_ROUTE,
    anyOf: ['stock.adjust', 'stock.manage'],
  },
  {
    key: 'purchases',
    section: 'Carta y almacén',
    label: 'Compras',
    group: 'main',
    href: PURCHASES_ROUTE,
    anyOf: ['procurement.manage', 'stock.adjust'],
  },
  {
    key: 'hours',
    section: 'El bar',
    label: 'Horario y pedidos',
    group: 'main',
    href: HOURS_ROUTE,
    anyOf: ['hours.manage'],
  },
  {
    key: 'tables',
    section: 'El bar',
    label: 'Mesas y QR',
    group: 'main',
    href: TABLES_ROUTE,
    anyOf: ['settings.manage'],
  },
  {
    key: 'customers',
    section: 'El bar',
    label: 'Clientes',
    group: 'main',
    href: CUSTOMERS_ROUTE,
    anyOf: ['customers.view'],
  },
  {
    key: 'timeclock',
    section: 'El bar',
    label: 'Turnos y jornada',
    group: 'main',
    href: TIMECLOCK_ROUTE,
    pages: [TIMECLOCK_ROUTE, ROTA_ROUTE, TIPS_ROUTE],
    anyOf: ['schedule.manage'],
  },
  {
    key: 'reviews',
    section: 'El bar',
    label: 'Opiniones',
    group: 'main',
    href: REVIEWS_ROUTE,
    anyOf: ['reports.view'],
  },
  {
    key: 'channels',
    section: 'El bar',
    label: 'Canales',
    group: 'main',
    href: CHANNELS_ROUTE,
    anyOf: ['integrations.manage'],
  },
  {
    key: 'reports',
    section: 'El bar',
    label: 'Informes',
    group: 'main',
    href: REPORTS_ROUTE,
    pages: [REPORTS_ROUTE, REPORTS_CLOSE_ROUTE, REPORTS_MARGINS_ROUTE, REPORTS_FORECAST_ROUTE],
    anyOf: ['reports.view'],
  },
  {
    key: 'bar',
    section: 'El bar',
    label: 'Datos del bar',
    group: 'main',
    href: BAR_ROUTE,
    pages: [BAR_ROUTE, BAR_ORDERS_ROUTE],
    anyOf: ['settings.manage'],
  },
  {
    key: 'growth',
    section: 'El bar',
    label: 'Crecimiento',
    group: 'main',
    href: PROMOS_ROUTE,
    anyOf: ['growth.manage'],
  },
  {
    key: 'alerts',
    section: 'El bar',
    label: 'Notificaciones',
    group: 'main',
    href: ALERTS_ROUTE,
    anyOf: ['settings.manage'],
  },
  {
    key: 'hardware',
    section: 'El bar',
    label: 'Hardware',
    group: 'main',
    href: PRINTERS_ROUTE,
    anyOf: ['hardware.manage'],
  },
  {
    key: 'staff',
    section: 'El bar',
    label: 'Personal y ajustes',
    group: 'main',
    href: TEAM_ROUTE,
    pages: [
      TEAM_ROUTE,
      ROLES_ROUTE,
      DEVICES_ROUTE,
      KEYS_ROUTE,
      INTEGRATIONS_ROUTE,
      SECURITY_ROUTE,
      AUDIT_ROUTE,
    ],
    anyOf: ['staff.manage', 'settings.manage'],
  },
  {
    key: 'agenda',
    section: 'Contenido',
    label: 'Agenda',
    group: 'main',
    href: AGENDA_ROUTE,
    anyOf: ['content.manage'],
  },
  {
    key: 'historia',
    section: 'Contenido',
    label: 'Página Historia',
    group: 'main',
    href: HISTORIA_ROUTE,
    anyOf: ['content.manage'],
  },
  {
    key: 'announcements',
    section: 'Contenido',
    label: 'Anuncios',
    group: 'main',
    href: ANNOUNCEMENTS_ROUTE,
    anyOf: ['content.manage'],
  },
  {
    key: 'console',
    label: 'Consola en vivo',
    group: 'bar',
    href: CONSOLE_ROUTE,
    anyOf: ['orders.view'],
  },
  {
    key: 'kitchen',
    label: 'Pantalla de cocina',
    group: 'bar',
    href: KITCHEN_ROUTE,
    anyOf: ['orders.view'],
  },
  {
    key: 'take',
    label: 'Tomar pedido (móvil)',
    group: 'bar',
    href: TAKE_ORDER_ROUTE,
    anyOf: ['orders.take'],
  },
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
