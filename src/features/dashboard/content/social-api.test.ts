import { expect, it } from 'vitest'
import { imageIdOf } from './social-api'

it('takes the id of an image from its public path', () => {
  expect(imageIdOf('/media/content/m1/1600.webp')).toBe('m1')
  expect(imageIdOf('nope')).toBe('')
})
