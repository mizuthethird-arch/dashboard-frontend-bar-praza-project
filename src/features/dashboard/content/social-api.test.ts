// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { json, stubContentApi } from '../../../test/content-api'
import { archivePost, imageIdOf, loadArchivedPosts } from './social-api'

const ARCHIVED = '/api/v1/social/posts?archived=true'
const POST = {
  id: 'p1',
  caption: 'Caldo',
  image_id: 'm1',
  scheduled_at: '2026-12-11T12:00:00.000Z',
  status: 'published',
  last_error: null,
  archived_at: '2026-12-12T10:00:00.000Z',
}

afterEach(() => vi.unstubAllGlobals())

it('takes the id of an image from its public path', () => {
  expect(imageIdOf('/media/content/m1/1600.webp')).toBe('m1')
  expect(imageIdOf('nope')).toBe('')
})

it('archives a post by its id', async () => {
  const fetcher = stubContentApi({
    'DELETE /api/v1/social/posts/a%2Fb': () => new Response(null, { status: 204 }),
  })
  await archivePost('a/b')
  expect(fetcher.mock.calls.map(([url, init]) => [init?.method, url])).toEqual([
    ['DELETE', '/api/v1/social/posts/a%2Fb'],
  ])
})

it('loads the archived posts with their date', async () => {
  stubContentApi({ [`GET ${ARCHIVED}`]: json({ items: [POST] }) })
  expect(await loadArchivedPosts()).toEqual([POST])
})

it.each([
  ['an answer out of contract', json({ items: [{ id: 1 }] }), 'contract'],
  ['a failed request', json({}, 500), 'server'],
])('refuses %s', async (_name, answer, kind) => {
  stubContentApi({ [`GET ${ARCHIVED}`]: answer })
  await expect(loadArchivedPosts()).rejects.toMatchObject({ kind })
})
