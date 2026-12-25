import {
  KEYS_ROUTE,
  AUDIT_ROUTE,
  DEVICES_ROUTE,
  FLAGS_ROUTE,
  INTEGRATIONS_ROUTE,
  ROLES_ROUTE,
  SECURITY_ROUTE,
  TEAM_ROUTE,
} from '../auth/routes'
import { TabLinks } from './TabLinks'

const LINKS = [
  { label: 'Equipo', href: TEAM_ROUTE },
  { label: 'Roles y permisos', href: ROLES_ROUTE },
  { label: 'Dispositivos', href: DEVICES_ROUTE },
  { label: 'Claves API', href: KEYS_ROUTE },
  { label: 'Integraciones', href: INTEGRATIONS_ROUTE },
  { label: 'Funciones y tareas', href: FLAGS_ROUTE },
  { label: 'Seguridad y accesos', href: SECURITY_ROUTE },
  { label: 'Auditoría', href: AUDIT_ROUTE },
] as const

/** The settings pages, one tab each. */
export function SettingsSubnav({ current }: { current: string }) {
  return <TabLinks label="Subsecciones" links={LINKS} current={current} />
}
