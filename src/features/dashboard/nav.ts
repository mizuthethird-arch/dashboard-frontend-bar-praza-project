import {
  AGENDA_ROUTE,
  ALERTS_ROUTE,
  ANNOUNCEMENTS_ROUTE,
  ASSISTANT_ROUTE,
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
  GIFT_CARDS_ROUTE,
  GUESTS_ROUTE,
  HISTORIA_ROUTE,
  HOURS_ROUTE,
  KITCHEN_ROUTE,
  FLAGS_ROUTE,
  INTEGRATIONS_ROUTE,
  MY_TIME_ROUTE,
  ORDERS_ROUTE,
  PURCHASES_INVOICES_ROUTE,
  PURCHASES_PRICES_ROUTE,
  PURCHASES_ROUTE,
  PRINTERS_ROUTE,
  PROMOS_ROUTE,
  REPORTS_CLOSE_ROUTE,
  REPORTS_FORECAST_ROUTE,
  REPORTS_MARGINS_ROUTE,
  REPORTS_ROUTE,
  RESERVATIONS_ROUTE,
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
  /** The permissions of the pages that do not ask for the ones of the item. */
  pageNeeds?: Readonly<Record<string, readonly string[]>>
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
    pages: [
      PURCHASES_ROUTE,
      PURCHASES_INVOICES_ROUTE,
      PURCHASES_PRICES_ROUTE,
      REPORTS_MARGINS_ROUTE,
    ],
    pageNeeds: {
      [PURCHASES_INVOICES_ROUTE]: ['procurement.manage'],
      [PURCHASES_PRICES_ROUTE]: ['procurement.manage'],
      [REPORTS_MARGINS_ROUTE]: ['reports.view'],
    },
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
    label: 'Reservas y mesas',
    group: 'main',
    href: RESERVATIONS_ROUTE,
    pages: [RESERVATIONS_ROUTE, TABLES_ROUTE, GUESTS_ROUTE],
    pageNeeds: { [TABLES_ROUTE]: ['settings.manage'] },
    anyOf: ['reservations.manage'],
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
    pages: [REPORTS_ROUTE, REPORTS_CLOSE_ROUTE],
    anyOf: ['reports.view'],
  },
  {
    key: 'intel',
    section: 'El bar',
    label: 'Inteligencia',
    group: 'main',
    href: REPORTS_FORECAST_ROUTE,
    pages: [REPORTS_FORECAST_ROUTE, ASSISTANT_ROUTE],
    pageNeeds: { [ASSISTANT_ROUTE]: ['catalog.manage'] },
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
    pages: [PROMOS_ROUTE, GIFT_CARDS_ROUTE],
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
      FLAGS_ROUTE,
      SECURITY_ROUTE,
      AUDIT_ROUTE,
    ],
    pageNeeds: { [FLAGS_ROUTE]: ['settings.manage'] },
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

const pagesOf = (item: NavItem) => item.pages ?? [item.href]

/** The permissions that open a page, one of them is enough. A page outside the sidebar asks for none. */
export function permissionsFor(path: string): readonly string[] {
  const item = NAV_ITEMS.find((entry) => pagesOf(entry).includes(path))
  return item?.pageNeeds?.[path] ?? item?.anyOf ?? []
}

/** True when the page asks nothing, or the visitor holds one of its permissions. */
export function canOpen(path: string, held: readonly string[]): boolean {
  const needed = permissionsFor(path)
  return needed.length === 0 || needed.some((key) => held.includes(key))
}

/** The items with a page the visitor may open, in the design's order. Each one leads to the first of them. */
export function visibleNav(permissions: readonly string[]): NavItem[] {
  return NAV_ITEMS.flatMap((item) => {
    const href = pagesOf(item).find((page) => canOpen(page, permissions))
    return href ? [{ ...item, href }] : []
  })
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
