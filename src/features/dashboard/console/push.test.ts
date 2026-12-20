// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import {
  browserDeps,
  currentEnv,
  disablePush,
  enablePush,
  supportOf,
  urlBase64ToBytes,
  type PushDeps,
  type PushEnv,
} from './push'

const IPAD =
  'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Tablet) AppleWebKit/537.36 Chrome/140.0 Safari/537.36'
const full: PushEnv = {
  userAgent: ANDROID,
  maxTouchPoints: 5,
  standalone: false,
  serviceWorker: true,
  pushManager: true,
  notification: true,
}

describe('supportOf', () => {
  it('is ready on an Android tablet', () => expect(supportOf(full)).toBe('ready'))
  it('needs the app installed on an iPad tab', () => {
    expect(supportOf({ ...full, userAgent: IPAD, pushManager: false })).toBe('needs_install')
  })
  it('treats an iPad that looks like a Mac the same way, and a Mac desktop as normal', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15'
    expect(supportOf({ ...full, userAgent: mac })).toBe('needs_install')
    expect(supportOf({ ...full, userAgent: mac, maxTouchPoints: 0 })).toBe('ready')
  })
  it('is ready on the installed iPad app', () => {
    expect(supportOf({ ...full, userAgent: IPAD, standalone: true })).toBe('ready')
  })
  it.each(['serviceWorker', 'pushManager', 'notification'] as const)(
    'is unsupported without %s',
    (name) => {
      expect(supportOf({ ...full, [name]: false })).toBe('unsupported')
    },
  )
})

describe('browser helpers', () => {
  it('reads the browser and wires fetch, the permission prompt and the service worker', async () => {
    expect(currentEnv().userAgent).toBe(navigator.userAgent)
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })
    expect(currentEnv().standalone).toBe(true)
    Reflect.deleteProperty(navigator, 'standalone')
    vi.stubGlobal('Notification', { requestPermission: () => Promise.resolve('granted') })
    Object.defineProperty(navigator, 'serviceWorker', { value: { ready: 1 }, configurable: true })
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
    vi.stubGlobal('fetch', fetchMock)
    const deps = browserDeps()
    expect(await deps.requestPermission()).toBe('granted')
    await deps.fetcher('/x', { method: 'GET' })
    expect(fetchMock).toHaveBeenCalledWith('/x', { method: 'GET' })
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'serviceWorker')
  })

  it('decodes url-safe base64 without padding', () => {
    expect([...urlBase64ToBytes('AQID')]).toEqual([1, 2, 3])
    expect([...urlBase64ToBytes('-_8')]).toEqual([251, 255])
  })
})

function makeDeps(answers: Response[] = [], permission: NotificationPermission = 'granted') {
  const subscription = {
    toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } }),
  }
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(null),
    subscribe: vi.fn().mockResolvedValue(subscription),
  }
  const queue = [...answers]
  const fetcher = vi.fn((url: string) =>
    Promise.resolve(
      url.endsWith('/vapid-key')
        ? Response.json({ public_key: 'AQID' })
        : (queue.shift() ?? Response.json({ id: 'sub-1' }, { status: 201 })),
    ),
  )
  const deps: PushDeps = {
    fetcher: fetcher as unknown as typeof fetch,
    requestPermission: vi.fn().mockResolvedValue(permission),
    serviceWorker: { ready: Promise.resolve({ pushManager }) } as unknown as ServiceWorkerContainer,
  }
  return { deps, fetcher, pushManager }
}

describe('enablePush', () => {
  it('subscribes the tablet as a staff device with the CSRF token', async () => {
    document.cookie = 'bp_csrf=tok%201'
    const { deps, fetcher, pushManager } = makeDeps()
    expect(await enablePush(deps)).toEqual({ ok: true, id: 'sub-1' })
    expect([
      ...(pushManager.subscribe.mock.calls[0]?.[0].applicationServerKey as Uint8Array),
    ]).toEqual([1, 2, 3])
    const call = fetcher.mock.calls.find(
      ([url]) => url === '/api/v1/push/subscriptions',
    ) as unknown as [string, RequestInit]
    expect(call[1].headers).toMatchObject({ 'X-CSRF-Token': 'tok 1' })
    expect(JSON.parse(String(call[1].body))).toEqual({
      kind: 'staff',
      locale: 'es',
      subscription: { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } },
    })
    document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  })

  it('sends an empty token when there is no CSRF cookie, and reuses an existing browser subscription', async () => {
    document.cookie = 'bp_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
    const { deps, fetcher, pushManager } = makeDeps()
    pushManager.getSubscription.mockResolvedValue({
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/old',
        keys: { p256dh: 'p', auth: 'a' },
      }),
    })
    expect((await enablePush(deps)).ok).toBe(true)
    expect(pushManager.subscribe).not.toHaveBeenCalled()
    const call = fetcher.mock.calls.find(
      ([url]) => url === '/api/v1/push/subscriptions',
    ) as unknown as [string, RequestInit]
    expect(call[1].headers).toMatchObject({ 'X-CSRF-Token': '' })
  })

  it.each(['denied', 'default'] as const)('stops when the permission is %s', async (permission) => {
    const { deps, fetcher } = makeDeps([], permission)
    expect(await enablePush(deps)).toEqual({ ok: false, reason: 'denied' })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('fails on a refused subscribe, a missing id, a missing key or a network error', async () => {
    expect(await enablePush(makeDeps([Response.json({}, { status: 403 })]).deps)).toEqual({
      ok: false,
      reason: 'failed',
    })
    expect(await enablePush(makeDeps([Response.json({}, { status: 201 })]).deps)).toEqual({
      ok: false,
      reason: 'failed',
    })
    const noKey = makeDeps()
    noKey.fetcher.mockResolvedValueOnce(Response.json({}))
    expect(await enablePush(noKey.deps)).toEqual({ ok: false, reason: 'failed' })
    const offline = makeDeps()
    offline.fetcher.mockRejectedValue(new Error('offline'))
    expect(await enablePush(offline.deps)).toEqual({ ok: false, reason: 'failed' })
  })
})

describe('disablePush', () => {
  it('counts a deleted or already gone subscription as removed, anything else as not done', async () => {
    expect(await disablePush(makeDeps([new Response(null, { status: 204 })]).deps, 'a')).toBe(true)
    expect(await disablePush(makeDeps([new Response(null, { status: 404 })]).deps, 'a')).toBe(true)
    expect(await disablePush(makeDeps([new Response(null, { status: 500 })]).deps, 'a')).toBe(false)
    const offline = makeDeps()
    offline.fetcher.mockRejectedValue(new Error('offline'))
    expect(await disablePush(offline.deps, 'a')).toBe(false)
  })
})
