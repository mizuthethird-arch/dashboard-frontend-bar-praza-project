// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InstallHint } from './InstallHint'

function standalone(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('InstallHint', () => {
  it('shows nothing when the console already runs as an installed app', () => {
    standalone(true)
    render(<InstallHint />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows the manual steps in the browser menu when the browser offers no install prompt', () => {
    standalone(false)
    render(<InstallHint />)
    expect(screen.getByRole('status').textContent).toContain('Añadir a pantalla de inicio')
    expect(screen.queryByRole('button', { name: 'Instalar' })).toBeNull()
  })

  it('offers an Instalar button once the browser sends its install prompt and calls it', async () => {
    standalone(false)
    render(<InstallHint />)
    const prompt = vi.fn().mockResolvedValue(undefined)
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt })
    act(() => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Instalar' }))
    expect(prompt).toHaveBeenCalledOnce()
  })

  it('hides after Ahora no', async () => {
    standalone(false)
    render(<InstallHint />)
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('hides itself when the app gets installed', () => {
    standalone(false)
    render(<InstallHint />)
    act(() => {
      fireEvent(window, new Event('appinstalled'))
    })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('treats the iOS standalone flag as installed', () => {
    standalone(false)
    vi.stubGlobal('navigator', { ...navigator, standalone: true })
    render(<InstallHint />)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
