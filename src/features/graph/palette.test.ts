import { describe, expect, it } from 'vitest'
import {
  LINK_COLORS,
  TONE,
  TONE_COLORS,
  linkColor,
  linkLights,
  linkPhase,
  pathHash,
  toneOf,
} from './palette'

describe('the colours of the graph', () => {
  it('give each kind of note its colour, and the note of a local graph white', () => {
    const kinds = Uint8Array.from([0, 1, 2, 0])
    expect(toneOf(kinds, -1, 0)).toBe(TONE.note)
    expect(toneOf(kinds, -1, 1)).toBe(TONE.course)
    expect(toneOf(kinds, -1, 2)).toBe(TONE.roadmap)
    expect(toneOf(kinds, 3, 3)).toBe(TONE.center)
    expect(TONE_COLORS[TONE.note]).toBe('#3b8bff')
    expect(TONE_COLORS[TONE.roadmap]).toBe('#ff5fa8')
    expect(TONE_COLORS[TONE.course]).toBe('#ff5a3c')
  })

  it('give each link one colour of four, the same for the pair whichever way, spread over them', () => {
    expect(LINK_COLORS).toHaveLength(4)
    const seen = new Set<number>()
    for (let a = 0; a < 40; a++) {
      for (let b = a + 1; b < 40; b++) {
        const color = linkColor(a, b)
        expect(color).toBe(linkColor(b, a))
        expect(color).toBeGreaterThanOrEqual(0)
        expect(color).toBeLessThan(4)
        seen.add(color)
        const phase = linkPhase(a, b)
        expect(phase).toBe(linkPhase(b, a))
        expect(phase).toBeGreaterThanOrEqual(0)
        expect(phase).toBeLessThan(1)
        expect([1, 2]).toContain(linkLights(a, b))
      }
    }
    expect(seen.size).toBe(4)
  })

  it('key a link by its notes’ paths, so it keeps its colour whatever number its notes have', () => {
    const arvore = pathHash('notes/Arvore.md')
    const busca = pathHash('notes/Busca.md')
    expect(pathHash('notes/Arvore.md')).toBe(arvore)
    expect(arvore).not.toBe(busca)
    expect(Number.isInteger(arvore) && arvore >= 0 && arvore < 2 ** 32).toBe(true)
    // In one graph Árvore is note 0, in another note 7: the link is keyed the same in both.
    expect(linkColor(arvore, busca)).toBe(linkColor(busca, arvore))
    const colors = new Set<number>()
    for (let i = 0; i < 64; i++) colors.add(linkColor(arvore, pathHash(`notes/n${String(i)}.md`)))
    expect(colors.size).toBe(4)
  })
})
