import { Link } from 'react-router'
import { useCurrentInView } from './use-current-in-view'

export type TabLink = { label: string; href: string }

/** One row that scrolls sideways on the phone. */
export const TAB_ROW =
  'flex shrink-0 overflow-x-auto [scrollbar-width:none] md:flex-wrap md:overflow-visible border-b-2 border-ink [&::-webkit-scrollbar]:hidden'

/** The pages of a section, one tab each. The page the visitor is on is marked by `current`. */
export function TabLinks({
  label,
  links,
  current,
}: {
  label: string
  links: readonly TabLink[]
  current: string
}) {
  const nav = useCurrentInView(current)
  return (
    <nav ref={nav} aria-label={label} className={TAB_ROW}>
      {links.map((link) => {
        const isCurrent = link.href === current
        return (
          <Link
            key={link.href}
            to={link.href}
            aria-current={isCurrent ? 'page' : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-4 [font:var(--text-price)] ${isCurrent ? '-mb-0.5 border-2 border-b-0 border-ink bg-paper-deep text-ink' : 'border-2 border-b-0 border-transparent text-ink-muted'}`}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
