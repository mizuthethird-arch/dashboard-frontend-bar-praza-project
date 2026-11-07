// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import App from './App'

afterEach(cleanup)

describe('App', () => {
  it('mounts the router and lands on the login page', async () => {
    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
  })
})
