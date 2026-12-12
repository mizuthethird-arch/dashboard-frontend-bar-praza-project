import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function sourceFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    const isSource = /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)
    return isSource ? [path] : []
  })
}

describe('the shipped features', () => {
  it('hold no TEST ONLY code', () => {
    const marked = sourceFiles(join(__dirname, 'features')).filter((path) =>
      readFileSync(path, 'utf8').includes('TEST ONLY'),
    )
    expect(marked).toEqual([])
  })
})
