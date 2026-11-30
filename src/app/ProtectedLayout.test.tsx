// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ProtectedLayout } from './ProtectedLayout'

afterEach(cleanup)

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        element: <ProtectedLayout />,
        children: [
          { path: '/a', element: <p>Page A</p> },
          { path: '/b', element: <p>Page B</p> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('the protected layout', () => {
  it('wraps the page so it arrives with the view-change motion', () => {
    renderAt('/a')

    expect(screen.getByText('Page A').parentElement?.getAttribute('data-motion')).toBe('enter')
  })

  it('draws a fresh wrapper on each page so the motion plays again', async () => {
    const router = renderAt('/a')
    const first = screen.getByText('Page A').parentElement

    await router.navigate('/b')
    const second = (await screen.findByText('Page B')).parentElement

    expect(second).not.toBe(first)
    expect(second?.getAttribute('data-motion')).toBe('enter')
  })
})
