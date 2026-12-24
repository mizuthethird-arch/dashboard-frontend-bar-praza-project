// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createErrorReporter, watchErrors } from './report-errors'

const fetcher = vi.fn()
const bodies = () =>
  fetcher.mock.calls.map(
    ([, init]) => JSON.parse(String((init as RequestInit).body)) as Record<string, string>,
  )

beforeEach(() => {
  fetcher.mockReset().mockResolvedValue(new Response(null, { status: 204 }))
  window.fetch = fetcher
  window.history.replaceState(null, '', '/auth/magic?next=1#token=secret')
})

describe('the errors of the panel', () => {
  it('sends the message and the path, without cookies, query or token', () => {
    createErrorReporter(window)(new Error('boom'))
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/v1/analytics/errors')
    expect(init.credentials).toBe('omit')
    expect(bodies()[0]).toMatchObject({ app: 'panel', message: 'boom', page: '/auth/magic' })
    expect(JSON.stringify(bodies()[0])).not.toContain('secret')
  })

  it('cuts long texts to what the API takes', () => {
    const error = new Error('m'.repeat(400))
    error.stack = 's'.repeat(4000)
    createErrorReporter(window)(error)
    expect(bodies()[0].message).toHaveLength(300)
    expect(bodies()[0].stack).toHaveLength(3000)
  })

  it('copes with what is not an error, or has no message or stack', () => {
    const report = createErrorReporter(window)
    const bare = new Error('')
    delete bare.stack
    report(bare)
    report('text')
    expect(bodies()[0]).toMatchObject({ message: 'error', stack: '' })
    expect(bodies()[1]).toMatchObject({ message: 'text' })
  })

  it('sends five at most and never fails by itself', async () => {
    fetcher.mockRejectedValue(new TypeError('offline'))
    const report = createErrorReporter(window)
    for (let count = 0; count < 9; count += 1) report(new Error('again'))
    await Promise.resolve()
    expect(fetcher).toHaveBeenCalledTimes(5)
  })

  it('hears what nobody caught', () => {
    watchErrors(window)
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('thrown') }))
    window.dispatchEvent(new ErrorEvent('error', { message: 'only text' }))
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'rejected' }))
    expect(bodies().map((body) => body.message)).toEqual(['thrown', 'only text', 'rejected'])
  })
})
