// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PushToggle } from './PushToggle'
import type { PushDeps, PushEnv } from './push'

const ready: PushEnv = {
  userAgent: 'Android Chrome',
  maxTouchPoints: 5,
  standalone: false,
  serviceWorker: true,
  pushManager: true,
  notification: true,
}

function deps(
  permission: NotificationPermission,
  subscribeStatus = 201,
  deleteStatus = 204,
): PushDeps {
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(null),
    subscribe: vi.fn().mockResolvedValue({
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/x',
        keys: { p256dh: 'p', auth: 'a' },
      }),
    }),
  }
  return {
    fetcher: vi.fn((url: string, init?: RequestInit) =>
      Promise.resolve(
        url.endsWith('/vapid-key')
          ? Response.json({ public_key: 'AQID' })
          : init?.method === 'DELETE'
            ? new Response(null, { status: deleteStatus })
            : Response.json({ id: 'sub-1' }, { status: subscribeStatus }),
      ),
    ) as unknown as typeof fetch,
    requestPermission: vi.fn().mockResolvedValue(permission),
    serviceWorker: { ready: Promise.resolve({ pushManager }) } as unknown as ServiceWorkerContainer,
  }
}

/** A device with the alerts on registers again when the console opens, and only then can be tapped. */
const registered = () =>
  waitFor(() =>
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Avisos activados' }).disabled,
    ).toBe(false),
  )

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('PushToggle', () => {
  it('asks nothing until the tap, then shows the alerts as on and remembers it', async () => {
    const d = deps('granted')
    render(<PushToggle deps={d} env={ready} />)
    expect(d.requestPermission).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Activar avisos' }))
    const on = await screen.findByRole('button', { name: 'Avisos activados' })
    expect(on.getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.getItem('bp_push_staff')).toBe('sub-1')
  })

  it('turns the alerts off with the stored id, and keeps them on when that fails', async () => {
    localStorage.setItem('bp_push_staff', 'sub-9')
    const failing = deps('granted', 500, 500)
    const { unmount } = render(<PushToggle deps={failing} env={ready} />)
    await registered()
    await userEvent.click(screen.getByRole('button', { name: 'Avisos activados' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No hemos podido desactivar')
    expect(localStorage.getItem('bp_push_staff')).toBe('sub-9')
    unmount()

    const d = deps('granted')
    render(<PushToggle deps={d} env={ready} />)
    await registered()
    await userEvent.click(screen.getByRole('button', { name: 'Avisos activados' }))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Activar avisos' }).hasAttribute('disabled')).toBe(
        false,
      ),
    )
    expect(d.fetcher).toHaveBeenCalledWith('/api/v1/push/subscriptions/sub-1', { method: 'DELETE' })
    expect(localStorage.getItem('bp_push_staff')).toBeNull()
  })

  it('registers again when it opens, without asking permission', async () => {
    localStorage.setItem('bp_push_staff', 'sub-9')
    const d = deps('granted')
    render(<PushToggle deps={d} env={ready} />)
    await registered()
    expect(localStorage.getItem('bp_push_staff')).toBe('sub-1')
    expect(d.requestPermission).not.toHaveBeenCalled()
  })

  it('says so when the browser blocks the alerts or the subscription fails', async () => {
    const { unmount } = render(<PushToggle deps={deps('denied')} env={ready} />)
    await userEvent.click(screen.getByRole('button', { name: 'Activar avisos' }))
    expect((await screen.findByRole('alert')).textContent).toContain('bloqueados')
    unmount()
    render(<PushToggle deps={deps('granted', 500)} env={ready} />)
    await userEvent.click(screen.getByRole('button', { name: 'Activar avisos' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No hemos podido activar')
  })

  it.each([
    ['an iPad tab that is not installed', { ...ready, userAgent: 'iPad', pushManager: false }],
    ['a browser without push', { ...ready, pushManager: false }],
  ])('shows nothing on %s', (_name, env) => {
    const { container } = render(<PushToggle deps={deps('granted')} env={env} />)
    expect(container.childElementCount).toBe(0)
  })

  it('reads the real browser when nothing is given', () => {
    const { container } = render(<PushToggle />)
    expect(container.childElementCount).toBe(0)
  })
})
