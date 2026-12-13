import { CONTROL } from '../auth/controls'
import { ThemeToggle } from '../theme/ThemeToggle'
import { DASHBOARD_ROUTE } from '../auth/routes'
import { NavIcon } from './nav-icons'
import { roleLabel, visibleNav, type NavItem } from './nav'
import type { Me } from './api/contracts'

const SECTIONS = ['Hoy', 'Carta y almacén', 'El bar', 'Contenido'] as const

const LOGO = `${import.meta.env.BASE_URL}brand/logo-praza.png`

const CURRENT_LINK =
  'flex items-center gap-3 bg-naranja px-4 py-[var(--sidebar-row-pad)] text-left text-on-naranja [font:var(--sidebar-font)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band'
const LINK =
  'flex items-center gap-3 px-4 py-[var(--sidebar-row-pad)] text-left text-on-band [font:var(--sidebar-font)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band'

function NavEntry({ item, current }: { item: NavItem; current: string }) {
  const isCurrent = item.pages ? item.pages.includes(current) : item.href === current
  return (
    <a
      href={item.href}
      aria-current={isCurrent ? 'page' : undefined}
      className={isCurrent ? CURRENT_LINK : LINK}
    >
      <NavIcon name={item.key} />
      <span>{item.label}</span>
    </a>
  )
}

/**
 * The sidebar: the logo, the sections the visitor may see, and the signed-in visitor with sign-out.
 * The page the visitor is on is marked by `current`.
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
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [--scrollbar-thumb:var(--on-band)] [--scrollbar-track:var(--band)]">
        <nav
          aria-label="Principal"
          className="mt-[var(--sidebar-space)] flex flex-col gap-[var(--sidebar-gap)]"
        >
          {SECTIONS.map((section) => {
            const inSection = main.filter((item) => item.section === section)
            if (inSection.length === 0) return null
            return (
              <div key={section} className="flex flex-col gap-[var(--sidebar-gap)]">
                <p className="mt-[var(--sidebar-space)] px-4 text-on-band/70 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
                  {section}
                </p>
                {inSection.map((item) => (
                  <NavEntry key={item.key} item={item} current={current} />
                ))}
              </div>
            )
          })}
        </nav>
        <nav
          aria-label="Salón"
          className="mt-auto flex flex-col gap-[var(--sidebar-gap)] border-t border-on-band/30 pt-[var(--sidebar-space)]"
        >
          {bar.map((item) => (
            <NavEntry key={item.key} item={item} current={current} />
          ))}
        </nav>
      </div>
      <div className="mt-[var(--sidebar-space)] flex flex-col gap-1 border-t border-on-band/30 px-4 pt-[var(--sidebar-space)] pb-[var(--sidebar-space)] [font:var(--text-small)]">
        <div className="flex items-center gap-3">
          {me && (
            <span
              aria-hidden="true"
              className="flex size-[var(--sidebar-avatar)] flex-none items-center justify-center rounded-pill border-[length:var(--line-ui)] border-on-band bg-naranja text-on-naranja [font:var(--text-price)]"
            >
              {me.displayName.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="flex min-w-0 flex-col">
            <p className="[font:var(--text-price)]">{me?.displayName ?? ''}</p>
            <p>{me ? roleLabel(me.role) : ''}</p>
          </div>
        </div>
        {!me && meFailed && onRetryMe && (
          <button
            type="button"
            onClick={onRetryMe}
            className="[font:var(--text-price)] underline underline-offset-2"
          >
            Reintentar
          </button>
        )}
        <div className="mt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={onLogout}
            className={`${CONTROL} min-h-[var(--sidebar-control)] flex-1 py-1 border-[length:var(--line-hair)] border-on-band bg-transparent text-on-band`}
          >
            Cerrar sesión
          </button>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  )
}
