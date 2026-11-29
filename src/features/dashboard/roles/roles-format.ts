import type { Failed, Refusal } from './roles'

// The fixed words for each refusal of the API. The server's own text never reaches the page.
const REFUSAL_TEXT: Record<Refusal, string> = {
  invalid: 'Revisa los permisos antes de guardar.',
  owner_locked:
    'El propietario debe conservar sus permisos bloqueados. No se ha guardado este rol.',
  role_not_found: 'Este rol ya no existe. Recarga la página.',
  unknown_permission: 'Un permiso ya no existe en el sistema. Recarga la página.',
}

/** The line under the page title: how many roles and permissions there are. */
export function summaryText(roleCount: number, permissionCount: number): string {
  const roles = roleCount === 1 ? 'rol' : 'roles'
  const permissions = permissionCount === 1 ? 'permiso' : 'permisos'
  return `Personal · ${roleCount} ${roles} · ${permissionCount} ${permissions}`
}

/** The unsaved changes, counted in the bar that saves them. */
export function dirtyText(count: number): string {
  if (count === 0) return 'Sin cambios pendientes'
  return count === 1 ? '1 cambio sin guardar' : `${count} cambios sin guardar`
}

/** The words for a failed save: the fixed copy of a refusal, else the copy of the error kind. */
export function failureText(failure: Failed): string {
  return failure.refusal ? REFUSAL_TEXT[failure.refusal] : failure.error.message
}
