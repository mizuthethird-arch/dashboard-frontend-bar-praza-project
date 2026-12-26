// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { DASHBOARD_ROUTE } from '../auth/routes'
import { Sidebar } from './Sidebar'

afterEach(cleanup)

/** The filled bar around the status text at the top of the menu. */
function bar(accepting: boolean): HTMLElement {
  render(
    <Sidebar current={DASHBOARD_ROUTE} me={undefined} accepting={accepting} onLogout={() => {}} />,
    { wrapper: MemoryRouter },
  )
  const filled = screen
    .getByText(accepting ? 'Pedidos abiertos' : 'Pedidos pausados')
    .closest<HTMLElement>('.bg-olive, .bg-vino')
  if (!filled) throw new Error('The status has no fill')
  return filled
}

describe('the top of the menu', () => {
  it.each([
    ['open', true, 'bg-olive', 'bg-vino'],
    ['paused', false, 'bg-vino', 'bg-olive'],
  ])('shows the status as a plain bar when %s', (_, accepting, fill, other) => {
    const { className, classList } = bar(accepting)

    expect(classList.contains(fill)).toBe(true)
    expect(classList.contains(other)).toBe(false)
    // As high as the button is drawn: its least height, or this padding, line and border around it.
    // The border only takes room, the fill shows through it.
    expect([...classList]).toEqual(
      expect.arrayContaining([
        'min-h-[var(--control-min-height)]',
        'py-4',
        '[font:var(--text-caption)]',
      ]),
    )
    expect(className).toMatch(/\b(?:text|justify)-center\b/)
    // From edge to edge, square, with no border to be seen and no shadow.
    expect(className).not.toMatch(/\bm[xlr]-|\bw-fit\b|\bmax-w-/)
    expect(className).not.toMatch(/\b(?:rounded|shadow|outline|ring|bg-clip)(?!-(?:none|0)\b)/)
    const borders = [...classList].filter((name) => /(?:^|:)border/.test(name))
    expect(borders).toHaveLength(2)
    expect(borders).toContain('border-transparent')
    expect(borders.join(' ')).toMatch(/\bborder-(?:y-)?\[length:var\(--line-hair\)\]/)
  })

  it('has a status that is no button, with sizes and colours from tokens only', () => {
    const status = bar(false)

    expect(status.closest('a, button, [role], [tabindex]')).toBeNull()
    expect(status.className).not.toMatch(/hover:|active:|focus|transition|cursor-pointer/)
    expect(status.className).not.toMatch(/\[[^\]]*(?:#|\d(?:px|rem|em|%))/)
  })

  it('centres the wordmark', () => {
    bar(true)
    const wordmark = screen.getByRole('link', { name: 'Bar Praza, ir a Resumen' })
    expect(wordmark.className).toMatch(/\b(?:text|items|justify)-center\b/)
  })
})
