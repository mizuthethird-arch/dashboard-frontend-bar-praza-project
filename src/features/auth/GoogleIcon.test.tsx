// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { GoogleIcon } from './GoogleIcon'

afterEach(() => {
  cleanup()
})

describe('GoogleIcon', () => {
  it('draws the four Google colours and is hidden from assistive technology', () => {
    const { container } = render(<GoogleIcon />)

    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelectorAll('path')).toHaveLength(4)
  })
})
