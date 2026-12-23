import type { ReactNode } from 'react'
import { WARNING_PATH } from './Warning'

export type TagTone = 'ok' | 'warn' | 'late' | 'off'

const TONES: Record<TagTone, { look: string; icon: string }> = {
  ok: { look: 'border-ink bg-olive text-paper', icon: 'M20 6 9 17l-5-5' },
  warn: { look: 'border-naranja-text bg-naranja/25 text-ink', icon: WARNING_PATH },
  late: { look: 'border-ink bg-vino text-paper', icon: WARNING_PATH },
  off: {
    look: 'border-ink-muted bg-paper-deep text-ink-muted',
    icon: 'M12 3v9M18.4 6.6a9 9 0 1 1-12.8 0',
  },
}

/** The state of a row, as a pill with an icon. */
export function Tag({ tone, children }: { tone: TagTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${TONES[tone].look}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
        className="size-4 shrink-0"
      >
        <path d={TONES[tone].icon} />
      </svg>
      {children}
    </span>
  )
}
