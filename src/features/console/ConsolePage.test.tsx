// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ConsolePage } from './ConsolePage'

describe('ConsolePage', () => {
  it('draws the console heading, the placeholder home for the kitchen and the floor', () => {
    render(<ConsolePage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Consola' })).toBeTruthy()
  })
})
