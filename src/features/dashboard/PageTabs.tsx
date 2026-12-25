import { useContext } from 'react'
import { Link } from 'react-router'
import { DashboardServices } from './api/services'
import { canOpen } from './nav'
import { TAB_ROW } from './TabLinks'
import { useCurrentInView } from './use-current-in-view'
import { useResource } from './use-resource'

export type PageTab = { href: string; label: string }

const TAB =
  'inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-2 px-4 font-semibold'

/** The pages of one section that the visitor may open, as a row of links. */
export function PageTabs({
  label,
  tabs,
  current,
}: {
  label: string
  tabs: PageTab[]
  current: string
}) {
  const nav = useCurrentInView(current)
  const { api } = useContext(DashboardServices)
  const held = useResource(() => api.me()).data?.permissions ?? []
  return (
    <nav ref={nav} aria-label={label} className={TAB_ROW}>
      {tabs
        .filter((tab) => canOpen(tab.href, held))
        .map((tab) => (
          <Link
            key={tab.href}
            to={tab.href}
            aria-current={tab.href === current ? 'page' : undefined}
            className={`${TAB} ${
              tab.href === current
                ? 'border-ink border-b-0 bg-paper-deep text-ink'
                : 'border-transparent text-ink-muted'
            }`}
          >
            {tab.label}
          </Link>
        ))}
    </nav>
  )
}
