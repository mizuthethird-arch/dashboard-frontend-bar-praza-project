import type { ReactNode } from 'react'

export type TagTone = 'ok' | 'warn' | 'late' | 'off'

const TONES: Record<TagTone, string> = {
  ok: 'border-ink bg-olive text-paper',
  warn: 'border-naranja-text bg-paper text-naranja-text',
  late: 'border-ink bg-vino text-paper',
  off: 'border-ink-muted bg-paper-deep text-ink-muted',
}

/** The state of a row, as a pill. */
export function Tag({ tone, children }: { tone: TagTone; children: ReactNode }) {
  return (
    <span
      className={`inline-block rounded-full border-2 px-2.5 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${TONES[tone]}`}
    >
      {children}
    </span>
  )
}
