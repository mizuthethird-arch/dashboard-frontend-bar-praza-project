// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { ApprovalDialog } from './ApprovalDialog'
import type { Approval } from './approvals-api'
import { PendingApprovals } from './PendingApprovals'

const LIST = 'GET /api/v1/approvals'
const DECIDE = 'POST /api/v1/approvals/a1/decide'
const APPROVAL: Approval = {
  id: 'a1',
  action: 'comp',
  order_id: 'o1',
  order_number: 'M-4',
  detail: '2× Albariño',
  requested_by_name: 'Brais',
  created_at: '2026-12-13T12:00:00.000Z',
  expires_at: '2026-12-13T12:10:00.000Z',
}
const PEOPLE = [
  { id: 'ana', name: 'Ana' },
  { id: 'uxia', name: 'Uxía' },
]
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const pin = () => screen.getByLabelText<HTMLInputElement>('PIN de quien aprueba')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(answer = ok({}), approvers = PEOPLE) {
  const api = stubPanelApi({ [DECIDE]: answer })
  const onApproved = vi.fn()
  const onClosed = vi.fn()
  render(
    <ApprovalDialog
      approval={APPROVAL}
      approvers={approvers}
      onApproved={onApproved}
      onClosed={onClosed}
    />,
  )
  return { ...api, onApproved, onClosed, user: userEvent.setup() }
}

describe('the approval dialog', () => {
  it('approves with the PIN of the person picked', async () => {
    const { sent, onApproved, user } = open()
    expect(screen.getByRole('dialog', { name: 'Aprobar invitación de Brais' })).toBeTruthy()
    await user.selectOptions(screen.getByLabelText('Quién aprueba'), 'Uxía')
    await user.type(pin(), '4321')
    await user.click(button('Aprobar'))
    await waitFor(() => expect(onApproved).toHaveBeenCalled())
    expect(sent(DECIDE)).toEqual([{ decision: 'approve', approver_id: 'uxia', pin: '4321' }])
  })

  it('asks for a whole PIN before it sends anything', async () => {
    const { sent, user } = open()
    await user.type(pin(), '12')
    await user.click(button('Aprobar'))
    expect(screen.getByRole('alert').textContent).toBe('El PIN tiene de 4 a 8 cifras.')
    expect(sent(DECIDE)).toHaveLength(0)
  })

  it.each([
    [refused(401, 'wrong_pin', { attempts_left: 3 }), 'PIN incorrecto. Quedan 3 intentos.'],
    [refused(401, 'wrong_pin', { attempts_left: 1 }), 'PIN incorrecto. Queda 1 intento.'],
    [
      refused(423, 'locked', { locked_until: '2026-12-13T12:15:00.000Z' }),
      'PIN bloqueado hasta las 13:15.',
    ],
    [refused(423, 'locked'), 'PIN bloqueado. Inténtalo más tarde.'],
    [refused(403, 'not_allowed_to_approve'), 'Esta persona no puede aprobarlo.'],
    [refused(500, 'internal'), 'El servidor no ha podido responder.'],
  ])('empties the PIN and says why it was refused', async (answer, words) => {
    const { onApproved, user } = open(answer)
    await user.type(pin(), '1234')
    await user.click(button('Aprobar'))
    expect((await screen.findByRole('alert')).textContent).toBe(words)
    expect(pin().value).toBe('')
    expect(onApproved).not.toHaveBeenCalled()
  })

  it.each([
    [refused(410, 'approval_expired'), /ha caducado/],
    [refused(409, 'already_decided'), /ya respondió/],
    [refused(409, 'action_refused'), /El pedido ha cambiado/],
  ])('only offers to close a request that is over', async (answer, words) => {
    const { onClosed, user } = open(answer)
    await user.type(pin(), '1234')
    await user.click(button('Aprobar'))
    expect((await screen.findByRole('alert')).textContent).toMatch(words)
    expect(screen.queryByLabelText('PIN de quien aprueba')).toBeNull()
    await user.click(button('Cerrar'))
    expect(onClosed).toHaveBeenCalled()
  })

  it('rejects without a PIN', async () => {
    const { sent, onClosed, user } = open()
    await user.click(button('Rechazar'))
    await waitFor(() => expect(onClosed).toHaveBeenCalled())
    expect(sent(DECIDE)).toEqual([{ decision: 'reject' }])
  })

  it('says so when nobody can approve', () => {
    open(ok({}), [])
    expect(screen.getByText('Ahora mismo nadie del equipo puede aprobarlo.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Aprobar' })).toBeNull()
  })
})

describe('the pending approvals', () => {
  it('shows nothing while none waits', async () => {
    const { queries } = stubPanelApi({ [LIST]: ok({ items: [] }) })
    openPage(<PendingApprovals />)
    await waitFor(() => expect(queries(LIST)).toHaveLength(1))
    expect(screen.queryByText('Aprobaciones pendientes')).toBeNull()
  })

  it('approves one with the PIN of the person who is signed in', async () => {
    const { routes, sent } = stubPanelApi({
      [LIST]: ok({ items: [APPROVAL, { ...APPROVAL, id: 'a2', action: 'cancel' }] }),
      [DECIDE]: ok({}),
    })
    const user = openPage(<PendingApprovals />)
    await screen.findByText('2 pendientes')
    const row = screen.getByRole('row', { name: /13:00 Brais Invitación Pedido M-4 · 2× Albariño/ })
    await user.click(within(row).getByRole('button', { name: 'Aprobar con PIN' }))
    await user.type(pin(), '1234')
    routes[LIST] = ok({ items: [{ ...APPROVAL, id: 'a2', action: 'cancel' }] })
    await user.click(button('Aprobar'))
    expect(await screen.findByText('1 pendiente')).toBeTruthy()
    expect(sent(DECIDE)).toMatchObject([{ decision: 'approve', approver_id: 'staff-demo' }])
  })

  it('rejects one, and says when someone else was faster', async () => {
    const { routes } = stubPanelApi({
      [LIST]: ok({ items: [APPROVAL] }),
      [DECIDE]: refused(409, 'already_decided'),
    })
    const user = openPage(<PendingApprovals />)
    await user.click(await screen.findByRole('button', { name: 'Rechazar la petición de Brais' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/ya respondió/)
    routes[DECIDE] = ok({})
    routes[LIST] = ok({ items: [] })
    await user.click(button('Rechazar la petición de Brais'))
    await waitFor(() => expect(screen.queryByText('Aprobaciones pendientes')).toBeNull())
  })

  it('offers a retry when it cannot load', async () => {
    const { routes } = stubPanelApi({ [LIST]: refused(500, 'internal') })
    const user = openPage(<PendingApprovals />)
    await screen.findByText('Aprobaciones pendientes')
    routes[LIST] = ok({ items: [APPROVAL] })
    await user.click(button('Reintentar'))
    expect(await screen.findByText('1 pendiente')).toBeTruthy()
  })
})
