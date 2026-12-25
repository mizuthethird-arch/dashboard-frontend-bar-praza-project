// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render as renderPlain, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { removeScrollIntoView, stubScrollIntoView } from '../../test/scroll-into-view'
import { SettingsSubnav } from './SettingsSubnav'
import { DEVICES_ROUTE, FLAGS_ROUTE, ROLES_ROUTE, TEAM_ROUTE } from '../auth/routes'

const render = (ui: ReactElement) => renderPlain(ui, { wrapper: MemoryRouter })

afterEach(() => {
  cleanup()
  removeScrollIntoView()
})

describe('the settings subnav', () => {
  it('reaches the team, roles and devices pages from any of them', () => {
    render(<SettingsSubnav current={TEAM_ROUTE} />)

    const nav = within(screen.getByRole('navigation', { name: 'Subsecciones' }))
    expect(nav.getByRole('link', { name: 'Equipo' }).getAttribute('href')).toBe(TEAM_ROUTE)
    expect(nav.getByRole('link', { name: 'Roles y permisos' }).getAttribute('href')).toBe(
      ROLES_ROUTE,
    )
    expect(nav.getByRole('link', { name: 'Dispositivos' }).getAttribute('href')).toBe(DEVICES_ROUTE)
    expect(nav.getByRole('link', { name: 'Funciones y tareas' }).getAttribute('href')).toBe(
      FLAGS_ROUTE,
    )
  })

  it('lists the tabs in the order of the design', () => {
    render(<SettingsSubnav current={TEAM_ROUTE} />)

    const links = within(screen.getByRole('navigation', { name: 'Subsecciones' })).getAllByRole(
      'link',
    )
    expect(links.map((link) => link.textContent)).toEqual([
      'Equipo',
      'Roles y permisos',
      'Dispositivos',
      'Claves API',
      'Integraciones',
      'Funciones y tareas',
      'Seguridad y accesos',
      'Auditoría',
    ])
  })

  it('is one sideways row that follows the current page', () => {
    const { scroll, scrolled } = stubScrollIntoView()
    const { rerender } = render(<SettingsSubnav current={TEAM_ROUTE} />)
    rerender(<SettingsSubnav current={ROLES_ROUTE} />)
    expect(scrolled()).toEqual(['Equipo', 'Roles y permisos'])
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'center' })
    const nav = screen.getByRole('navigation', { name: 'Subsecciones' })
    expect(nav.classList.contains('overflow-x-auto')).toBe(true)
    expect(nav.classList.contains('flex-wrap')).toBe(false)
  })

  it('marks only the page the visitor is on', () => {
    const { unmount } = render(<SettingsSubnav current={TEAM_ROUTE} />)
    expect(screen.getByRole('link', { name: 'Equipo' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Dispositivos' }).hasAttribute('aria-current')).toBe(
      false,
    )
    expect(
      screen.getByRole('link', { name: 'Roles y permisos' }).hasAttribute('aria-current'),
    ).toBe(false)
    unmount()

    render(<SettingsSubnav current={ROLES_ROUTE} />)
    expect(
      screen.getByRole('link', { name: 'Roles y permisos' }).getAttribute('aria-current'),
    ).toBe('page')
    expect(screen.getByRole('link', { name: 'Equipo' }).hasAttribute('aria-current')).toBe(false)
  })
})
