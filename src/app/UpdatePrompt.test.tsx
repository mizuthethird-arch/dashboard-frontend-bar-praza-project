// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UpdatePrompt } from './UpdatePrompt'

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

function renderWithWorker() {
  let announce: (reload: () => void) => void = () => {}
  const register = vi.fn((onUpdateReady: (reload: () => void) => void) => {
    announce = onUpdateReady
  })
  const reload = vi.fn()
  render(<UpdatePrompt register={register} />)
  return { register, reload, newVersion: () => act(() => announce(reload)) }
}

describe('UpdatePrompt', () => {
  it('shows nothing while no new version waits', () => {
    const { register } = renderWithWorker()

    expect(register).toHaveBeenCalled()
    expect(screen.queryByText('Nueva versión disponible')).toBeNull()
  })

  it('shows the toast with Recargar when a new version waits, and never reloads by itself', () => {
    const { reload, newVersion } = renderWithWorker()

    newVersion()

    expect(screen.getByRole('status').textContent).toContain('Nueva versión disponible')
    expect(screen.getByRole('button', { name: 'Recargar' })).not.toBeNull()
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads when Recargar is pressed', async () => {
    const { reload, newVersion } = renderWithWorker()
    newVersion()

    await userEvent.click(screen.getByRole('button', { name: 'Recargar' }))

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload while a dialog is open, and keeps the toast', async () => {
    const { reload, newVersion } = renderWithWorker()
    newVersion()
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.append(dialog)

    await userEvent.click(screen.getByRole('button', { name: 'Recargar' }))

    expect(reload).not.toHaveBeenCalled()
    expect(screen.queryByText('Nueva versión disponible')).not.toBeNull()
  })
})
