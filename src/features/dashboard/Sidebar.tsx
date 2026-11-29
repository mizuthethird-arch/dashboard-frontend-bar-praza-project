import { CONTROL } from '../auth/controls'
import { DASHBOARD_ROUTE } from '../auth/routes'
import { Inactive } from './blocks'
import { roleLabel, visibleNav, type NavItem } from './nav'
import type { Me } from './api/contracts'

const LOGO = `${import.meta.env.BASE_URL}brand/logo-praza.png`

const CURRENT_LINK =
  'flex items-center bg-naranja px-4 py-[var(--sidebar-space)] text-left text-on-naranja [font:var(--text-price)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band'
const LINK =
  'flex items-center px-4 py-[var(--sidebar-space)] text-left text-on-band [font:var(--text-price)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band'

function NavEntry({ item, current }: { item: NavItem; current: string }) {
  if (item.href) {
    const isCurrent = item.pages ? item.pages.includes(current) : item.href === current
    return (
      <a
        href={item.href}
        aria-current={isCurrent ? 'page' : undefined}
        className={isCurrent ? CURRENT_LINK : LINK}
      >
        <span>{item.label}</span>
      </a>
    )
  }
  return (
    <Inactive
      label={item.label}
      className="w-full px-4 py-[var(--sidebar-space)] text-left text-on-band [font:var(--text-price)] opacity-60"
    />
  )
}

/**
 * The sidebar: the logo, the sections the visitor may see, and the signed-in visitor with sign-out.
 * The page the visitor is on is marked by `current`. Items without a page are shown inactive.
 */
export function Sidebar({
  current,
  me,
  meFailed = false,
  onRetryMe,
  onLogout,
}: {
  current: string
  me: Me | undefined
  meFailed?: boolean
  onRetryMe?: () => void
  onLogout: () => void
}) {
  const items = visibleNav(me?.permissions ?? [])
  const main = items.filter((item) => item.group === 'main')
  const bar = items.filter((item) => item.group === 'bar')

  return (
    <aside className="flex h-dvh flex-col bg-band text-on-band">
      <a href={DASHBOARD_ROUTE} className="block px-4 pt-[var(--sidebar-space)]">
        <img
          src={LOGO}
          alt="Bar Praza"
          width={192}
          height={192}
          className="h-auto w-full max-w-[var(--sidebar-logo-size)]"
        />
      </a>
      <nav aria-label="Principal" className="mt-[var(--sidebar-space)] flex flex-col gap-1">
        {main.map((item) => (
          <NavEntry key={item.key} item={item} current={current} />
        ))}
      </nav>
      <nav
        aria-label="Salón"
        className="mt-auto flex flex-col gap-1 border-t border-on-band/30 pt-[var(--sidebar-space)]"
      >
        {bar.map((item) => (
          <NavEntry key={item.key} item={item} current={current} />
        ))}
      </nav>
      <div className="mt-[var(--sidebar-space)] flex flex-col gap-1 border-t border-on-band/30 px-4 pt-[var(--sidebar-space)] pb-[var(--sidebar-space)] [font:var(--text-small)]">
        <p className="[font:var(--text-price)]">{me?.displayName ?? ''}</p>
        <p>{me ? roleLabel(me.role) : ''}</p>
        {!me && meFailed && onRetryMe && (
          <button
            type="button"
            onClick={onRetryMe}
            className="[font:var(--text-price)] underline underline-offset-2"
          >
            Reintentar
          </button>
        )}
        <button
          type="button"
          onClick={onLogout}
          className={`${CONTROL} mt-2 border-[length:var(--line-hair)] border-on-band bg-transparent text-on-band`}
        >
          Cerrar sesión
        </button>
      </div>
    </aside>
  )
}
