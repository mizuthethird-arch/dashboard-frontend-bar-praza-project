import { Link } from 'react-router'

export type TabLink = { label: string; href: string }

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
  return (
    <nav aria-label={label} className="flex flex-wrap border-b-2 border-ink">
      {links.map((link) => {
        const isCurrent = link.href === current
        return (
          <Link
            key={link.href}
            to={link.href}
            aria-current={isCurrent ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center px-4 [font:var(--text-price)] ${isCurrent ? '-mb-0.5 border-2 border-b-0 border-ink bg-paper-deep text-ink' : 'border-2 border-b-0 border-transparent text-ink-muted'}`}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
