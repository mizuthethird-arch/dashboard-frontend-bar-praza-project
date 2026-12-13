// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { NavIcon } from './nav-icons'
import { NAV_ITEMS } from './nav'

afterEach(cleanup)

describe('the sidebar icons', () => {
  it.each(NAV_ITEMS.map((item) => item.key))('draws an icon for %s', (key) => {
    const { container } = render(<NavIcon name={key} />)

    expect(container.querySelector('svg')?.children.length).toBeGreaterThan(0)
  })

  it('sizes the icon from the sidebar icon token', () => {
    const { container } = render(<NavIcon name="dashboard" />)

    expect(container.querySelector('svg')?.getAttribute('class')).toContain('--sidebar-icon')
  })
})
