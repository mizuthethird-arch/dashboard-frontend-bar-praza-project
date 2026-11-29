// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { SettingsSubnav } from './SettingsSubnav'
import { DEVICES_ROUTE, TEAM_ROUTE } from '../auth/routes'

afterEach(cleanup)

describe('the settings subnav', () => {
  it('reaches the team page and the devices page from either one', () => {
    render(<SettingsSubnav current={TEAM_ROUTE} />)

    const nav = within(screen.getByRole('navigation', { name: 'Subsecciones' }))
    expect(nav.getByRole('link', { name: 'Equipo' }).getAttribute('href')).toBe(TEAM_ROUTE)
    expect(nav.getByRole('link', { name: 'Dispositivos' }).getAttribute('href')).toBe(DEVICES_ROUTE)
  })

  it('marks only the page the visitor is on', () => {
    const { unmount } = render(<SettingsSubnav current={TEAM_ROUTE} />)
    expect(screen.getByRole('link', { name: 'Equipo' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Dispositivos' }).hasAttribute('aria-current')).toBe(
      false,
    )
    unmount()

    render(<SettingsSubnav current={DEVICES_ROUTE} />)
    expect(screen.getByRole('link', { name: 'Dispositivos' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(screen.getByRole('link', { name: 'Equipo' }).hasAttribute('aria-current')).toBe(false)
  })
})
