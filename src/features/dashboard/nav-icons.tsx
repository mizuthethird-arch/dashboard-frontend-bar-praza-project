import type { ReactNode } from 'react'

const PATHS: Record<string, ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </>
  ),
  orders: (
    <>
      <path d="M6 2h12v20l-3-2-3 2-3-2-3 2Z" />
      <path d="M9 7h6M9 11h6" />
    </>
  ),
  menu: (
    <>
      <path d="M12 7v14" />
      <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3Z" />
    </>
  ),
  stock: (
    <>
      <path d="M21 8 12 3 3 8v8l9 5 9-5Z" />
      <path d="m3 8 9 5 9-5M12 13v8" />
    </>
  ),
  purchases: (
    <>
      <path d="M2 5h12v12H2ZM14 9h4l4 4v4h-8Z" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  hours: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  tables: (
    <>
      <path d="M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3Z" />
      <path d="M14 14h3v3h-3ZM18 18h3v3h-3Z" />
    </>
  ),
  bar: (
    <>
      <path d="M2 7 6.4 2.6h11.2L22 7M2 7h20M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M9 22v-4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v4" />
    </>
  ),
  reviews: <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 3 1.1-6.2L3 9.7l6.2-.9Z" />,
  channels: (
    <>
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="5" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
    </>
  ),
  customers: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6" />
    </>
  ),
  timeclock: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M12 11v4l3 2" />
    </>
  ),
  mytime: (
    <>
      <circle cx="12" cy="14" r="8" />
      <path d="M12 10v4l2 2M9 2h6" />
    </>
  ),
  reports: <path d="M3 3v18h18M8 17v-6M13 17V7M18 17v-3" />,
  intel: (
    <>
      <path d="M9 18h6M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V18h6v-1.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2Z" />
    </>
  ),
  staff: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  console: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  agenda: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  historia: (
    <>
      <path d="M4 3h13a3 3 0 0 1 3 3v15H7a3 3 0 0 1-3-3Z" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>
  ),
  announcements: (
    <>
      <path d="m3 11 18-8v18L3 13Z" />
      <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
    </>
  ),
  growth: <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />,
  alerts: <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M10 21h4" />,
  hardware: (
    <>
      <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <path d="M6 14h12v7H6Z" />
    </>
  ),
  kitchen: (
    <>
      <path d="M6 14a4 4 0 1 1 1-7.9 5 5 0 0 1 10 0A4 4 0 1 1 18 14v7H6Z" />
      <path d="M6 17h12" />
    </>
  ),
  take: (
    <>
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <path d="M12 18h.01" />
    </>
  ),
}

/** The line icon of a sidebar item, on the 24 px grid of the design. */
export function NavIcon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-[var(--sidebar-icon)] flex-none"
    >
      {PATHS[name]}
    </svg>
  )
}
