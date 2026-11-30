import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../shared/api/errors'
import {
  assignableRoles,
  defaultRoleOf,
  filterMembers,
  firstNameOf,
  initialsOf,
  lastAccessText,
  messageOf,
  pinLabel,
  statusLabel,
  summaryText,
} from './team-format'
import type { Member } from './team'

function member(overrides: Partial<Member> = {}): Member {
  return {
    id: '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f',
    name: 'Antía Varela',
    email: 'antia@correo.example',
    role: { id: '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f', key: 'floor', name: 'Sala y barra' },
    active: true,
    hasPin: true,
    pinLocked: false,
    lastAccessAt: null,
    ...overrides,
  }
}

describe('when a person was last seen', () => {
  const now = new Date(2026, 10, 29, 21, 5)

  it('says Nunca for a person who has never signed in', () => {
    expect(lastAccessText(null, now)).toBe('Nunca')
  })

  it('shows the clock time for a sign-in earlier the same day', () => {
    expect(lastAccessText(new Date(2026, 10, 29, 20, 41), now)).toBe('Hoy 20:41')
  })

  it('pads the hour and the minute', () => {
    expect(lastAccessText(new Date(2026, 10, 29, 9, 5), now)).toBe('Hoy 09:05')
  })

  it('shows the weekday, day and month for an earlier day', () => {
    expect(lastAccessText(new Date(2026, 10, 20, 23, 40), now)).toBe('vie 20 nov 23:40')
  })

  it('counts a sign-in just before midnight as an earlier day', () => {
    expect(lastAccessText(new Date(2026, 10, 28, 23, 59), now)).toBe('sáb 28 nov 23:59')
  })
})

describe('the names and labels of a person', () => {
  it('takes the initials of the first two words, in capitals', () => {
    expect(initialsOf('Xoán Rial')).toBe('XR')
    expect(initialsOf('  brais   otero ')).toBe('BO')
    expect(initialsOf('ana maría pérez')).toBe('AM')
  })

  it('takes one initial for a single word', () => {
    expect(initialsOf('Iago')).toBe('I')
  })

  it('takes the first name for the words that name a person', () => {
    expect(firstNameOf('Antía Varela')).toBe('Antía')
    expect(firstNameOf('  Iago  Lema ')).toBe('Iago')
  })

  it('says Activo or Desactivado for the account', () => {
    expect(statusLabel(member({ active: true }))).toBe('Activo')
    expect(statusLabel(member({ active: false }))).toBe('Desactivado')
  })

  it('says Bloqueado first when the PIN is locked, even with no PIN', () => {
    expect(pinLabel(member({ pinLocked: true, hasPin: false }))).toBe('Bloqueado')
    expect(pinLabel(member({ pinLocked: true, hasPin: true }))).toBe('Bloqueado')
  })

  it('says Sin PIN when there is none, and PIN listo when it is set', () => {
    expect(pinLabel(member({ hasPin: false }))).toBe('Sin PIN')
    expect(pinLabel(member({ hasPin: true }))).toBe('PIN listo')
  })
})

describe('the summary line above the table', () => {
  it('counts the people and the active ones', () => {
    expect(summaryText([member(), member({ active: false }), member()])).toBe(
      'Personal · 3 personas · 2 activas',
    )
  })

  it('uses the singular for one person and one active person', () => {
    expect(summaryText([member()])).toBe('Personal · 1 persona · 1 activa')
  })

  it('reads zero people in the plural', () => {
    expect(summaryText([])).toBe('Personal · 0 personas · 0 activas')
  })
})

describe('filtering the people', () => {
  const people = [
    member({ id: 'a', name: 'Antía Varela', email: 'antia@correo.example' }),
    member({
      id: 'b',
      name: 'Noa Fraga',
      email: 'noa@correo.example',
      active: false,
      role: { id: 'k', key: 'kitchen', name: 'Cocina' },
    }),
    member({
      id: 'c',
      name: 'Iago Lema',
      email: 'iago@correo.example',
      role: { id: 'k', key: 'kitchen', name: 'Cocina' },
    }),
  ]
  const everyone = { query: '', roleId: 'all', status: 'all' } as const

  it('keeps every person, in order, when nothing is chosen', () => {
    expect(filterMembers(people, everyone).map((item) => item.id)).toEqual(['a', 'b', 'c'])
  })

  it('matches the name without caring about capitals, and the email too', () => {
    const byName = filterMembers(people, { ...everyone, query: 'NOA' })
    const byEmail = filterMembers(people, { ...everyone, query: 'iago@' })

    expect(byName.map((item) => item.id)).toEqual(['b'])
    expect(byEmail.map((item) => item.id)).toEqual(['c'])
  })

  it('ignores the spaces at the ends of the search', () => {
    expect(
      filterMembers(people, { ...everyone, query: '  antia  ' }).map((item) => item.id),
    ).toEqual(['a'])
  })

  it('keeps the people with the chosen role', () => {
    expect(filterMembers(people, { ...everyone, roleId: 'k' }).map((item) => item.id)).toEqual([
      'b',
      'c',
    ])
  })

  it('keeps only the active people, or only the inactive ones', () => {
    expect(filterMembers(people, { ...everyone, status: 'active' }).map((item) => item.id)).toEqual(
      ['a', 'c'],
    )
    expect(
      filterMembers(people, { ...everyone, status: 'inactive' }).map((item) => item.id),
    ).toEqual(['b'])
  })

  it('applies the search, the role and the status together', () => {
    const chosen = { query: 'lema', roleId: 'k', status: 'active' } as const

    expect(filterMembers(people, chosen).map((item) => item.id)).toEqual(['c'])
  })

  it('returns nothing when no person matches, and leaves the list as it was', () => {
    const before = [...people]

    expect(filterMembers(people, { ...everyone, query: 'nadie' })).toEqual([])
    expect(people).toEqual(before)
  })

  it('reads a search made of markup as plain text that matches nothing', () => {
    expect(filterMembers(people, { ...everyone, query: '<b>' })).toEqual([])
  })
})

describe('the words for a refused call', () => {
  it('uses the copy of the refusal when the call was refused for a reason', () => {
    expect(messageOf({ ok: false, error: new ApiError('server'), refusal: 'last_owner' })).toBe(
      'Tiene que quedar al menos un encargado activo.',
    )
  })

  it('uses the error copy when the call failed without a reason', () => {
    expect(messageOf({ ok: false, error: new ApiError('network') })).toBe(
      'No pudimos conectar con el servidor.',
    )
  })
})

describe('the role an invitation starts with', () => {
  const owner = { id: 'o', key: 'owner', name: 'Encargado' }
  const floor = { id: 'f', key: 'floor', name: 'Sala y barra' }

  it('is the first role that is not the owner', () => {
    expect(defaultRoleOf([owner, floor])).toBe(floor)
  })

  it('is nothing when the owner role is the only one', () => {
    expect(defaultRoleOf([owner])).toBeUndefined()
  })

  it('is nothing when there are no roles yet', () => {
    expect(defaultRoleOf([])).toBeUndefined()
  })
})

describe('the roles a person can be given', () => {
  const owner = { id: 'o', key: 'owner', name: 'Encargado' }
  const floor = { id: 'f', key: 'floor', name: 'Sala y barra' }

  it('leaves the owner role out', () => {
    expect(assignableRoles([owner, floor])).toEqual([floor])
  })

  it('keeps the owner role for the person who already holds it', () => {
    expect(assignableRoles([owner, floor], 'o')).toEqual([owner, floor])
  })
})
