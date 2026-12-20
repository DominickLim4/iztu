import { GRAPH_KIND } from '@/vault/contrib/graph-queries'

// The colours of the graph, the same in every theme: the drawing has its own near-black ground and
// glowing points, as the memory map it was asked to look like. Points by kind of note; links, only
// lit, each in one of four colours fixed for its pair of notes (by their paths).

/** The drawing's ground: near black, a little cold. */
export const GRAPH_GROUND = '#05070c'

/** The tones of a point: a note, a course or lesson, a roadmap, the note of a local graph. */
export const TONE = { note: 0, course: 1, roadmap: 2, center: 3 } as const
export type Tone = (typeof TONE)[keyof typeof TONE]

/** Electric blue, red-orange, pink, and a bluish white, in TONE's order. */
export const TONE_COLORS: readonly string[] = ['#3b8bff', '#ff5a3c', '#ff5fa8', '#e6eeff']

/** The lit links: blue, orange, yellow, sea green. */
export const LINK_COLORS: readonly string[] = ['#3b8bff', '#ff9a3c', '#ffc53d', '#2ee6c5']

/** The tone of node i: the local graph's note, else by its kind. */
export function toneOf(kinds: Uint8Array, center: number, i: number): Tone {
  if (i === center) return TONE.center
  const kind = kinds[i]
  if (kind === GRAPH_KIND.course) return TONE.course
  if (kind === GRAPH_KIND.roadmap) return TONE.roadmap
  return TONE.note
}

/**
 * A note's key for the colours of its links: its path hashed (FNV-1a), so a link keeps its colour
 * whichever filter or graph shows it, whatever number its notes have there.
 */
export function pathHash(path: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < path.length; i++) {
    h ^= path.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** A stable hash of the pair (a, b), whichever comes first. */
function pairHash(a: number, b: number, salt: number): number {
  const low = Math.min(a, b)
  const high = Math.max(a, b)
  let h = Math.imul(low ^ salt, 0x9e3779b1) ^ Math.imul(high + 0x7f4a7c15, 0x85ebca77)
  h ^= h >>> 15
  h = Math.imul(h, 0xc2b2ae3d)
  h ^= h >>> 13
  h = Math.imul(h, 0x27d4eb2f)
  h ^= h >>> 16
  return h >>> 0
}

/** The colour of the link between the notes keyed a and b (pathHash): an index into LINK_COLORS. */
export function linkColor(a: number, b: number): number {
  return pairHash(a, b, 0x51) % LINK_COLORS.length
}

/** Where along its loop the first light of the link between keys a and b starts (0..1). */
export function linkPhase(a: number, b: number): number {
  return pairHash(a, b, 0xa7) / 2 ** 32
}

/** How many lights run along the link between keys a and b: one, or two half a loop apart. */
export function linkLights(a: number, b: number): 1 | 2 {
  return pairHash(a, b, 0x3c) % 3 === 0 ? 2 : 1
}
