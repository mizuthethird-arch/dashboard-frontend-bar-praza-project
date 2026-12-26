/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Enforces the Bar Praza design guide in code: colors, fonts, type scale and
// token usage. Every file under src is scanned, except test files. Files are
// read from disk, because Vitest does not return CSS contents through ?raw.

const SRC_DIR = fileURLToPath(new URL('..', import.meta.url))
const SCANNED_EXTENSIONS = ['.ts', '.tsx', '.css', '.svg']

function readSourceTree(dir: string): Record<string, string> {
  const sources: Record<string, string> = {}
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      Object.assign(sources, readSourceTree(path))
      continue
    }
    const isTest = /\.test\.(ts|tsx)$/.test(entry.name)
    if (isTest || !SCANNED_EXTENSIONS.some((extension) => entry.name.endsWith(extension))) continue
    const key = `src/${relative(SRC_DIR, path).split(sep).join('/')}`
    sources[key] = readFileSync(path, 'utf8')
  }
  return sources
}

const sources = readSourceTree(SRC_DIR)

const TOKENS_FILE = 'src/styles/tokens.css'
const tokensCss = sources[TOKENS_FILE]

const FONTS_FILE = 'src/styles/fonts.css'

const isTokenFile = (file: string) => file === TOKENS_FILE || file === FONTS_FILE
const isExempt = (file: string) => isTokenFile(file)

const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/
const FONT_FAMILY_NAME = /\b(?:Bungee|Archivo|Helvetica Neue|Arial Black|Impact)\b/
const ARBITRARY_TYPE = /\b(?:text|leading|tracking)-\[\d/
const TAILWIND_PALETTE_COLOR =
  /\b(?:bg|text|border|fill|stroke|ring|shadow|outline|accent|caret|decoration|divide|placeholder|from|via|to)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d{2,3})?)\b/

function violationsFor(pattern: RegExp): string[] {
  const found: string[] = []
  for (const [file, content] of Object.entries(sources)) {
    if (isExempt(file)) continue
    content.split('\n').forEach((line, index) => {
      if (pattern.test(line)) found.push(`${file}:${index + 1}: ${line.trim()}`)
    })
  }
  return found
}

function declaredTokens(): Set<string> {
  return new Set([...tokensCss.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]))
}

