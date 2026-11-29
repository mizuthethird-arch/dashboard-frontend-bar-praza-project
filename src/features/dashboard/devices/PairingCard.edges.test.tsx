// @vitest-environment jsdom
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PairingCard } from './PairingCard'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the pairing card kind', () => {
  it('keeps the kind it had when the select is given a value the page does not make', async () => {
    const bodies: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_path: string, init: RequestInit = {}) => {
        bodies.push(JSON.parse(init.body as string))
        return new Response(
          JSON.stringify({
            code: '482917',
            expires_at: new Date(Date.now() + 600_000).toISOString(),
          }),
          {
            status: 201,
          },
        )
      }),
    )
    render(<PairingCard nameRef={createRef<HTMLInputElement>()} onSessionEnded={() => undefined} />)

    fireEvent.change(screen.getByLabelText('Uso'), { target: { value: 'bar_tablet' } })
    fireEvent.change(screen.getByLabelText('Nombre del dispositivo'), {
      target: { value: 'Barra' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generar código' }))

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({ kind: 'console_tablet', name: 'Barra' })
  })
})
