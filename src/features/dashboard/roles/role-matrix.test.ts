import { describe, expect, it } from 'vitest'
import {
  cellOf,
  changedRoles,
  changesOf,
  grantedKeys,
  groupsOf,
  toggleKey,
  withoutDrafts,
} from './role-matrix'
import type { Permission, RoleEntry } from './roles'

const OWNER: RoleEntry = {
  id: 'r-owner',
  key: 'owner',
  name: 'Encargado',
  system: true,
  permissions: ['orders.view', 'payments.refund'],
}
const FLOOR: RoleEntry = {
  id: 'r-floor',
  key: 'floor',
  name: 'Sala y barra',
  system: true,
  permissions: ['orders.view', 'orders.cancel'],
}
const REFUND: Permission = {
  key: 'payments.refund',
  label: 'Devoluciones',
  group: 'Payments',
  ownerLocked: true,
}
const VIEW: Permission = {
  key: 'orders.view',
  label: 'Ver pedidos',
  group: 'Orders',
  ownerLocked: false,
}
const CANCEL: Permission = {
  key: 'orders.cancel',
  label: 'Cancelar pedidos',
  group: 'Orders',
  ownerLocked: false,
}

describe('the permissions a role holds on the page', () => {
  it('are the saved ones while the visitor has changed nothing', () => {
    expect(grantedKeys(FLOOR, {})).toEqual(['orders.view', 'orders.cancel'])
  })

  it('are the draft once the visitor has changed the role', () => {
    expect(grantedKeys(FLOOR, { [FLOOR.id]: ['orders.view'] })).toEqual(['orders.view'])
  })
})

describe('toggling a permission', () => {
  it('adds a missing key and removes a present one', () => {
    expect(toggleKey(['orders.view'], 'orders.cancel')).toEqual(['orders.view', 'orders.cancel'])
    expect(toggleKey(['orders.view', 'orders.cancel'], 'orders.view')).toEqual(['orders.cancel'])
  })

  it('leaves the list it was given as it was', () => {
    const keys = ['orders.view']

    toggleKey(keys, 'orders.cancel')

    expect(keys).toEqual(['orders.view'])
  })
})

describe('the roles with unsaved changes', () => {
  it('lists only the roles whose draft differs from the saved list', () => {
    const drafts = { [FLOOR.id]: ['orders.view'], [OWNER.id]: ['orders.view', 'payments.refund'] }

    expect(changedRoles([OWNER, FLOOR], drafts)).toEqual([FLOOR])
  })

  it('does not count a draft that holds the same keys in another order', () => {
    const drafts = { [FLOOR.id]: ['orders.cancel', 'orders.view'] }

    expect(changedRoles([FLOOR], drafts)).toEqual([])
  })

  it('ignores a draft for a role that is no longer in the list', () => {
    expect(changedRoles([FLOOR], { gone: ['orders.view'] })).toEqual([])
  })

  it('gives the full list of each changed role for the save', () => {
    const drafts = { [FLOOR.id]: ['orders.view'] }

    expect(changesOf([OWNER, FLOOR], drafts)).toEqual([
      { id: FLOOR.id, permissions: ['orders.view'] },
    ])
  })

  it('removes the drafts of the roles that were saved', () => {
    const drafts = { [FLOOR.id]: ['orders.view'], [OWNER.id]: [] }

    expect(withoutDrafts(drafts, [FLOOR.id])).toEqual({ [OWNER.id]: [] })
  })
})

describe('the cell of a role and a permission', () => {
  it('is a toggle showing the granted state for a permission the owner may lose', () => {
    expect(cellOf(FLOOR, CANCEL, {})).toEqual({ kind: 'toggle', checked: true, changed: false })
    expect(cellOf(FLOOR, VIEW, {})).toEqual({ kind: 'toggle', checked: true, changed: false })
  })

  it('marks a toggle as changed when its draft differs from the saved state', () => {
    const drafts = { [FLOOR.id]: ['orders.view'] }

    expect(cellOf(FLOOR, CANCEL, drafts)).toEqual({ kind: 'toggle', checked: false, changed: true })
  })

  it('shows the owner-locked permission as always held for the owner', () => {
    expect(cellOf(OWNER, REFUND, {})).toEqual({ kind: 'locked', label: 'Siempre' })
  })

  it('shows the owner-locked permission as owner-only for every other role', () => {
    expect(cellOf(FLOOR, REFUND, {})).toEqual({ kind: 'locked', label: 'Solo propietario' })
  })

  it('shows an unlocked permission of the owner as a toggle', () => {
    expect(cellOf(OWNER, VIEW, {})).toEqual({ kind: 'toggle', checked: true, changed: false })
  })
})

describe('the groups of the permission catalogue', () => {
  it('groups the permissions in the order their group first appears', () => {
    expect(groupsOf([VIEW, REFUND, CANCEL])).toEqual([
      { name: 'Orders', permissions: [VIEW, CANCEL] },
      { name: 'Payments', permissions: [REFUND] },
    ])
  })

  it('has no groups for an empty catalogue', () => {
    expect(groupsOf([])).toEqual([])
  })
})
