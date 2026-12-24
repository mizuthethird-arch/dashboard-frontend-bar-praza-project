import { vi } from 'vitest'

type Reply = { status: number; body?: unknown }
type Routes = Record<string, Reply | (() => Reply)>

export const ok = (body?: unknown, status = body === undefined ? 204 : 200): Reply => ({
  status,
  body,
})

/** A refusal with the details the API puts inside its error. */
export const refused = (status: number, code: string, details: object = {}): Reply => ({
  status,
  body: { error: { code, message: 'server words', ...details } },
})

/** Answers by "METHOD path", with the query left out. A route that is not listed answers 404. */
export function stubPanelApi(routes: Routes) {
  const calls: { key: string; query: string; body: unknown }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const { pathname, searchParams } = new URL(url, 'https://bp.localhost')
      const key = `${init?.method ?? 'GET'} ${pathname}`
      calls.push({
        key,
        query: searchParams.toString(),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      })
      const route = routes[key] ?? refused(404, 'not_found')
      const { status, body } = typeof route === 'function' ? route() : route
      return new Response(body === undefined ? null : JSON.stringify(body), { status })
    }),
  )
  document.cookie = 'bp_csrf=test'
  return {
    routes,
    /** The bodies sent to "METHOD path", in order. */
    sent: (key: string) => calls.filter((call) => call.key === key).map((call) => call.body),
    queries: (key: string) => calls.filter((call) => call.key === key).map((call) => call.query),
  }
}
