import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../shared/api/errors'
import { dirtyText, failureText, groupLabel, permissionLabel, summaryText } from './roles-format'
import type { Failed } from './roles'

describe('the summary line of the page', () => {
  it('counts the roles and the permissions in the words of the design', () => {
    expect(summaryText(4, 30)).toBe('Personal · 4 roles · 30 permisos')
  })

  it('uses the singular for one role and one permission', () => {
    expect(summaryText(1, 1)).toBe('Personal · 1 rol · 1 permiso')
  })
})

describe('the unsaved changes line', () => {
  it('says there are no changes to save', () => {
    expect(dirtyText(0)).toBe('Sin cambios pendientes')
  })

  it('counts the changes to save', () => {
    expect(dirtyText(1)).toBe('1 cambio sin guardar')
    expect(dirtyText(3)).toBe('3 cambios sin guardar')
  })
})

describe('the words for a failed save', () => {
  it.each([
    ['invalid', 'Revisa los permisos antes de guardar.'],
    [
      'owner_locked',
      'El propietario debe conservar sus permisos bloqueados. No se ha guardado este rol.',
    ],
    ['role_not_found', 'Este rol ya no existe. Recarga la página.'],
    ['unknown_permission', 'Un permiso ya no existe en el sistema. Recarga la página.'],
  ] as const)('gives the fixed words for the %s refusal', (refusal, text) => {
    const failure: Failed = { ok: false, error: new ApiError('server'), refusal }

    expect(failureText(failure)).toBe(text)
  })

  it('gives the words of the error kind when the API gave no refusal', () => {
    const failure: Failed = { ok: false, error: new ApiError('forbidden') }

    expect(failureText(failure)).toBe('No tienes permiso para esta acción.')
  })
})

describe('the words for the permissions', () => {
  it.each([
    ['orders.view', 'Ver pedidos y consola'],
    ['orders.take', 'Tomar pedidos (barra, mesa, teléfono)'],
    ['console.status', 'Cambiar el estado en la consola'],
    ['products.soldout', 'Marcar agotado'],
    ['orders.cancel', 'Cancelar pedidos'],
    ['orders.pause', 'Pausar los pedidos online'],
    ['payments.collect', 'Cobrar (efectivo o datáfono) y dividir cuentas'],
    ['payments.comp', 'Invitaciones y descuentos'],
    ['payments.refund', 'Devoluciones'],
    ['shifts.manage', 'Abrir y cerrar turno, recuento de caja'],
    ['catalog.manage', 'Carta, platos, precios y alérgenos'],
    ['stock.adjust', 'Movimientos y recuentos de stock'],
    ['stock.manage', 'Artículos, proveedores y recetas'],
    ['hours.manage', 'Horario, reglas de pedido y cierres'],
    ['reports.view', 'Informes y exportaciones'],
    ['customers.view', 'Lista de clientes'],
    ['customers.privacy', 'Solicitudes de datos (RGPD)'],
    ['content.manage', 'Agenda, páginas, preguntas y fotos'],
    ['staff.manage', 'Equipo, roles y PIN'],
    ['devices.manage', 'Vincular y desconectar dispositivos'],
    ['settings.manage', 'Datos del bar, modo demostración y alertas'],
    ['audit.view', 'Auditoría'],
    ['integrations.manage', 'Integraciones, claves API y webhooks'],
    ['timeclock.self', 'Fichar entrada y salida'],
    ['schedule.manage', 'Cuadrante y propinas'],
    ['reservations.manage', 'Reservas y asistentes'],
    ['growth.manage', 'Sellos, promos y tarjetas regalo'],
    ['procurement.manage', 'Pedidos a proveedores y facturas'],
    ['fiscal.manage', 'Facturas, informes Z y contabilidad'],
    ['hardware.manage', 'Impresoras y estaciones'],
  ])('names %s in Spanish', (key, text) => {
    expect(permissionLabel({ key, label: 'API text' })).toBe(text)
  })

  it.each(['mystery.manage', 'constructor'])('keeps the API text of the unknown %s', (key) => {
    expect(permissionLabel({ key, label: 'API text' })).toBe('API text')
  })

  it.each([
    ['Orders', 'Pedidos'],
    ['Payments', 'Cobros'],
    ['Management', 'Gestión'],
    ['Customers', 'Clientes'],
    ['Content', 'Contenido'],
    ['Admin', 'Administración'],
    ['Staff (ext)', 'Personal'],
    ['Growth (ext)', 'Crecimiento'],
    ['Mystery', 'Mystery'],
    ['constructor', 'constructor'],
  ])('names the group %s', (name, text) => {
    expect(groupLabel(name)).toBe(text)
  })
})
