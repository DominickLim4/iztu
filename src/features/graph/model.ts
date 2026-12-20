import type { VaultPath } from '@/platform/types'
import { foldText } from '@/vault'
import type { GraphPicture } from '@/vault/contrib/graph-queries'

// The graph as the page walks it: the picture the index sent, with each node's neighbours (CSR
// arrays), its size and how the keyboard moves among them. Plain arrays, nothing of the DOM.

export interface GraphModel {
  n: number
  paths: readonly VaultPath[]
  labels: readonly string[]
  kinds: Uint8Array
  edges: Uint32Array
  center: number
  /** The links of node i. */
  degree: Uint32Array
  /** The neighbours of node i are adj[offsets[i]] … adj[offsets[i + 1] - 1]. */
  offsets: Uint32Array
  adj: Uint32Array
  /** The radius of node i's bright core, in CSS px at the sphere's middle: more links, larger. */
  radius: Float32Array
}

/** A node's core radius (CSS px) by its links: small points, 2 to about 5 px across. */
export function nodeRadius(links: number): number {
  return Math.min(1.4 + 0.25 * Math.sqrt(links), 3)
}

export function buildModel(picture: GraphPicture): GraphModel {
  const n = picture.paths.length
  const degree = new Uint32Array(n)
  const { edges } = picture
  for (let k = 0; k + 1 < edges.length; k += 2) {
    degree[edges[k] ?? 0] = (degree[edges[k] ?? 0] ?? 0) + 1
    degree[edges[k + 1] ?? 0] = (degree[edges[k + 1] ?? 0] ?? 0) + 1
  }
  const offsets = new Uint32Array(n + 1)
  for (let i = 0; i < n; i++) offsets[i + 1] = (offsets[i] ?? 0) + (degree[i] ?? 0)
  const adj = new Uint32Array(offsets[n] ?? 0)
  const fill = offsets.slice(0, n)
  for (let k = 0; k + 1 < edges.length; k += 2) {
    const a = edges[k] ?? 0
    const b = edges[k + 1] ?? 0
    const at = fill[a] ?? 0
    const bt = fill[b] ?? 0
    adj[at] = b
    adj[bt] = a
    fill[a] = at + 1
    fill[b] = bt + 1
  }
  const radius = new Float32Array(n)
  for (let i = 0; i < n; i++) radius[i] = nodeRadius(degree[i] ?? 0)
  return {
    n,
    paths: picture.paths,
    labels: picture.labels,
    kinds: picture.kinds,
    edges,
    center: picture.center,
    degree,
    offsets,
    adj,
    radius,
  }
}

export function neighbours(model: GraphModel, node: number): Uint32Array {
  return model.adj.subarray(model.offsets[node] ?? 0, model.offsets[node + 1] ?? 0)
}

/** The nodes whose name has every word of `query` (accents and case ignored); null for no query. */
export function searchMatches(model: GraphModel, query: string): Uint8Array | null {
  const words = foldText(query).split(/\s+/u).filter(Boolean)
  if (words.length === 0) return null
  const matches = new Uint8Array(model.n)
  for (let i = 0; i < model.n; i++) {
    const name = foldText(model.labels[i] ?? '')
    if (words.every((word) => name.includes(word))) matches[i] = 1
  }
  return matches
}

/** Where the keyboard starts: the note of a local graph, else the note with the most links. */
export function firstNode(model: GraphModel): number {
  if (model.n === 0) return -1
  if (model.center !== -1) return model.center
  let best = 0
  for (let i = 1; i < model.n; i++) if ((model.degree[i] ?? 0) > (model.degree[best] ?? 0)) best = i
  return best
}

/**
 * The neighbour of `from` an arrow leads to: of those within 70° of the arrow's direction (dx, dy;
 * y grows downwards), the nearest, a wider angle costing more; -1 when none lies that way.
 */
export function towards(
  model: GraphModel,
  xy: Float32Array,
  from: number,
  dx: number,
  dy: number,
): number {
  const fx = xy[2 * from] ?? 0
  const fy = xy[2 * from + 1] ?? 0
  const limit = Math.cos((70 * Math.PI) / 180)
  let best = -1
  let bestCost = Infinity
  for (const other of neighbours(model, from)) {
    const ox = (xy[2 * other] ?? 0) - fx
    const oy = (xy[2 * other + 1] ?? 0) - fy
    const length = Math.hypot(ox, oy)
    if (length === 0) continue
    const cos = (ox * dx + oy * dy) / length
    if (cos < limit) continue
    const cost = length * (2 - cos)
    if (cost < bestCost) {
      bestCost = cost
      best = other
    }
  }
  return best
}

/** The number of notes with no link shown. */
export function loose(model: GraphModel): number {
  let count = 0
  for (let i = 0; i < model.n; i++) if (model.degree[i] === 0) count++
  return count
}
