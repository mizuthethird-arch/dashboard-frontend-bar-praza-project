import { describe, expect, it } from 'vitest'
import { PROFILE } from '../../../test/bar-api'
import { changesOf, errorsOf, normalPhone, toForm } from './bar-form'

describe('the bar data form', () => {
  it('shows an empty field for a missing value', () => {
    expect(toForm(PROFILE)).toMatchObject({ legal_name: '', city: 'Lugo' })
  })

  it('has no changes until a value differs', () => {
    expect(changesOf(toForm(PROFILE), PROFILE)).toEqual({})
  })

  it('trims, empties to null and writes the phone in E.164', () => {
    const form = {
      ...toForm(PROFILE),
      city: '  Vigo ',
      address_line: ' ',
      phone_e164: '600 22 33 44',
    }
    expect(changesOf(form, PROFILE)).toEqual({
      city: 'Vigo',
      address_line: null,
      phone_e164: '+34600223344',
    })
  })

  it.each([
    ['600-111-222', '+34600111222'],
    ['+351 912 345 678', '+351912345678'],
    ['(981) 12.34.56', '+34981123456'],
  ])('reads the phone %s', (typed, expected) => {
    expect(normalPhone(typed)).toBe(expected)
  })

  it('accepts a good form', () => {
    expect(errorsOf(toForm(PROFILE))).toEqual({})
  })

  it('names what is wrong', () => {
    const form = {
      ...toForm(PROFILE),
      name: ' ',
      phone_e164: '12',
      maps_url: 'maps.app',
      instagram_url: 'http://instagram.com/x',
      facebook_url: 'javascript:alert(1)',
    }
    expect(Object.keys(errorsOf(form))).toEqual([
      'name',
      'phone_e164',
      'maps_url',
      'instagram_url',
      'facebook_url',
    ])
  })
})
