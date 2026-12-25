// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { openPage } from '../../test/content-page-harness'
import { removeScrollIntoView, stubScrollIntoView } from '../../test/scroll-into-view'
import { REPORTS_CLOSE_ROUTE, REPORTS_ROUTE } from '../auth/routes'
import { PageTabs } from './PageTabs'

const TABS = [
  { href: REPORTS_ROUTE, label: 'Ventas' },
  { href: REPORTS_CLOSE_ROUTE, label: 'Cierre' },
]

const openTabs = () =>
  openPage(<PageTabs label="Informes" tabs={TABS} current={REPORTS_CLOSE_ROUTE} />)

afterEach(() => {
  cleanup()
  removeScrollIntoView()
})

describe('PageTabs', () => {
  it('brings the current tab into view once the permissions have loaded', async () => {
    const { scroll, scrolled } = stubScrollIntoView()
    openTabs()
    expect(screen.queryByRole('link')).toBeNull()
    await screen.findByRole('link', { name: 'Cierre' })
    expect(scrolled()).toEqual(['Cierre'])
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'center' })
  })

  it('is one row that scrolls sideways', async () => {
    openTabs()
    await screen.findByRole('link', { name: 'Cierre' })
    const nav = screen.getByRole('navigation', { name: 'Informes' })
    expect(nav.classList.contains('overflow-x-auto')).toBe(true)
    expect(nav.classList.contains('flex-wrap')).toBe(false)
  })
})
