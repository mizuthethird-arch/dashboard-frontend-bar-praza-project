import { act, fireEvent, screen, within } from '@testing-library/react'

/** What the API answers to a right PIN. */
export const pinAccepted = () =>
  new Response(null, { status: 204, headers: { 'X-Pin-Confirmation': 'proof' } })

export const pinPrompt = () => screen.getByRole('dialog', { name: 'Confirma con tu PIN' })

/** Types a PIN in the open prompt, confirms it and lets the requests finish. */
export async function passPin() {
  for (const digit of '4821') {
    fireEvent.click(within(pinPrompt()).getByRole('button', { name: digit }))
  }
  fireEvent.click(within(pinPrompt()).getByRole('button', { name: 'Confirmar' }))
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
