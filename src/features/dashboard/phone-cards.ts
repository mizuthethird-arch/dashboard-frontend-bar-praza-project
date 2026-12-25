import type { CSSProperties } from 'react'

/** The props that turn a table into cards on the phone, where each value carries its heading. */
export function phoneCards(headings: readonly string[]) {
  const labels = headings.map((heading, index) => [
    `--h${index + 1}`,
    JSON.stringify(heading === 'Acciones' ? '' : heading),
  ])
  return { 'data-phone-cards': '', style: Object.fromEntries(labels) as CSSProperties }
}
