import { Link } from 'react-router'
import {
  API_KEYS_ROUTE,
  AUDIT_ROUTE,
  DEVICES_ROUTE,
  INTEGRATIONS_ROUTE,
  ROLES_ROUTE,
  TEAM_ROUTE,
} from '../auth/routes'

const LINKS = [
  { label: 'Equipo', href: TEAM_ROUTE },
  { label: 'Roles y permisos', href: ROLES_ROUTE },
  { label: 'Dispositivos', href: DEVICES_ROUTE },
  { label: 'Claves API', href: API_KEYS_ROUTE },
  { label: 'Integraciones', href: INTEGRATIONS_ROUTE },
  { label: 'Auditoría', href: AUDIT_ROUTE },
] as const

/** The settings pages, one tab each. The page the visitor is on is marked by `current`. */
export function SettingsSubnav({ current }: { current: string }) {
  return (
    <nav aria-label="Subsecciones" className="flex flex-wrap border-b-2 border-ink">
      {LINKS.map((link) => {
        const isCurrent = link.href === current
        return (
          <Link
            key={link.href}
            to={link.href}
            aria-current={isCurrent ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center px-4 [font:var(--text-price)] ${isCurrent ? '-mb-0.5 border-2 border-ink border-b-0 bg-paper-deep text-ink' : 'border-2 border-transparent border-b-0 text-ink-muted'}`}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
