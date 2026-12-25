// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { json, NOTICE, stubContentApi } from '../../../test/content-api'
import { archiveAnnouncement, loadArchivedAnnouncements } from './content-api'

const ARCHIVED = '/api/v1/content/announcements?archived=true'

afterEach(() => vi.unstubAllGlobals())

it('archives an announcement by its id', async () => {
  const fetcher = stubContentApi({
    'DELETE /api/v1/announcements/a%2Fb': () => new Response(null, { status: 204 }),
  })
  await archiveAnnouncement('a/b')
  expect(fetcher.mock.calls.map(([url, init]) => [init?.method, url])).toEqual([
    ['DELETE', '/api/v1/announcements/a%2Fb'],
  ])
})

it('loads the archived announcements with their date', async () => {
  const old = { ...NOTICE, active: false, archived_at: '2026-12-12T10:00:00.000Z' }
  stubContentApi({ [`GET ${ARCHIVED}`]: json({ items: [old] }) })
  expect(await loadArchivedAnnouncements()).toEqual([old])
})

it.each([
  ['an answer out of contract', json({ items: [{ id: 1 }] }), 'contract'],
  ['a failed request', json({}, 500), 'server'],
])('refuses %s', async (_name, answer, kind) => {
  stubContentApi({ [`GET ${ARCHIVED}`]: answer })
  await expect(loadArchivedAnnouncements()).rejects.toMatchObject({ kind })
})
