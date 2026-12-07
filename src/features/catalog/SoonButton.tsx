import type { ReactNode } from 'react'

/** A control of the design that is not built yet: announced as unavailable, with no action. */
export function SoonButton({
  label,
  className,
  children,
}: {
  label: string
  className: string
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      aria-disabled="true"
      aria-label={label}
      title="Próximamente"
      className={`${className} cursor-not-allowed opacity-60`}
    >
      {children}
    </button>
  )
}
