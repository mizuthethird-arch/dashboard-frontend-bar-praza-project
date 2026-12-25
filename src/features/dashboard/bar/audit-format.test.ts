import { describe, expect, it } from 'vitest'
import { actionLabel, detailOf, sideOf, whenText } from './audit-format'

describe('the audit words', () => {
  it('names a known action', () => {
    expect(actionLabel('venue.info_changed')).toBe('Datos del bar')
  })

  it.each([
    ['venue.closure_added', 'Cierre añadido'],
    ['venue.closure_removed', 'Cierre quitado'],
    ['venue.tables_changed', 'Mesas y zonas'],
    ['catalog.product_created', 'Plato creado'],
    ['catalog.product_updated', 'Plato cambiado'],
    ['catalog.product_archived', 'Plato archivado'],
    ['catalog.availability_changed', 'Disponibilidad de un plato'],
    ['payments.refunded', 'Devolución'],
    ['shifts.opened', 'Turno abierto'],
    ['shifts.closed', 'Turno cerrado'],
    ['role.permissions_changed', 'Permisos de un rol'],
    ['staff.invited', 'Persona invitada'],
    ['device.revoked', 'Dispositivo desconectado'],
    ['feature_flag.changed', 'Función activada o desactivada'],
    ['business_day.close_requested', 'Cierre del día a mano'],
    ['inventory.count_closed', 'Recuento cerrado'],
    ['content.event_created', 'Evento creado'],
    ['tips.closed', 'Bote de propinas cerrado'],
  ])('names the action %s', (action, text) => {
    expect(actionLabel(action)).toBe(text)
  })

  it.each(['venue.other', 'constructor'])('never shows the code of the unknown %s', (action) => {
    expect(actionLabel(action)).toBe('Otro cambio')
  })

  it.each([
    ['content.announcement_archived', 'Anuncio archivado'],
    ['content.social_post_archived', 'Publicación archivada'],
  ])('names %s', (action, label) => {
    expect(actionLabel(action)).toBe(label)
  })

  it('lists the fields that changed', () => {
    expect(detailOf({ after: '{"city":"Vigo","demo_mode":true}' })).toBe(
      'Ciudad, Modo demostración',
    )
  })

  it.each([
    ['date', 'Fecha'],
    ['closed_all_day', 'Todo el día'],
    ['opens_at', 'Abre'],
    ['closes_at', 'Cierra'],
    ['reason', 'Motivo'],
    ['price_cents', 'Precio'],
    ['is_available', 'Disponible'],
    ['permissions', 'Permisos'],
  ])('names the field %s', (field, text) => {
    expect(detailOf({ after: JSON.stringify({ [field]: 1 }) })).toBe(text)
  })

  it.each([
    ['leaves the technical fields out', { id: 1, venue_id: 2, product_id: 3, city: 4 }, 'Ciudad'],
    ['is empty with only technical fields', { id: 1, venue_id: 2 }, ''],
    ['names an unknown field as other data', { mystery: 1 }, 'otros datos'],
    [
      'joins the unknown fields once at the end',
      { mystery: 1, city: 2, constructor: 3, reason: 4 },
      'Ciudad, Motivo, otros datos',
    ],
  ])('%s', (_name, after, text) => {
    expect(detailOf({ after: JSON.stringify(after) })).toBe(text)
  })

  it.each([[{}], [{ after: 'not json' }], [{ after: '[1]' }], [{ after: '3' }]])(
    'has no detail for %o',
    (data) => {
      expect(detailOf(data)).toBe('')
    },
  )

  it('lays a stored value out over lines, or shows it as it is', () => {
    expect(sideOf('{"city":"Vigo"}')).toBe('{\n  "city": "Vigo"\n}')
    expect(sideOf('plain')).toBe('plain')
    expect(sideOf(undefined)).toBe('Sin datos')
  })

  it('writes the day and the time', () => {
    expect(whenText('2026-12-07T20:14:00.000Z')).toMatch(/7 dic.*\d\d:14/)
  })
})