function hexTokens(block: string): Record<string, string> {
  const entries = [...block.matchAll(/(--[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)]
  return Object.fromEntries(entries.map((match) => [match[1], match[2].toLowerCase()]))
}

const dayBlock = [...tokensCss.matchAll(/:root\s*\{([^}]*)\}/g)].map((match) => match[1]).join('\n')
const nightBlock = tokensCss.match(/:root\[data-theme=['"]night['"]\]\s*\{([^}]*)\}/)?.[1] ?? ''

describe('colors', () => {
  it('uses no raw hex, rgb or hsl values outside the tokens file', () => {
    expect(violationsFor(RAW_COLOR)).toEqual([])
  })

  it('uses only theme color utilities, never the default Tailwind palette', () => {
    expect(violationsFor(TAILWIND_PALETTE_COLOR)).toEqual([])
  })

  it('defines the day palette exactly as the design guide specifies', () => {
    expect(hexTokens(dayBlock)).toMatchObject({
      '--paper': '#e9e1d3',
      '--paper-deep': '#ddd4c4',
      '--ink': '#1c1a17',
      '--ink-muted': '#5a5249',
      '--band': '#1c1a17',
      '--on-band': '#e9e1d3',
      '--naranja': '#e8892b',
      '--naranja-text': '#9a4e12',
      '--olive': '#55632a',
      '--vino': '#9c2f24',
      '--shadow-color': '#1c1a17',
    })
  })

  it('defines every day color again for night, with no missing or extra tokens', () => {
    const day = Object.keys(hexTokens(dayBlock)).sort()
    const night = Object.keys(hexTokens(nightBlock)).sort()
    expect(night).toEqual(day)
  })

  it('defines the night palette exactly as the dark reference specifies', () => {
    expect(hexTokens(nightBlock)).toMatchObject({
      '--paper': '#151412',
      '--paper-deep': '#221e1b',
      '--band': '#0f0e0c',
      '--ink': '#efe7d8',
      '--shadow-color': '#e8892b',
    })
  })
})

// The login artwork keeps its own palette: most of the drawing is printed on cream
// and orange, so it does not follow the interface colours from theme to theme. The
// shapes that sit on the paper itself are the ones the dark reference recolours.
describe('artwork palette', () => {
  const ARTWORK_TOKENS = [
    '--art-cream',
    '--art-ink',
    '--art-orange',
    '--art-awning',
    '--art-olive',
    '--art-vino',
    '--art-arc',
    '--art-outline',
    '--art-squiggle',
    '--art-banner',
    '--art-badge',
    '--art-badge-label',
  ]

  it('defines the day artwork values', () => {
    expect(hexTokens(dayBlock)).toMatchObject({
      '--art-cream': '#e9e1d3',
      '--art-ink': '#1c1a17',
      '--art-orange': '#e8892b',
      '--art-awning': '#9a4e12',
      '--art-olive': '#55632a',
      '--art-vino': '#9c2f24',
      '--art-arc': '#ddd4c4',
      '--art-outline': '#1c1a17',
      '--art-squiggle': '#1c1a17',
      '--art-banner': '#1c1a17',
      '--art-badge': '#1c1a17',
      '--art-badge-label': '#e8892b',
    })
  })

  it('recolours only what the dark reference recolours', () => {
    const day = hexTokens(dayBlock)
    const night = hexTokens(nightBlock)

    // The paper is dark, so the figures that were drawn in ink on the paper come
    // back in cream, and the two ink accents turn to the reference gold.
    expect(night['--art-arc']).toBe('#34302a')
    expect(night['--art-outline']).toBe('#efe7d8')
    expect(night['--art-squiggle']).toBe('#e3a93b')
    expect(night['--art-banner']).toBe('#e3a93b')
    // The badge inverts: an orange plate with a dark label.
    expect(night['--art-badge']).toBe('#e8892b')
    expect(night['--art-badge-label']).toBe('#1c1a17')

    // Everything printed on cream or orange is unchanged.
    for (const token of [
      '--art-cream',
      '--art-ink',
      '--art-orange',
      '--art-awning',
      '--art-olive',
      '--art-vino',
    ]) {
      expect(night[token], token).toBe(day[token])
    }
  })

  it('exposes every artwork colour as a theme utility', () => {
    for (const token of ARTWORK_TOKENS) {
      const utility = token.replace(/^--art-/, '')
      expect(tokensCss).toContain(`--color-art-${utility}: var(${token});`)
    }
  })

  it('draws the figures from the artwork tokens only', () => {
    const artwork = sources['src/features/auth/LoginArtwork.tsx']
    expect(artwork, 'the artwork component exists').toBeTruthy()
    for (const token of ARTWORK_TOKENS) {
      const utility = token.replace(/^--art-/, '')
      expect(artwork, utility).toMatch(new RegExp(`(?:fill|stroke)-art-${utility}\\b`))
    }
  })
})

describe('fonts', () => {
  it('uses the design typefaces only through tokens', () => {
    expect(violationsFor(FONT_FAMILY_NAME)).toEqual([])
  })

  it('maps display to Bungee and body to Archivo', () => {
    expect(tokensCss).toMatch(/--typeface-display:\s*Bungee/)
    expect(tokensCss).toMatch(/--typeface-body:\s*Archivo/)
  })
})

describe('type scale', () => {
  it('sets font sizes, line heights and tracking only through type tokens', () => {
    expect(violationsFor(ARBITRARY_TYPE)).toEqual([])
  })

  it('defines the guide type roles with their exact sizes', () => {
    expect(tokensCss).toMatch(/--text-display-xl:\s*400 72px \/ 72px var\(--typeface-display\)/)
    expect(tokensCss).toMatch(/--text-heading:\s*700 28px \/ 34px var\(--typeface-body\)/)
    expect(tokensCss).toMatch(/--text-body:\s*400 16px \/ 24px var\(--typeface-body\)/)
    expect(tokensCss).toMatch(/--text-caption:\s*600 12px \/ 16px var\(--typeface-body\)/)
  })
})

describe('token references', () => {
  it('references only tokens that tokens.css defines', () => {
    const defined = declaredTokens()
    const undefinedRefs: string[] = []
    for (const [file, content] of Object.entries(sources)) {
      if (isTokenFile(file)) continue
      content.split('\n').forEach((line, index) => {
        for (const match of line.matchAll(/var\((--[a-z0-9-]+)/g)) {
          if (!defined.has(match[1])) undefinedRefs.push(`${file}:${index + 1}: ${match[1]}`)
        }
      })
    }
    expect(undefinedRefs).toEqual([])
  })
})

const LOGIN_VIEW_FILES = [
  'LoginPage.tsx',
  'AuthShell.tsx',
  'LoginIcons.tsx',
  'EmailSignIn.tsx',
  'LinkSent.tsx',
  'PasswordResetViews.tsx',
  'MagicLinkSignIn.tsx',
  'WaitingViews.tsx',
  'TextField.tsx',
]
const loginViews = LOGIN_VIEW_FILES.map((name) => sources[`src/features/auth/${name}`]).join('\n')

describe('responsive layout', () => {
  const loginPage = loginViews

  it('treats every width below 1280 as the mobile layout', () => {
    // The desktop layout may only start at xl (1280px). A md/sm/lg layout class
    // here would move that breakpoint and silently change the mobile design.
    expect(loginPage).toMatch(/\bxl:/)
    expect(loginPage).not.toMatch(/\b(?:sm|md|lg):/)
  })

  it('declares the compact layout tokens the login page uses', () => {
    for (const token of [
      '--band-width-mobile',
      '--wordmark-letter-size-mobile',
      '--wordmark-gap-mobile',
      '--text-band-label-mobile',
    ]) {
      expect(tokensCss).toContain(`${token}:`)
      expect(loginPage).toContain(`var(${token})`)
    }
  })
})

describe('view changes', () => {
  const loginPage = sources['src/features/auth/LoginPage.tsx']
  const machine = sources['src/features/auth/useLoginMachine.ts']

  // D10: every view change slides, so a view can only be switched through changeView.
  it('switches views only through changeView, which owns the slide', () => {
    const start = machine.indexOf('const changeView = ')
    const end = machine.indexOf('useEffect', start)
    expect(start, 'changeView exists').toBeGreaterThan(-1)
    const changeView = machine.slice(start, end)
    expect(changeView).toContain('setMotion')
    expect(machine.replace(changeView, '')).not.toMatch(/setView\(/)
    expect(loginPage).not.toMatch(/setView\(/)
  })

  // A refusal is a toast over the form, not a view change, so it never slides the panel.
  it('tells a refusal in a toast that is not a view', () => {
    expect(loginViews).toContain('data-toast')
    expect(loginViews).toMatch(/role="alert"\s+data-toast/)
    expect(sources['src/index.css']).toContain('@keyframes toast-in')
    expect(sources['src/index.css']).toContain('@keyframes toast-out')
  })

  // A refusal is a toast over the form, not a view change, so it never slides the panel.
  it('tells a refusal in a toast that is not a view', () => {
    expect(loginViews).toContain('data-toast')
    expect(loginViews).toMatch(/role="alert"\s+data-toast/)
    expect(sources['src/index.css']).toContain('@keyframes toast-in')
    expect(sources['src/index.css']).toContain('@keyframes toast-out')
  })

  it('renders every view inside the one panel that carries the slide', () => {
    expect(loginPage).toMatch(/data-panel=\{view\}\s+data-motion=\{motion\}/)
    expect(loginPage.match(/data-panel=/g)).toHaveLength(1)
  })

  it('declares the slide as tokens and keyframes', () => {
    expect(tokensCss).toMatch(/--panel-shift:/)
    expect(tokensCss).toMatch(/--panel-duration:/)
    const css = sources['src/index.css']
    expect(css).toContain('@keyframes panel-leave')
    expect(css).toContain('@keyframes panel-enter')
  })
})

// D11: a touch screen has no hover (Tailwind only applies hover: where a pointer can
// hover), so a press has to show the same inverted look the hover shows.
describe('touch press state', () => {
  it('gives every hover colour utility an active twin in the same class list', () => {
    const missing: string[] = []
    for (const [file, content] of Object.entries(sources)) {
      // The shared control classes live in controls.ts: they need their twins too.
      if (!file.endsWith('.tsx') && !file.endsWith('controls.ts')) continue
      content.split('\n').forEach((line, index) => {
        for (const [, utility] of line.matchAll(/\bhover:((?:bg|text|border)-[a-z-]+)/g)) {
          if (!line.includes(`active:${utility}`)) {
            missing.push(`${file}:${index + 1}: hover:${utility} has no active:${utility}`)
          }
        }
      })
    }
    expect(missing).toEqual([])
  })
})

describe('scrollbars', () => {
  const css = sources['src/index.css']

  it('declares the scrollbar as tokens', () => {
    for (const token of ['--scrollbar-size', '--scrollbar-thumb', '--scrollbar-track']) {
      expect(tokensCss).toContain(`${token}:`)
    }
  })

  it('draws the scrollbar from the tokens: square, ink on sunken paper', () => {
    expect(css).toMatch(/scrollbar-color:\s*var\(--scrollbar-thumb\)\s+var\(--scrollbar-track\)/)
    expect(css).toMatch(/::-webkit-scrollbar\s*\{[^}]*width:\s*var\(--scrollbar-size\)/)
    expect(css).toMatch(
      /::-webkit-scrollbar-thumb\s*\{[^}]*background-color:\s*var\(--scrollbar-thumb\)/,
    )
    expect(css).toMatch(
      /::-webkit-scrollbar-track\s*\{[^}]*background-color:\s*var\(--scrollbar-track\)/,
    )
    expect(css).not.toMatch(/::-webkit-scrollbar[^{]*\{[^}]*border-radius/)
  })

  it('follows the day and night themes through the colour tokens', () => {
    expect(tokensCss).toMatch(/--scrollbar-thumb:\s*var\(--ink\)/)
    expect(tokensCss).toMatch(/--scrollbar-track:\s*var\(--paper-deep\)/)
  })
})

describe('sidebar height', () => {
  const sidebar = sources['src/features/dashboard/Sidebar.tsx']

  // The sidebar must fit the viewport on short screens: its vertical spacing follows the
  // screen height between a floor and a ceiling, never a fixed size.
  it('scales the vertical spacing with the screen height through one token', () => {
    expect(tokensCss).toMatch(
      /--sidebar-space:\s*clamp\(var\(--space-1\),\s*1dvh,\s*var\(--space-2\)\)/,
    )
    expect(sidebar).toContain('pt-[var(--sidebar-space)]')
    expect(sidebar).toContain('mt-[var(--sidebar-space)]')
  })

  it('shrinks the rows, icons and gaps through tokens on short desktop screens', () => {
    expect(sidebar).toContain('py-[var(--sidebar-row-pad)]')
    expect(sidebar).toContain('gap-[var(--sidebar-gap)]')
    expect(sidebar).toContain('[font:var(--sidebar-font)]')
    expect(tokensCss).toMatch(/@media \(min-width: 768px\) and \(max-height: 1000px\)/)
    expect(tokensCss).toMatch(/@media \(min-width: 768px\) and \(max-height: 800px\)/)
    expect(tokensCss).toMatch(/@media \(min-width: 768px\) and \(max-height: 720px\)/)
  })

  it('keeps 16px of vertical padding on every row and scrolls the menu when it does not fit', () => {
    expect(tokensCss).toMatch(/--sidebar-row-pad:\s*var\(--space-4\)/)
    expect(tokensCss).not.toMatch(/--sidebar-row-pad:[^;]*;[\s\S]*--sidebar-row-pad:/)
    expect(sidebar).toContain('overflow-y-auto')
    expect(sidebar.indexOf('aria-label="Salón"')).toBeGreaterThan(
      sidebar.indexOf('overflow-y-auto'),
    )
    expect(sidebar).toMatch(/<\/div>\s*<nav\s+aria-label="Salón"/)
    expect(sidebar).toContain('[--scrollbar-thumb:var(--on-band)]')
  })

  it('uses no fixed vertical gap of 12px or more inside the sidebar', () => {
    expect(sidebar).not.toMatch(/\b(?:mt|pt|pb)-(?:3|4|6|8)\b/)
  })
})

describe('modal and page motion', () => {
  const css = sources['src/index.css']

  it('defines the backdrop and modal motions with the shared duration', () => {
    expect(css).toMatch(/\[data-motion='backdrop'\]\s*{[^}]*var\(--panel-duration\)/)
    expect(css).toMatch(/\[data-motion='modal'\]\s*{[^}]*var\(--panel-duration\)/)
  })

  it('gives every dialog in the app the backdrop motion', () => {
    expect(sources['src/features/dashboard/PauseDialog.tsx']).toContain('data-motion="backdrop"')
  })

  it('draws the phone menu scrim and width from tokens, not raw values', () => {
    const shell = sources['src/features/dashboard/StaffShell.tsx']
    expect(shell).toContain('bg-[var(--scrim)]')
    expect(shell).not.toContain('bg-ink/50')
    expect(shell).not.toContain('85vw')
    expect(sources['src/styles/tokens.css']).toMatch(/--scrim:/g)
  })

  it('lets the phone menu scroll by itself when its content is taller than the screen', () => {
    const shell = sources['src/features/dashboard/StaffShell.tsx']
    expect(shell).toMatch(/min-h-0 flex-1 overflow-y-auto[^"]*\[&>aside\]:h-auto/)
  })

  it('gives the phone menu the drawer motion, with the shared duration', () => {
    expect(sources['src/features/dashboard/StaffShell.tsx']).toContain('data-motion="drawer"')
    expect(sources['src/features/dashboard/StaffShell.tsx']).toContain('data-motion="drawer-panel"')
    expect(css).toMatch(/\[data-motion='drawer-panel'\]\s*{[^}]*var\(--panel-duration\)/)
    expect(css).toMatch(
      /\[data-motion='drawer'\]\[data-leaving\]\s*>\s*\[data-motion='drawer-panel'\]/,
    )
  })
})

describe('page enter motion', () => {
  // A kept last frame leaves a transform on the content, which then holds its fixed children: a
  // dialog's backdrop would cover the content only, and the menu beside it would stay usable.
  it('lets go of the content once it has ended', () => {
    const rules = sources['src/index.css'].match(/\[data-motion='enter'\]\s*{[^}]*}/g) ?? []
    expect(rules.join('\n')).toMatch(/animation:\s*panel-enter\b/)
    expect(rules.filter((rule) => /\b(?:both|forwards)\b/.test(rule))).toEqual([])
  })
})

describe('modal closing motion', () => {
  it('defines the leaving state for the backdrop and the modal', () => {
    const css = sources['src/index.css']
    expect(css).toMatch(/\[data-motion='backdrop'\]\[data-leaving\]/)
    expect(css).toMatch(/\[data-motion='modal'\]\[data-leaving\]/)
  })
})
