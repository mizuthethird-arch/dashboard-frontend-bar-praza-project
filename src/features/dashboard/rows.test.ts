import { describe, expect, it } from 'vitest'
import { rowsOf } from './rows'

const readText = (row: unknown) => (typeof row === 'string' && row !== '' ? row : undefined)
const identity = (item: string) => item

describe('the rows of a list in an answer', () => {
  it('returns the rows the reader accepts, in their order', () => {
    expect(rowsOf({ items: ['b', 'a'] }, 'items', 5, readText, identity)).toEqual(['b', 'a'])
  })

  it('returns an empty list for an empty list', () => {
    expect(rowsOf({ items: [] }, 'items', 5, readText, identity)).toEqual([])
  })

  it('accepts a list of exactly the cap', () => {
    expect(rowsOf({ items: ['a', 'b'] }, 'items', 2, readText, identity)).toEqual(['a', 'b'])
  })

  it('is undefined when the answer is not an object or has no list under the key', () => {
    expect(rowsOf(null, 'items', 5, readText, identity)).toBeUndefined()
    expect(rowsOf('items', 'items', 5, readText, identity)).toBeUndefined()
    expect(rowsOf({ other: ['a'] }, 'items', 5, readText, identity)).toBeUndefined()
  })

  it('is undefined when the list is not an array', () => {
    expect(rowsOf({ items: 'a' }, 'items', 5, readText, identity)).toBeUndefined()
  })

  it('is undefined when the list is over its cap', () => {
    expect(rowsOf({ items: ['a', 'b'] }, 'items', 1, readText, identity)).toBeUndefined()
  })

  it('is undefined when one row is refused', () => {
    expect(rowsOf({ items: ['a', 3] }, 'items', 5, readText, identity)).toBeUndefined()
    expect(rowsOf({ items: ['a', ''] }, 'items', 5, readText, identity)).toBeUndefined()
  })

  it('is undefined when two rows share an identity', () => {
    expect(rowsOf({ items: ['a', 'a'] }, 'items', 5, readText, identity)).toBeUndefined()
  })
})
