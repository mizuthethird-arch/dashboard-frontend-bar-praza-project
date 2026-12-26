import { Link } from 'react-router'
import { CONTROL } from '../auth/controls'
import { ThemeToggle } from '../theme/ThemeToggle'
import { DASHBOARD_ROUTE } from '../auth/routes'
import { NavIcon } from './nav-icons'
import { roleLabel, visibleNav, type NavItem } from './nav'
import { useCurrentInView } from './use-current-in-view'
import type { Me } from './api/contracts'

const SECTIONS = ['Hoy', 'Carta y almacén', 'El bar', 'Contenido'] as const

const CURRENT_LINK =
  'flex scroll-my-12 items-center gap-3 bg-naranja px-4 py-[var(--sidebar-row-pad)] text-left text-on-naranja [font:var(--sidebar-font)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band'
const LINK =
  'flex items-center gap-3 px-4 py-[var(--sidebar-row-pad)] text-left text-on-band [font:var(--sidebar-font)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band'

function NavEntry({ item, current, count }: { item: NavItem; current: string; count?: number }) {
  const isCurrent = item.pages ? item.pages.includes(current) : item.href === current
  return (
    <Link
      to={item.href}
      aria-current={isCurrent ? 'page' : undefined}
      className={isCurrent ? CURRENT_LINK : LINK}
    >
      <NavIcon name={item.key} />
      <span>{item.label}</span>
      {count ? (
        <span
          className={`ml-auto rounded-pill px-2 [font:var(--text-caption)] ${isCurrent ? 'bg-band text-on-band' : 'bg-on-band text-band'}`}
        >
          {count}
        </span>
      ) : null}
    </Link>
  )
}

/**
 * The sidebar: the PRAZA BAR wordmark, the orders tag, the sections the visitor may see, and the signed-in visitor with sign-out.
 * The page the visitor is on is marked by `current`.
 */
export function Sidebar({
  current,
  me,
  meFailed = false,
  accepting,
  counts = {},
  onRetryMe,
  onLogout,
}: {
  current: string
  me: Me | undefined
  meFailed?: boolean
  /** Whether the bar accepts orders; the tag is left out while it is unknown. */
  accepting?: boolean
  /** The number shown beside each item key; zero shows nothing. */
  counts?: Partial<Record<string, number>>
  onRetryMe?: () => void
  onLogout: () => void
}) {
  const nav = useCurrentInView(current)
  const items = visibleNav(me?.permissions ?? [])
  const main = items.filter((item) => item.group === 'main')
  const bar = items.filter((item) => item.group === 'bar')

  return (
    <aside className="flex h-dvh flex-col bg-band text-on-band">
      <Link
        to={DASHBOARD_ROUTE}
        aria-label="Bar Praza, ir a Resumen"
        className="block px-4 pt-[var(--sidebar-space)] text-center text-naranja [font:var(--text-band-label)]"
      >
        PRAZA
        <small className="mt-1 block pl-[var(--wordmark-tracking)] text-on-band [font:var(--text-caption)] tracking-[var(--wordmark-tracking)]">
          BAR
        </small>
      </Link>
      {/* As high as a button: the border is not seen, it only takes the button's border width. */}
      {accepting !== undefined && (
        <p
          className={`mt-[var(--sidebar-space)] flex min-h-[var(--control-min-height)] flex-none items-center justify-center border-y-[length:var(--line-hair)] border-transparent py-4 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${
            accepting ? 'bg-olive text-paper' : 'bg-vino text-paper'
          }`}
        >
          {accepting ? 'Pedidos abiertos' : 'Pedidos pausados'}
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [--scrollbar-thumb:var(--on-band)] [--scrollbar-track:var(--band)]">
        <nav ref={nav} aria-label="Principal" className="flex flex-col gap-[var(--sidebar-gap)]">
          {SECTIONS.map((section) => {
            const inSection = main.filter((item) => item.section === section)
            if (inSection.length === 0) return null
            return (
              <div key={section} className="flex flex-col gap-[var(--sidebar-gap)]">
                <p className="mt-[var(--sidebar-space)] px-4 text-on-band/70 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
                  {section}
                </p>
                {inSection.map((item) => (
                  <NavEntry key={item.key} item={item} current={current} count={counts[item.key]} />
                ))}
              </div>
            )
          })}
        </nav>
      </div>
      <nav
        aria-label="Salón"
        className="flex flex-col gap-[var(--sidebar-gap)] border-t border-on-band/30 pt-[var(--sidebar-space)]"
      >
        {bar.map((item) => (
          <NavEntry key={item.key} item={item} current={current} count={counts[item.key]} />
        ))}
      </nav>
      <div className="flex flex-col gap-1 border-t border-on-band/30 px-4 pt-[var(--sidebar-space)] pb-[var(--sidebar-space)] [font:var(--text-small)]">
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
