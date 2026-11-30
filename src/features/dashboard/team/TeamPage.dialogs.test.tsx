// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import {
  FLOOR_ROLE_ID,
  KITCHEN_ROLE_ID,
  NEW_STAFF_ID,
  OWNER_ROLE_ID,
  stubTeamApi,
} from '../../../test/team-api'
import {
  ANTIA,
  ANTIA_ID,
  IAGO,
  IAGO_ID,
  NOA,
  NOA_ID,
  renderTeam,
  rowOf,
  settle,
} from '../../../test/team-page-harness'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const dialog = (name: string) => screen.getByRole('dialog', { name })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('inviting a person', () => {
  async function openInvite(staff = [ANTIA, IAGO]) {
    const stub = stubTeamApi({ staff })
    renderTeam()
    await screen.findByText('Antía Varela')
    fireEvent.click(screen.getAllByRole('button', { name: 'Invitar persona' })[0])
    return stub
  }

  it('opens with the name, the email and the role, and the first role that is not the owner', async () => {
    await openInvite()

    const form = within(dialog('Invitar persona'))
    expect(
      form.getByText(
        'Le enviaremos un correo con un enlace de un solo uso válido 48 h. Al abrirlo crea su contraseña y su PIN.',
      ),
    ).toBeTruthy()
    expect((form.getByLabelText('Nombre visible') as HTMLInputElement).value).toBe('')
    expect((form.getByLabelText('Correo') as HTMLInputElement).value).toBe('')
    expect((form.getByLabelText('Rol') as HTMLSelectElement).value).toBe(FLOOR_ROLE_ID)
  })

  it('refuses an empty name and a bad email in the form, and sends nothing', async () => {
    const stub = await openInvite()
    const form = within(dialog('Invitar persona'))

    fireEvent.change(form.getByLabelText('Correo'), { target: { value: 'no-es-un-correo' } })
    fireEvent.click(form.getByRole('button', { name: 'Enviar invitación' }))

    expect(form.getByText('Escribe el nombre de la persona.')).toBeTruthy()
    expect(form.getByText('Introduce un correo electrónico válido.')).toBeTruthy()
    expect(stub.calls.some((call) => call.method === 'POST')).toBe(false)
    expect(dialog('Invitar persona')).toBeTruthy()
  })

  it('does not offer the owner role to an invitation', async () => {
    await openInvite()
    const role = within(dialog('Invitar persona')).getByLabelText('Rol') as HTMLSelectElement

    expect(
      within(role)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Sala y barra', 'Cocina'])
  })

  it('refuses a name over 80 characters in the form', async () => {
    await openInvite()
    const form = within(dialog('Invitar persona'))

    fireEvent.change(form.getByLabelText('Nombre visible'), { target: { value: 'a'.repeat(81) } })
    fireEvent.change(form.getByLabelText('Correo'), { target: { value: 'lucia@correo.example' } })
    fireEvent.click(form.getByRole('button', { name: 'Enviar invitación' }))

    expect(form.getByText('El nombre puede tener hasta 80 caracteres.')).toBeTruthy()
  })

  it('sends the invitation, shows the confirmation with the address, and lists the new person', async () => {
    const stub = await openInvite()
    const form = within(dialog('Invitar persona'))

    fireEvent.change(form.getByLabelText('Nombre visible'), { target: { value: 'Lucía Souto' } })
    fireEvent.change(form.getByLabelText('Correo'), {
      target: { value: 'lucia.souto@correo.example' },
    })
    fireEvent.change(form.getByLabelText('Rol'), { target: { value: KITCHEN_ROLE_ID } })
    fireEvent.click(form.getByRole('button', { name: 'Enviar invitación' }))

    expect(await screen.findByText('Invitación enviada')).toBeTruthy()
    expect(screen.getByText('Lucía recibirá el enlace en lucia.souto@correo.example.')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Invitar persona' })).toBeNull()
    expect(stub.calls.find((call) => call.method === 'POST')?.body).toEqual({
      display_name: 'Lucía Souto',
      email: 'lucia.souto@correo.example',
      role_id: KITCHEN_ROLE_ID,
    })
    expect(await screen.findByText('Lucía Souto')).toBeTruthy()
    expect(within(rowOf('Lucía Souto')).getByText('Desactivado')).toBeTruthy()
    expect(stub.people.map((person) => person.id)).toContain(NEW_STAFF_ID)
  })

  it('shows the already-staff refusal inside the dialog and keeps it open', async () => {
    stubTeamApi({
      staff: [ANTIA],
      override: ({ method }) =>
        method === 'POST' ? json(409, { error: { code: 'already_staff' } }) : undefined,
    })
    renderTeam()
    await screen.findByText('Antía Varela')
    fireEvent.click(screen.getAllByRole('button', { name: 'Invitar persona' })[0])
    const form = within(dialog('Invitar persona'))
    fireEvent.change(form.getByLabelText('Nombre visible'), { target: { value: 'Antía Varela' } })
    fireEvent.change(form.getByLabelText('Correo'), { target: { value: 'antia@correo.example' } })
    fireEvent.click(form.getByRole('button', { name: 'Enviar invitación' }))

    expect(await form.findByText('Esa persona ya tiene acceso.')).toBeTruthy()
    expect(dialog('Invitar persona')).toBeTruthy()
    expect(screen.queryByText('Invitación enviada')).toBeNull()
  })

  it('shows the forbidden copy when the API refuses the invitation', async () => {
    stubTeamApi({
      staff: [ANTIA],
      override: ({ method }) => (method === 'POST' ? json(403, { error: {} }) : undefined),
    })
    renderTeam()
    await screen.findByText('Antía Varela')
    fireEvent.click(screen.getAllByRole('button', { name: 'Invitar persona' })[0])
    const form = within(dialog('Invitar persona'))
    fireEvent.change(form.getByLabelText('Nombre visible'), { target: { value: 'Lucía Souto' } })
    fireEvent.change(form.getByLabelText('Correo'), { target: { value: 'lucia@correo.example' } })
    fireEvent.click(form.getByRole('button', { name: 'Enviar invitación' }))

    expect(await form.findByText('No tienes permiso para esta acción.')).toBeTruthy()
  })

  it('goes to the login page when the session ended while inviting', async () => {
    stubTeamApi({
      staff: [ANTIA],
      override: ({ method }) => (method === 'POST' ? json(401, { error: {} }) : undefined),
    })
    renderTeam()
    await screen.findByText('Antía Varela')
    fireEvent.click(screen.getAllByRole('button', { name: 'Invitar persona' })[0])
    const form = within(dialog('Invitar persona'))
    fireEvent.change(form.getByLabelText('Nombre visible'), { target: { value: 'Lucía Souto' } })
    fireEvent.change(form.getByLabelText('Correo'), { target: { value: 'lucia@correo.example' } })
    fireEvent.click(form.getByRole('button', { name: 'Enviar invitación' }))

    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('closes on Cancelar and on Escape without sending anything', async () => {
    const stub = await openInvite()

    fireEvent.click(within(dialog('Invitar persona')).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog', { name: 'Invitar persona' })).toBeNull()

    fireEvent.click(screen.getAllByRole('button', { name: 'Invitar persona' })[0])
    fireEvent.keyDown(dialog('Invitar persona'), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Invitar persona' })).toBeNull()
    expect(stub.calls.some((call) => call.method === 'POST')).toBe(false)
  })
})

describe('the member drawer', () => {
  async function openFicha(name: string, staff = [ANTIA, IAGO, NOA]) {
    const stub = stubTeamApi({ staff })
    renderTeam()
    await screen.findByText(name)
    fireEvent.click(within(rowOf(name)).getByRole('button', { name: 'Ver ficha' }))
    return stub
  }

  it('shows the person with the role choices, the account switch and the PIN state', async () => {
    await openFicha('Antía Varela')
    const drawer = within(dialog('Antía Varela'))

    expect(drawer.getByText('Ficha de personal')).toBeTruthy()
    expect(drawer.getByText('antia@correo.example')).toBeTruthy()
    expect(drawer.getByText('Bloqueado')).toBeTruthy()
    const role = drawer.getByLabelText('Rol') as HTMLSelectElement
    expect(role.value).toBe(FLOOR_ROLE_ID)
    expect(
      within(role)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Sala y barra', 'Cocina'])
    expect(drawer.getByRole('switch', { name: 'Cuenta activa' }).getAttribute('aria-checked')).toBe(
      'true',
    )
    expect(drawer.getByRole('button', { name: 'Guardar cambios' }).hasAttribute('disabled')).toBe(
      true,
    )
  })

  it('keeps the owner role in the form of the person who holds it', async () => {
    const owner = {
      ...ANTIA,
      id: '7a7a7a7a-0000-4000-8000-000000000001',
      display_name: 'Marta Dueña',
      role: { id: OWNER_ROLE_ID, key: 'owner', name: 'Encargado' },
    }
    await openFicha('Marta Dueña', [owner, IAGO])
    const role = within(dialog('Marta Dueña')).getByLabelText('Rol') as HTMLSelectElement

    expect(role.value).toBe(OWNER_ROLE_ID)
    expect(
      within(role)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Encargado', 'Sala y barra', 'Cocina'])
  })

  it('saves a changed role, updates the row, and closes', async () => {
    const stub = await openFicha('Antía Varela')
    const drawer = within(dialog('Antía Varela'))

    fireEvent.change(drawer.getByLabelText('Rol'), { target: { value: KITCHEN_ROLE_ID } })
    fireEvent.click(drawer.getByRole('button', { name: 'Guardar cambios' }))

    await settle()
    expect(screen.queryByRole('dialog', { name: 'Antía Varela' })).toBeNull()
    expect(within(rowOf('Antía Varela')).getByText('Cocina')).toBeTruthy()
    expect(stub.calls.find((call) => call.method === 'PATCH')).toEqual({
      method: 'PATCH',
      path: `/api/v1/staff/${ANTIA_ID}`,
      body: { role_id: KITCHEN_ROLE_ID },
    })
  })

  it('deactivates the account with the switch and sends only the flag', async () => {
    const stub = await openFicha('Iago Lema')
    const drawer = within(dialog('Iago Lema'))

    fireEvent.click(drawer.getByRole('switch', { name: 'Cuenta activa' }))
    fireEvent.click(drawer.getByRole('button', { name: 'Guardar cambios' }))

    await settle()
    expect(stub.calls.find((call) => call.method === 'PATCH')?.body).toEqual({ is_active: false })
    expect(within(rowOf('Iago Lema')).getByText('Desactivado')).toBeTruthy()
  })

  it('shows the last-owner refusal in the drawer and keeps it open', async () => {
    stubTeamApi({
      staff: [ANTIA, IAGO],
      override: ({ method, path }) =>
        method === 'PATCH' && path.endsWith(IAGO_ID)
          ? json(409, { error: { code: 'last_owner' } })
          : undefined,
    })
    renderTeam()
    await screen.findByText('Iago Lema')
    fireEvent.click(within(rowOf('Iago Lema')).getByRole('button', { name: 'Ver ficha' }))
    const drawer = within(dialog('Iago Lema'))
    fireEvent.click(drawer.getByRole('switch', { name: 'Cuenta activa' }))
    fireEvent.click(drawer.getByRole('button', { name: 'Guardar cambios' }))

    expect(await drawer.findByText('Tiene que quedar al menos un encargado activo.')).toBeTruthy()
    expect(dialog('Iago Lema')).toBeTruthy()
  })

  it('moves from the drawer to the removal question for the same person', async () => {
    await openFicha('Noa Fraga')

    fireEvent.click(
      within(dialog('Noa Fraga')).getByRole('button', { name: 'Eliminar del equipo' }),
    )

    expect(screen.queryByRole('dialog', { name: 'Noa Fraga' })).toBeNull()
    expect(dialog('¿Eliminar a Noa Fraga del equipo?')).toBeTruthy()
  })

  it('opens the PIN reset for the person from the drawer', async () => {
    await openFicha('Iago Lema')

    fireEvent.click(within(dialog('Iago Lema')).getByRole('button', { name: 'Restablecer PIN' }))

    expect(dialog('Restablecer PIN de Iago')).toBeTruthy()
  })
})

describe('resetting a PIN', () => {
  async function openPin(name = 'Iago Lema', staff = [ANTIA, IAGO]) {
    const stub = stubTeamApi({ staff })
    renderTeam()
    await screen.findByText(name)
    fireEvent.click(screen.getByRole('button', { name: `Restablecer PIN de ${name}` }))
    return stub
  }

  it('enables the reset only once four digits are in, and Borrar takes the last one back', async () => {
    await openPin()
    const pad = within(dialog('Restablecer PIN de Iago'))
    const reset = pad.getByRole('button', { name: 'Restablecer PIN' })
    expect(reset.hasAttribute('disabled')).toBe(true)

    for (const key of ['4', '8', '1']) fireEvent.click(pad.getByRole('button', { name: key }))
    expect(reset.hasAttribute('disabled')).toBe(true)
    fireEvent.click(pad.getByRole('button', { name: 'Borrar' }))
    fireEvent.click(pad.getByRole('button', { name: '9' }))
    expect(reset.hasAttribute('disabled')).toBe(true)

    fireEvent.click(pad.getByRole('button', { name: '2' }))
    expect(reset.hasAttribute('disabled')).toBe(false)
    fireEvent.click(pad.getByRole('button', { name: 'Borrar' }))
    expect(reset.hasAttribute('disabled')).toBe(true)
  })

  it('takes digits from the physical keyboard too, and Backspace removes one', async () => {
    await openPin()
    const reset = within(dialog('Restablecer PIN de Iago')).getByRole('button', {
      name: 'Restablecer PIN',
    })

    for (const key of ['5', '5', '5', '5']) fireEvent.keyDown(document, { key })
    expect(reset.hasAttribute('disabled')).toBe(false)
    fireEvent.keyDown(document, { key: 'Backspace' })
    expect(reset.hasAttribute('disabled')).toBe(true)
  })

  it('sends the PIN to the person PIN route, shows the confirmation, and clears the digits', async () => {
    const stub = await openPin()
    const pad = within(dialog('Restablecer PIN de Iago'))
    for (const key of ['4', '8', '2', '1']) fireEvent.click(pad.getByRole('button', { name: key }))

    fireEvent.click(pad.getByRole('button', { name: 'Restablecer PIN' }))

    expect(await screen.findByText('PIN restablecido')).toBeTruthy()
    expect(screen.getByText('Iago ya puede entrar con su nuevo PIN.')).toBeTruthy()
    expect(stub.calls.find((call) => call.method === 'PUT')).toEqual({
      method: 'PUT',
      path: `/api/v1/staff/${IAGO_ID}/pin`,
      body: { pin: '4821' },
    })
    expect(screen.queryByRole('dialog', { name: 'Restablecer PIN de Iago' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Restablecer PIN de Iago Lema' }))
    expect(
      within(dialog('Restablecer PIN de Iago'))
        .getByRole('button', { name: 'Restablecer PIN' })
        .hasAttribute('disabled'),
    ).toBe(true)
  })

  it('shows the weak-PIN words and the reasons the API gives, and keeps the dialog open', async () => {
    stubTeamApi({
      staff: [ANTIA, IAGO],
      override: ({ method }) =>
        method === 'PUT'
          ? json(422, { error: { code: 'weak_pin', reasons: ['sequential', 'common'] } })
          : undefined,
    })
    renderTeam()
    await screen.findByText('Iago Lema')
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer PIN de Iago Lema' }))
    const pad = within(dialog('Restablecer PIN de Iago'))
    for (const key of ['1', '2', '3', '4']) fireEvent.click(pad.getByRole('button', { name: key }))
    fireEvent.click(pad.getByRole('button', { name: 'Restablecer PIN' }))

    expect(await pad.findByText('El PIN no es válido.')).toBeTruthy()
    expect(pad.getByText('Evita los números seguidos.')).toBeTruthy()
    expect(pad.getByText('Ese PIN es demasiado común.')).toBeTruthy()
    expect(dialog('Restablecer PIN de Iago')).toBeTruthy()
  })

  it('shows the forbidden copy when the API refuses the PIN', async () => {
    stubTeamApi({
      staff: [ANTIA, IAGO],
      override: ({ method }) => (method === 'PUT' ? json(403, { error: {} }) : undefined),
    })
    renderTeam()
    await screen.findByText('Iago Lema')
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer PIN de Iago Lema' }))
    const pad = within(dialog('Restablecer PIN de Iago'))
    for (const key of ['5', '6', '7', '8']) fireEvent.click(pad.getByRole('button', { name: key }))
    fireEvent.click(pad.getByRole('button', { name: 'Restablecer PIN' }))

    expect(await pad.findByText('No tienes permiso para esta acción.')).toBeTruthy()
  })

  it('closes on Cancelar without a call', async () => {
    const stub = await openPin()

    fireEvent.click(
      within(dialog('Restablecer PIN de Iago')).getByRole('button', { name: 'Cancelar' }),
    )

    expect(screen.queryByRole('dialog', { name: 'Restablecer PIN de Iago' })).toBeNull()
    expect(stub.calls.some((call) => call.method === 'PUT')).toBe(false)
  })
})

describe('removing a person', () => {
  async function openRemove(staff = [ANTIA, NOA]) {
    const stub = stubTeamApi({ staff })
    renderTeam()
    await screen.findByText('Noa Fraga')
    fireEvent.click(within(rowOf('Noa Fraga')).getByRole('button', { name: 'Ver ficha' }))
    fireEvent.click(
      within(dialog('Noa Fraga')).getByRole('button', { name: 'Eliminar del equipo' }),
    )
    return stub
  }

  it('keeps the removal disabled until ELIMINAR is typed exactly', async () => {
    await openRemove()
    const question = within(dialog('¿Eliminar a Noa Fraga del equipo?'))
    const confirm = question.getByRole('button', { name: 'Eliminar persona' })

    expect(confirm.hasAttribute('disabled')).toBe(true)
    fireEvent.change(question.getByLabelText('Escribe ELIMINAR para confirmar'), {
      target: { value: 'eliminar' },
    })
    expect(confirm.hasAttribute('disabled')).toBe(true)
    fireEvent.change(question.getByLabelText('Escribe ELIMINAR para confirmar'), {
      target: { value: 'ELIMINAR' },
    })
    expect(confirm.hasAttribute('disabled')).toBe(false)
  })

  it('deletes the person, takes the row away, and closes', async () => {
    const stub = await openRemove()
    const question = within(dialog('¿Eliminar a Noa Fraga del equipo?'))
    fireEvent.change(question.getByLabelText('Escribe ELIMINAR para confirmar'), {
      target: { value: 'ELIMINAR' },
    })

    fireEvent.click(question.getByRole('button', { name: 'Eliminar persona' }))

    await settle()
    expect(screen.queryByText('Noa Fraga')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(stub.calls.find((call) => call.method === 'DELETE')?.path).toBe(
      `/api/v1/staff/${NOA_ID}`,
    )
  })

  it('shows the last-owner refusal and keeps the question open', async () => {
    stubTeamApi({
      staff: [ANTIA, NOA],
      override: ({ method }) =>
        method === 'DELETE' ? json(409, { error: { code: 'last_owner' } }) : undefined,
    })
    renderTeam()
    await screen.findByText('Noa Fraga')
    fireEvent.click(within(rowOf('Noa Fraga')).getByRole('button', { name: 'Ver ficha' }))
    fireEvent.click(
      within(dialog('Noa Fraga')).getByRole('button', { name: 'Eliminar del equipo' }),
    )
    const question = within(dialog('¿Eliminar a Noa Fraga del equipo?'))
    fireEvent.change(question.getByLabelText('Escribe ELIMINAR para confirmar'), {
      target: { value: 'ELIMINAR' },
    })
    fireEvent.click(question.getByRole('button', { name: 'Eliminar persona' }))

    expect(await question.findByText('Tiene que quedar al menos un encargado activo.')).toBeTruthy()
    expect(dialog('¿Eliminar a Noa Fraga del equipo?')).toBeTruthy()
  })

  it('closes on Cancelar without a call', async () => {
    const stub = await openRemove()

    fireEvent.click(
      within(dialog('¿Eliminar a Noa Fraga del equipo?')).getByRole('button', { name: 'Cancelar' }),
    )

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(stub.calls.some((call) => call.method === 'DELETE')).toBe(false)
  })
})

describe('the edges of the dialogs', () => {
  it('opens the invitation from the button of the empty team', async () => {
    stubTeamApi({ staff: [] })
    renderTeam()
    await screen.findByText('Todavía no hay nadie en el equipo')

    fireEvent.click(screen.getAllByRole('button', { name: 'Invitar persona' })[1])

    expect(dialog('Invitar persona')).toBeTruthy()
  })

  it('opens the invitation with no role chosen while the roles are still on their way', () => {
    stubTeamApi({ staff: [ANTIA] })
    renderTeam()

    fireEvent.click(screen.getByRole('button', { name: 'Invitar persona' }))

    expect(
      (within(dialog('Invitar persona')).getByLabelText('Rol') as HTMLSelectElement).value,
    ).toBe('')
  })

  it('closes the confirmation with its own close button', async () => {
    stubTeamApi({ staff: [ANTIA] })
    renderTeam()
    await screen.findByText('Antía Varela')
    fireEvent.click(screen.getByRole('button', { name: 'Invitar persona' }))
    const form = within(dialog('Invitar persona'))
    fireEvent.change(form.getByLabelText('Nombre visible'), { target: { value: 'Lucía Souto' } })
    fireEvent.change(form.getByLabelText('Correo'), { target: { value: 'lucia@correo.example' } })
    fireEvent.click(form.getByRole('button', { name: 'Enviar invitación' }))
    await screen.findByText('Invitación enviada')

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))

    expect(screen.queryByText('Invitación enviada')).toBeNull()
  })

  it('keeps Tab inside the dialog: from its last control the focus returns to the first', async () => {
    stubTeamApi({ staff: [ANTIA] })
    renderTeam()
    await screen.findByText('Antía Varela')
    fireEvent.click(screen.getByRole('button', { name: 'Invitar persona' }))
    const form = within(dialog('Invitar persona'))
    const last = form.getByRole('button', { name: 'Enviar invitación' })
    last.focus()

    fireEvent.keyDown(last, { key: 'Tab' })

    expect(document.activeElement).toBe(form.getByRole('button', { name: 'Cerrar' }))
  })

  it('ends the session when the drawer change is refused as unauthorized', async () => {
    stubTeamApi({
      staff: [IAGO],
      override: ({ method }) => (method === 'PATCH' ? json(401, { error: {} }) : undefined),
    })
    renderTeam()
    await screen.findByText('Iago Lema')
    fireEvent.click(within(rowOf('Iago Lema')).getByRole('button', { name: 'Ver ficha' }))
    fireEvent.click(within(dialog('Iago Lema')).getByRole('switch', { name: 'Cuenta activa' }))
    fireEvent.click(within(dialog('Iago Lema')).getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('ignores a fifth digit and sends the first four', async () => {
    const stub = stubTeamApi({ staff: [IAGO] })
    renderTeam()
    await screen.findByText('Iago Lema')
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer PIN de Iago Lema' }))
    const pad = within(dialog('Restablecer PIN de Iago'))

    for (const key of ['1', '2', '3', '4', '5'])
      fireEvent.click(pad.getByRole('button', { name: key }))
    fireEvent.click(pad.getByRole('button', { name: 'Restablecer PIN' }))

    await screen.findByText('PIN restablecido')
    expect(stub.calls.find((call) => call.method === 'PUT')?.body).toEqual({ pin: '1234' })
  })

  it('ends the session when the PIN is refused as unauthorized', async () => {
    stubTeamApi({
      staff: [IAGO],
      override: ({ method }) => (method === 'PUT' ? json(401, { error: {} }) : undefined),
    })
    renderTeam()
    await screen.findByText('Iago Lema')
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer PIN de Iago Lema' }))
    const pad = within(dialog('Restablecer PIN de Iago'))
    for (const key of ['5', '6', '7', '8']) fireEvent.click(pad.getByRole('button', { name: key }))
    fireEvent.click(pad.getByRole('button', { name: 'Restablecer PIN' }))

    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('ends the session when the removal is refused as unauthorized', async () => {
    stubTeamApi({
      staff: [NOA],
      override: ({ method }) => (method === 'DELETE' ? json(401, { error: {} }) : undefined),
    })
    renderTeam()
    await screen.findByText('Noa Fraga')
    fireEvent.click(within(rowOf('Noa Fraga')).getByRole('button', { name: 'Ver ficha' }))
    fireEvent.click(
      within(dialog('Noa Fraga')).getByRole('button', { name: 'Eliminar del equipo' }),
    )
    const question = within(dialog('¿Eliminar a Noa Fraga del equipo?'))
    fireEvent.change(question.getByLabelText('Escribe ELIMINAR para confirmar'), {
      target: { value: 'ELIMINAR' },
    })

    fireEvent.click(question.getByRole('button', { name: 'Eliminar persona' }))

    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})
