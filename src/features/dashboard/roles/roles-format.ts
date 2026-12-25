import type { Failed, Permission, Refusal } from './roles'

// The API names the permissions and their groups in English.
const PERMISSION_TEXT: Record<string, string> = {
  'orders.view': 'Ver pedidos y consola',
  'orders.take': 'Tomar pedidos (barra, mesa, teléfono)',
  'console.status': 'Cambiar el estado en la consola',
  'products.soldout': 'Marcar agotado',
  'orders.cancel': 'Cancelar pedidos',
  'orders.pause': 'Pausar los pedidos online',
  'payments.collect': 'Cobrar (efectivo o datáfono) y dividir cuentas',
  'payments.comp': 'Invitaciones y descuentos',
  'payments.refund': 'Devoluciones',
  'shifts.manage': 'Abrir y cerrar turno, recuento de caja',
  'catalog.manage': 'Carta, platos, precios y alérgenos',
  'stock.adjust': 'Movimientos y recuentos de stock',
  'stock.manage': 'Artículos, proveedores y recetas',
  'hours.manage': 'Horario, reglas de pedido y cierres',
  'reports.view': 'Informes y exportaciones',
  'customers.view': 'Lista de clientes',
  'customers.privacy': 'Solicitudes de datos (RGPD)',
  'content.manage': 'Agenda, páginas, preguntas y fotos',
  'staff.manage': 'Equipo, roles y PIN',
  'devices.manage': 'Vincular y desconectar dispositivos',
  'settings.manage': 'Datos del bar, modo demostración y alertas',
  'audit.view': 'Auditoría',
  'hardware.manage': 'Impresoras y estaciones',
  'integrations.manage': 'Integraciones, claves API y webhooks',
  'timeclock.self': 'Fichar entrada y salida',
  'schedule.manage': 'Cuadrante y propinas',
  'reservations.manage': 'Reservas y asistentes',
  'growth.manage': 'Sellos, promos y tarjetas regalo',
  'procurement.manage': 'Pedidos a proveedores y facturas',
  'fiscal.manage': 'Facturas, informes Z y contabilidad',
}

const GROUP_TEXT: Record<string, string> = {
  Orders: 'Pedidos',
  Payments: 'Cobros',
  Management: 'Gestión',
  Customers: 'Clientes',
  Content: 'Contenido',
  Admin: 'Administración',
  'Staff (ext)': 'Personal',
  'Growth (ext)': 'Crecimiento',
}

/** The name of a permission in Spanish, or the API's own name for one the panel does not know. */
export function permissionLabel({ key, label }: Pick<Permission, 'key' | 'label'>): string {
  return Object.hasOwn(PERMISSION_TEXT, key) ? PERMISSION_TEXT[key] : label
}

/** The name of a group of permissions in Spanish, or the API's own name. */
export function groupLabel(name: string): string {
  return Object.hasOwn(GROUP_TEXT, name) ? GROUP_TEXT[name] : name
}

// The fixed words for each refusal of the API. The server's own text never reaches the page.
const REFUSAL_TEXT: Record<Refusal, string> = {
  invalid: 'Revisa los permisos antes de guardar.',
  owner_locked:
    'El propietario debe conservar sus permisos bloqueados. No se ha guardado este rol.',
  role_not_found: 'Este rol ya no existe. Recarga la página.',
  unknown_permission: 'Un permiso ya no existe en el sistema. Recarga la página.',
}

/** The line under the page title: how many roles and permissions there are. */
export function summaryText(roleCount: number, permissionCount: number): string {
  const roles = roleCount === 1 ? 'rol' : 'roles'
  const permissions = permissionCount === 1 ? 'permiso' : 'permisos'
  return `Personal · ${roleCount} ${roles} · ${permissionCount} ${permissions}`
}

/** The unsaved changes, counted in the bar that saves them. */
export function dirtyText(count: number): string {
  if (count === 0) return 'Sin cambios pendientes'
  return count === 1 ? '1 cambio sin guardar' : `${count} cambios sin guardar`
}

/** The words for a failed save: the fixed copy of a refusal, else the copy of the error kind. */
export function failureText(failure: Failed): string {
  return failure.refusal ? REFUSAL_TEXT[failure.refusal] : failure.error.message
}
