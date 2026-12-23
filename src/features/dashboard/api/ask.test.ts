import { afterEach, describe, expect, it, vi } from 'vitest'
import { ask, bodyOf, explain, hasList } from './ask'

const isAny = (body: unknown): body is unknown => body !== undefined

function answer(body: BodyInit | null, status = 200) {
  vi.stubGlobal('document', { cookie: 'bp_csrf=test' })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status })),
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('ask', () => {
  it('gives back the body, the status and the code of a refusal', async () => {
    answer(JSON.stringify({ error: { code: 'taken' } }), 409)
    expect(await ask('/api/v1/things', 'POST', { a: 1 })).toMatchObject({
      status: 409,
      ok: false,
      code: 'taken',
    })
    answer('not json')
    expect(await ask('/api/v1/things')).toEqual({
      status: 200,
      ok: true,
      body: undefined,
      code: '',
    })
  })

  it('throws when nothing answers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(ask('/api/v1/things')).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('bodyOf', () => {
  it.each([
    [400, 'invalid'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [500, 'server'],
  ])('throws for a %i', (status, kind) => {
    const failed = { status, ok: false, body: {}, code: '' }
    expect(() => bodyOf(failed, isAny)).toThrow(expect.objectContaining({ kind }))
  })

  it('throws for a body with another shape', () => {
    const odd = { status: 200, ok: true, body: undefined, code: '' }
    expect(() => bodyOf(odd, isAny)).toThrow(expect.objectContaining({ kind: 'contract' }))
  })
})

describe('explain', () => {
  it('throws the words only for a code it knows', () => {
    const refusal = { status: 409, ok: false, body: {}, code: 'taken' }
    expect(() => explain(refusal, { taken: 'Ocupado.' })).toThrow('Ocupado.')
    expect(() => explain(refusal, {})).not.toThrow()
    expect(() => explain({ ...refusal, code: 'toString' }, {})).not.toThrow()
  })
})

describe('hasList', () => {
  const isText = (item: unknown): item is string => typeof item === 'string'

  it('asks for an object with a list of items that pass', () => {
    const check = hasList('items', isText)
    expect(check({ items: ['a'] })).toBe(true)
    expect(check({ items: [1] })).toBe(false)
    expect(check({ items: 'a' })).toBe(false)
    expect(check(null)).toBe(false)
  })
})
