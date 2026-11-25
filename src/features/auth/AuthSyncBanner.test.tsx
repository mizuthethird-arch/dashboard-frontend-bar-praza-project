// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { holdMove, releaseHeld } from './auth-sync'
import { AuthSyncBanner } from './AuthSyncBanner'

afterEach(() => {
  cleanup()
  releaseHeld()
})

describe('the banner for a sign-in that happened in another tab', () => {
  it('renders nothing while no move is held', () => {
    const { container } = render(<AuthSyncBanner />)

    expect(container.innerHTML).toBe('')
  })

  it('says a sign-in happened elsewhere and offers to continue, as a status message', () => {
    holdMove(vi.fn())
    render(<AuthSyncBanner />)

    expect(screen.getByRole('status').textContent).toContain('Sesión iniciada en otra pestaña')
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeTruthy()
  })

  it('runs the held move once when continued, then goes away', async () => {
    const resume = vi.fn()
    holdMove(resume)
    render(<AuthSyncBanner />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(resume).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('is reached by the keyboard', async () => {
    holdMove(vi.fn())
    render(<AuthSyncBanner />)
    const user = userEvent.setup()

    await user.tab()

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Continuar' }))
  })
})
