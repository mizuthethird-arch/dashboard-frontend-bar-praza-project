import { describe, expect, it } from 'vitest'
import { actionLabel, detailOf, sideOf, whenText } from './audit-format'

describe('the audit words', () => {
  it('names a known action and keeps an unknown one', () => {
    expect(actionLabel('venue.info_changed')).toBe('Datos del bar')
    expect(actionLabel('venue.other')).toBe('venue.other')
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
    expect(detailOf({ after: '{"mystery":1}' })).toBe('mystery')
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
