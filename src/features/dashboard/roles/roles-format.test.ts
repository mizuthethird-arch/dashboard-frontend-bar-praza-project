import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../shared/api/errors'
import { dirtyText, failureText, summaryText } from './roles-format'
import type { Failed } from './roles'

describe('the summary line of the page', () => {
  it('counts the roles and the permissions in the words of the design', () => {
    expect(summaryText(4, 30)).toBe('Personal · 4 roles · 30 permisos')
  })

  it('uses the singular for one role and one permission', () => {
    expect(summaryText(1, 1)).toBe('Personal · 1 rol · 1 permiso')
  })
})

describe('the unsaved changes line', () => {
  it('says there are no changes to save', () => {
    expect(dirtyText(0)).toBe('Sin cambios pendientes')
  })

  it('counts the changes to save', () => {
    expect(dirtyText(1)).toBe('1 cambio sin guardar')
    expect(dirtyText(3)).toBe('3 cambios sin guardar')
  })
})

describe('the words for a failed save', () => {
  it.each([
    ['invalid', 'Revisa los permisos antes de guardar.'],
    [
      'owner_locked',
      'El propietario debe conservar sus permisos bloqueados. No se ha guardado este rol.',
    ],
    ['role_not_found', 'Este rol ya no existe. Recarga la página.'],
    ['unknown_permission', 'Un permiso ya no existe en el sistema. Recarga la página.'],
  ] as const)('gives the fixed words for the %s refusal', (refusal, text) => {
    const failure: Failed = { ok: false, error: new ApiError('server'), refusal }

    expect(failureText(failure)).toBe(text)
  })

  it('gives the words of the error kind when the API gave no refusal', () => {
    const failure: Failed = { ok: false, error: new ApiError('forbidden') }

    expect(failureText(failure)).toBe('No tienes permiso para esta acción.')
  })
})
