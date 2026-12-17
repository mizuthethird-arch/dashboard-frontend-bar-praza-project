import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : []
  })
}

describe('the auth channel', () => {
  it('is opened by one module only', () => {
    const openers = sourceFiles(SRC).filter((file) =>
      readFileSync(file, 'utf8').includes('new BroadcastChannel('),
    )
    expect(openers.map((file) => file.slice(SRC.length + 1).replace(/\\/g, '/'))).toEqual([
      'features/auth/auth-sync.ts',
    ])
  })
})

describe('the login page', () => {
  it('stays small after the split into one file per view', () => {
    const lines = readFileSync(join(__dirname, 'LoginPage.tsx'), 'utf8').split('\n').length
    expect(lines).toBeLessThan(450)
  })
})
