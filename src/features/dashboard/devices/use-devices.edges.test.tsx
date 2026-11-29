// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { loadDevices, type Device, type ListOutcome } from './devices'
import { useDevices } from './use-devices'

vi.mock('./devices', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./devices')>()),
  loadDevices: vi.fn(),
}))

const DEVICE: Device = {
  id: '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f',
  name: 'Tablet barra',
  kind: 'console_tablet',
  online: true,
  lastSeenAt: null,
  revoked: false,
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('the device list hook', () => {
  it('keeps the answer that came last of two requests, not the older one', async () => {
    const older = deferred<ListOutcome>()
    const newer = deferred<ListOutcome>()
    vi.mocked(loadDevices).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
    const { result } = renderHook(() => useDevices())

    act(() => result.current.reload())
    await act(async () => newer.resolve({ ok: true, devices: [] }))
    await act(async () => older.resolve({ ok: true, devices: [DEVICE] }))

    expect(result.current.listing).toMatchObject({ status: 'ready', devices: [] })
  })

  it('drops a device the API has just disconnected from a list on screen', async () => {
    vi.mocked(loadDevices).mockResolvedValueOnce({ ok: true, devices: [DEVICE] })
    const { result } = renderHook(() => useDevices())
    await waitFor(() => expect(result.current.listing.status).toBe('ready'))

    act(() => result.current.forget(DEVICE.id))

    expect(result.current.listing).toMatchObject({ status: 'ready', devices: [] })
  })

  it('leaves a list that is still loading as it is when a device is forgotten', () => {
    vi.mocked(loadDevices).mockReturnValueOnce(new Promise(() => undefined))
    const { result } = renderHook(() => useDevices())

    act(() => result.current.forget(DEVICE.id))

    expect(result.current.listing).toEqual({ status: 'loading' })
  })
})
