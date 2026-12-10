import { describe, expect, it } from 'vitest'
import { meBody } from '../../test/me-body'
import { parseMe, readMe } from './me'

describe('parseMe', () => {
  it('reads the fields of the identity contract', () => {
    expect(parseMe(meBody())).toEqual({
      staffId: 'staff-1',
      displayName: 'Ana Ruiz',
      role: 'owner',
      permissions: ['reports.view', 'admin:settings.manage'],
      hasPin: true,
    })
  })

  it('drops fields the page does not use', () => {
    expect(Object.keys(parseMe(meBody()))).not.toContain('session')
  })

  it('leaves hasPin unknown when the body does not say', () => {
    const { has_pin: _ignored, ...body } = meBody()
    expect(parseMe(body).hasPin).toBeUndefined()
  })

  it('reads a missing permissions list as none', () => {
    const { permissions: _ignored, ...body } = meBody()
    expect(parseMe(body).permissions).toEqual([])
  })

  it.each([
    ['a non-object', null],
    ['an array', []],
    ['no display name', meBody({ display_name: undefined })],
    ['an empty display name', meBody({ display_name: '' })],
    ['a display name over 120 characters', meBody({ display_name: 'a'.repeat(121) })],
    ['no role', meBody({ role: 7 })],
    ['a role over 32 characters', meBody({ role: 'r'.repeat(33) })],
    ['no staff id', meBody({ staff_id: undefined })],
    ['permissions that are not a list', meBody({ permissions: 'all' })],
    ['a permission that is not text', meBody({ permissions: ['a', 1] })],
    ['has_pin that is not a boolean', meBody({ has_pin: 'yes' })],
  ])('refuses %s', (_label, body) => {
    expect(() => parseMe(body)).toThrow()
  })
})

describe('readMe', () => {
  it('answers the parsed body', () => {
    expect(readMe(meBody())?.displayName).toBe('Ana Ruiz')
  })

  it('answers undefined for a body that breaks the contract', () => {
    expect(readMe({ role: 'owner' })).toBeUndefined()
  })
})
