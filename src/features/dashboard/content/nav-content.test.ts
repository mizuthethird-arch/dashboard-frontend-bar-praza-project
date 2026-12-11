import { describe, expect, it } from 'vitest'
import {
  AGENDA_ROUTE,
  ANNOUNCEMENTS_ROUTE,
  HISTORIA_ROUTE,
  PROTECTED_ROUTES,
} from '../../auth/routes'
import { visibleNav } from '../nav'

describe('content in the sidebar', () => {
  it('shows Agenda, Página Historia and Anuncios under Contenido to content.manage only', () => {
    const items = visibleNav(['content.manage']).filter((item) => item.section === 'Contenido')
    expect(items.map((item) => [item.label, item.href])).toEqual([
      ['Agenda', AGENDA_ROUTE],
      ['Página Historia', HISTORIA_ROUTE],
      ['Anuncios', ANNOUNCEMENTS_ROUTE],
    ])
    expect(visibleNav(['orders.view']).some((item) => item.section === 'Contenido')).toBe(false)
  })

  it('keeps the content pages behind the sign-in', () => {
    expect(PROTECTED_ROUTES).toContain(AGENDA_ROUTE)
    expect(PROTECTED_ROUTES).toContain(HISTORIA_ROUTE)
    expect(PROTECTED_ROUTES).toContain(ANNOUNCEMENTS_ROUTE)
  })
})
