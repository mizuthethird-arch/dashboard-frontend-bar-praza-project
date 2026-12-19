import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NAV_ITEMS } from './features/dashboard/nav'

const doc = readFileSync(new URL('../docs/ux/panel-states.md', import.meta.url), 'utf8')
const REQUIRED_ROWS = ['Título', 'Vacío', 'Sin acceso']

function sectionOf(title: string): string {
  const start = doc.indexOf(`\n## ${title}\n`)
  if (start === -1) return ''
  const next = doc.indexOf('\n## ', start + 1)
  return doc.slice(start, next === -1 ? undefined : next)
}

function rowsOf(section: string): string[][] {
  return section
    .split('\n')
    .filter((line) => line.startsWith('|') && !line.includes('---') && !line.includes('| Estado |'))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    )
}

describe('docs/ux/panel-states.md', () => {
  it('explains the four patterns every section reuses', () => {
    const patterns = sectionOf('Patrones')
    for (const word of ['Skeleton', 'BlockFailure', 'NoAccess', 'Block', 'Reintentar']) {
      expect(patterns).toContain(word)
    }
  })

  it.each(NAV_ITEMS.map((item) => item.label))('has a section for %s', (label) => {
    expect(sectionOf(label)).not.toBe('')
  })

  it.each(NAV_ITEMS.map((item) => item.label))(
    'gives %s a title, an empty state and a forbidden state in es and gl',
    (label) => {
      const rows = rowsOf(sectionOf(label))
      for (const name of REQUIRED_ROWS) {
        const row = rows.find((cells) => cells[0] === name)
        expect(row, `${label}: ${name}`).toBeDefined()
        expect(row).toHaveLength(3)
        expect(row?.[1]).not.toBe('')
        expect(row?.[2]).not.toBe('')
      }
    },
  )

  it('gives every destructive confirmation both languages', () => {
    const rows = rowsOf(sectionOf('Confirmaciones'))
    expect(rows.length).toBeGreaterThanOrEqual(4)
    for (const cells of rows) {
      expect(cells).toHaveLength(3)
      expect(cells.every((cell) => cell !== '')).toBe(true)
    }
  })
})
