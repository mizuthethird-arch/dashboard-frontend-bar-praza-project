// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ApiError } from './api/client'
import { HoursCard } from './HoursCard'

afterEach(cleanup)

const HOURS = { groups: [{ label: 'Lun–Jue', text: '[HORARIO]' }] }

function card(overrides: Partial<Parameters<typeof HoursCard>[0]> = {}) {
  const props = {
    hours: HOURS,
    hoursError: undefined,
    settings: { minPrepMinutes: 20 },
    settingsError: undefined,
    onRetryHours: vi.fn(),
    onRetrySettings: vi.fn(),
    ...overrides,
  }
  render(<HoursCard {...props} />, { wrapper: MemoryRouter })
  return props
}

describe('the hours card', () => {
  it('shows the groups and the preparation time when both have loaded', () => {
    card()

    expect(screen.getByText('Lun–Jue')).toBeTruthy()
    expect(screen.getByText('20 minutos')).toBeTruthy()
  })

  it('says no hours are published when the list is empty', () => {
    card({ hours: { groups: [] } })

    expect(screen.getByText('No hay horario publicado')).toBeTruthy()
  })

  it('retries the hours on their own when only they fail', () => {
    const props = card({ hours: undefined, hoursError: new ApiError('server') })

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(props.onRetryHours).toHaveBeenCalledTimes(1)
    expect(screen.getByText('20 minutos')).toBeTruthy()
  })

  it('shows the hours while only the preparation time fails, and retries that part', () => {
    const props = card({ settings: undefined, settingsError: new ApiError('network') })

    expect(screen.getByText('Lun–Jue')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(props.onRetrySettings).toHaveBeenCalledTimes(1)
  })

  it('says a refused preparation time is not theirs to see', () => {
    card({ settings: undefined, settingsError: new ApiError('forbidden') })

    expect(screen.getByText('No tienes permiso para ver el tiempo de preparación.')).toBeTruthy()
  })
})
