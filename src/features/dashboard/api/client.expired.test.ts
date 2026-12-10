import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDashboardApi } from './client'
import { onSessionExpired, sessionConfirmed } from '../../../shared/api/session-expired'

const status = (code: number) => async () => new Response(null, { status: code })

afterEach(() => {
  sessionConfirmed()
})

describe('a dashboard call that finds the session gone', () => {
  it('reports the expiry once for two 401s', async () => {
    const handler = vi.fn()
    const stop = onSessionExpired(handler)
    const api = createDashboardApi('live', status(401))
    await expect(api.today()).rejects.toMatchObject({ kind: 'unauthorized' })
    await expect(api.orders()).rejects.toMatchObject({ kind: 'unauthorized' })
    stop()
    expect(handler).toHaveBeenCalledOnce()
  })

  it('never reports a 403 as an expiry', async () => {
    const handler = vi.fn()
    const stop = onSessionExpired(handler)
    await expect(createDashboardApi('live', status(403)).today()).rejects.toMatchObject({
      kind: 'forbidden',
    })
    stop()
    expect(handler).not.toHaveBeenCalled()
  })
})
