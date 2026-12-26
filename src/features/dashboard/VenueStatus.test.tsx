// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { VenueStatus } from './api/contracts'
import { VenueBadge } from './VenueStatus'

afterEach(cleanup)

const OPEN: VenueStatus = {
  acceptingOrders: true,
  paused: false,
  pause: null,
  openNow: true,
  closesAt: null,
  demoMode: false,
}
const PAUSED: VenueStatus = {
  ...OPEN,
  paused: true,
  pause: { until: '2026-12-11T16:23:00.000Z', reason: null, by: 'Ana Ruiz' },
}

/** The filled block around the status text. */
function block(status: VenueStatus, full: boolean): HTMLElement {
  render(<VenueBadge status={status} error={undefined} full={full} onRetry={() => {}} />)
  const filled = screen
    .getByText(/PEDIDOS (ABIERTOS|PAUSADOS)/)
    .closest<HTMLElement>('.bg-olive, .bg-vino')
  if (!filled) throw new Error('The status has no fill')
  return filled
}

describe.each([
  ['beside the button', false],
  ['on the phone', true],
])('the order status %s', (_, full) => {
  it.each([
    ['open', OPEN, 'bg-olive', 'bg-vino'],
    ['paused', PAUSED, 'bg-vino', 'bg-olive'],
  ])('has the height, border and shadow of the button when %s', (_state, status, fill, other) => {
    const classes = [...block(status, full).classList]

    expect(classes).toEqual(
      expect.arrayContaining([
        fill,
        'min-h-[var(--control-min-height)]',
        'border-[length:var(--line-hair)]',
        'border-ink',
        'shadow-block',
      ]),
    )
    expect(classes).not.toContain(other)
  })

  it('is no button and takes its sizes and colours from tokens only', () => {
    const status = block(PAUSED, full)

    expect(status.closest('a, button, [role], [tabindex]')).toBeNull()
    expect(status.className).not.toMatch(/hover:|active:|focus|transition|cursor-pointer/)
    expect(status.className).not.toMatch(/\[[^\]]*(?:#|\d(?:px|rem|em|%))/)
  })
})
