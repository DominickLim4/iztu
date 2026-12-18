import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contrast, parseHex, rgbToHex } from '@/ui/color'
import { deriveTheme, type PaletteInput } from '@/ui/palette'
import { PRESETS, PRESET_HUE, STICKY_DEFAULT } from './sticky-colors'

// A sticky note is its hue mixed into the sheet, and its text is the theme's text colour: the text
// has to read at 4.5:1 or more on all six colours in every theme (custom ones included), the note
// has to show on the canvas around it, and the six have to stay apart from one another. The values
// checked are the ones board-canvas.css draws with (its block of sticky colours).

/** What color-mix(in srgb, hue share, sheet) draws: the paper board-canvas.css gives a note. */
function stickyPaper(hue: string, sheet: string, share: number): string {
  const a = parseHex(hue)
  const b = parseHex(sheet)
  if (a === null || b === null) throw new Error(`not a #rrggbb colour: ${hue} / ${sheet}`)
  const mix = (x: number, y: number) => x * share + y * (1 - share)
  return rgbToHex({ r: mix(a.r, b.r), g: mix(a.g, b.g), b: mix(a.b, b.b) })
}

/** Text on a sticky note: WCAG AA for body text. */
const TEXT_MIN = 4.5
/** A sticky against the canvas (the surface): enough to see where it starts and ends. */
const SHOWS_MIN = 1.12

type Tokens = (name: string) => string | undefined
type Scheme = 'light' | 'dark'

/** The declarations of each rule of a stylesheet, by its selector. */
function rules(css: string): Map<string, Map<string, string>> {
  const found = new Map<string, Map<string, string>>()
  const bare = css.replace(/\/\*[\s\S]*?\*\//gu, '')
  for (const match of bare.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
    const selector = (match[1] ?? '').trim().replace(/\s+/gu, ' ')
    const declarations = found.get(selector) ?? new Map<string, string>()
    for (const declaration of (match[2] ?? '').matchAll(/(--[a-z0-9-]+):\s*([^;]+);/gu)) {
      declarations.set(declaration[1] ?? '', (declaration[2] ?? '').trim())
    }
    found.set(selector, declarations)
  }
  return found
}

const canvasCss = rules(readFileSync(new URL('./board-canvas.css', import.meta.url), 'utf8'))
const lightBlock = canvasCss.get('.bc') ?? new Map<string, string>()
const darkBlock = canvasCss.get(":root[data-scheme='dark'] .bc") ?? new Map<string, string>()

/** The share of the hue in a sticky's paper, as board-canvas.css gives it for the scheme. */
function mixOf(scheme: Scheme): number {
  const value =
    (scheme === 'dark' ? darkBlock.get('--bc-sticky-mix') : undefined) ??
    lightBlock.get('--bc-sticky-mix')
  const percent = /^(\d+(?:\.\d+)?)%$/u.exec(value ?? '')?.[1]
  if (percent === undefined)
    throw new Error(`--bc-sticky-mix is not a percentage: ${String(value)}`)
  return Number(percent) / 100
}

function failures(label: string, tokens: Tokens, scheme: Scheme): string[] {
  const found: string[] = []
  const sheet = tokens('sheet') ?? ''
  const surface = tokens('surface') ?? ''
  const text = tokens('text') ?? ''
  const papers = PRESETS.map((preset) => {
    const paper = stickyPaper(tokens(PRESET_HUE[preset]) ?? '', sheet, mixOf(scheme))
    const reads = contrast(text, paper)
    const shows = contrast(paper, surface)
    if (reads < TEXT_MIN) found.push(`${label} ${preset}: text ${reads.toFixed(2)}`)
    if (shows < SHOWS_MIN) found.push(`${label} ${preset}: shows ${shows.toFixed(2)}`)
    return paper
  })
  // Six notes that look alike say nothing: no two papers may be the same colour.
  if (new Set(papers).size !== papers.length) found.push(`${label}: two papers alike`)
  return found
}

function themeBlocks(css: string): Map<string, Map<string, string>> {
  const blocks = new Map<string, Map<string, string>>()
  for (const match of css.matchAll(/\[data-theme='([a-z-]+)'\]\s*\{([^}]*)\}/g)) {
    const [, id = '', body = ''] = match
    const tokens = new Map<string, string>()
    for (const token of body.matchAll(/(--[a-z0-9-]+|color-scheme):\s*([^;]+);/g)) {
      tokens.set(token[1] ?? '', (token[2] ?? '').trim())
    }
    for (const [name, value] of tokens) {
      const ref = /^var\((--[a-z0-9-]+)\)$/.exec(value)?.[1]
      if (ref !== undefined) tokens.set(name, tokens.get(ref) ?? value)
    }
    blocks.set(id, tokens)
  }
  return blocks
}

function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const randomHex = (next: () => number) =>
  `#${Math.floor(next() * 0xffffff)
    .toString(16)
    .padStart(6, '0')}`

const builtIn = themeBlocks(
  readFileSync(new URL('../../../ui/tokens.css', import.meta.url), 'utf8'),
)

describe('sticky note colours', () => {
  it('draws the six presets with the hues this module names, and a sticky with none as yellow', () => {
    for (const preset of PRESETS) {
      expect(lightBlock.get(`--bc-color-${preset}`), preset).toBe(`var(--${PRESET_HUE[preset]})`)
    }
    expect(lightBlock.get('--bc-sticky-hue')).toBe(`var(--bc-color-${STICKY_DEFAULT})`)
    expect(mixOf('light')).toBeGreaterThan(0)
    expect(mixOf('dark')).toBeGreaterThan(0)
  })

  it('keep the text readable, show on the canvas and stay apart in every built-in theme', () => {
    expect(builtIn.size).toBeGreaterThan(10)
    const found: string[] = []
    for (const [id, tokens] of builtIn) {
      const scheme = tokens.get('color-scheme') === 'dark' ? 'dark' : 'light'
      found.push(...failures(id, (name) => tokens.get(`--${name}`), scheme))
    }
    expect(found).toEqual([])
  })

  it('keep the text readable and show on the canvas in custom themes (a sweep of 300)', () => {
    const next = random(20261218)
    const found: string[] = []
    for (let index = 0; index < 300; index++) {
      const input: PaletteInput = {
        scheme: next() < 0.5 ? 'light' : 'dark',
        paper: randomHex(next),
        accent: randomHex(next),
      }
      const theme = deriveTheme(input)
      found.push(...failures(JSON.stringify(input), (name) => theme.tokens[name], theme.scheme))
    }
    expect(found).toEqual([])
  }, 30_000)

  it('mixes as color-mix in srgb does', () => {
    expect(stickyPaper('#000000', '#ffffff', 0.25)).toBe('#bfbfbf')
    expect(stickyPaper('#ff0000', '#0000ff', 0.5)).toBe('#800080')
  })
})
