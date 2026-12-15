import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { answer, type DomainContribution, type IndexView } from '@/vault/contrib'
import { byPath, noteTitleOf } from '@/vault/indexer/picture'
import { pathKey } from '@/vault/paths'
import { GRAPH_GLOBAL, GRAPH_KIND, GRAPH_LOCAL, type GraphPicture } from './graph-queries'

// Grafo's part of the index: the notes and the links between them, from what the index already
// keeps of each note (its links, resolved as the notes resolve them). Worked out once per picture
// of the index (`memo`) as adjacency arrays; each query then walks those arrays and answers with
// compact arrays (see GraphPicture). Nothing of the log, nothing written.

/** Every note and its links, as the queries walk them. */
interface Whole {
  paths: VaultPath[]
  labels: string[]
  kinds: Uint8Array
  /** The neighbours of node i are adj[offsets[i]] … adj[offsets[i + 1] - 1], each once. */
  offsets: Int32Array
  adj: Int32Array
  /** The tags of node i, folded to lower case. */
  tags: (readonly string[])[]
  byKey: Map<string, number>
  folders: string[]
  tagNames: string[]
}

function kindOf(path: VaultPath, lesson: boolean, track: boolean): number {
  if (path.startsWith('courses/') || lesson) return GRAPH_KIND.course
  if (path.startsWith('tracks/') || track) return GRAPH_KIND.roadmap
  return GRAPH_KIND.note
}

function wholeGraph(view: IndexView): Whole {
  const notes = view.notes()
  const paths = [...notes.keys()].filter((path) => path.toLowerCase().endsWith('.md')).sort(byPath)
  const n = paths.length
  const index = new Map<VaultPath, number>()
  const byKey = new Map<string, number>()
  paths.forEach((path, i) => {
    index.set(path, i)
    byKey.set(pathKey(path), i)
  })
  const labels: string[] = []
  const kinds = new Uint8Array(n)
  const tags: (readonly string[])[] = []
  const folders = new Set<string>()
  const tagNames = new Set<string>()
  // Each pair once, whichever note wrote the link: a * n + b with a < b.
  const pairs = new Set<number>()
  for (const [i, path] of paths.entries()) {
    const record = notes.get(path)?.record
    labels.push(
      record?.lesson?.title ??
        record?.course?.title ??
        record?.track?.title ??
        noteTitleOf(path, record),
    )
    kinds[i] = kindOf(path, record?.lesson !== undefined, record?.track !== undefined)
    for (let at = path.indexOf('/'); at !== -1; at = path.indexOf('/', at + 1)) {
      folders.add(path.slice(0, at))
    }
    const own = (record?.tags ?? []).map((tag) => {
      const key = tag.toLowerCase()
      tagNames.add(key)
      return key
    })
    tags.push(own)
    for (const link of record?.links ?? []) {
      const target = view.resolve(link.target, path)
      const j = target === null ? undefined : index.get(target)
      if (j === undefined || j === i) continue
      pairs.add(i < j ? i * n + j : j * n + i)
    }
  }
  const degree = new Int32Array(n)
  for (const pair of pairs) {
    const a = Math.floor(pair / n)
    const b = pair % n
    degree[a] = (degree[a] ?? 0) + 1
    degree[b] = (degree[b] ?? 0) + 1
  }
  const offsets = new Int32Array(n + 1)
  for (let i = 0; i < n; i++) offsets[i + 1] = (offsets[i] ?? 0) + (degree[i] ?? 0)
  const adj = new Int32Array(offsets[n] ?? 0)
  const fill = offsets.slice(0, n)
  for (const pair of pairs) {
    const a = Math.floor(pair / n)
    const b = pair % n
    const at = fill[a] ?? 0
    const bt = fill[b] ?? 0
    adj[at] = b
    adj[bt] = a
    fill[a] = at + 1
    fill[b] = bt + 1
  }
  return {
    paths,
    labels,
    kinds,
    offsets,
    adj,
    tags,
    byKey,
    folders: [...folders].sort(byPath),
    tagNames: [...tagNames].sort(),
  }
}

/** The nodes of `seeds` and those up to `depth` links away, walking only `allowed` nodes. */
function around(whole: Whole, seeds: readonly number[], depth: number, allowed: Uint8Array) {
  const kept = new Uint8Array(whole.paths.length)
  let frontier: number[] = []
  for (const seed of seeds) {
    if (kept[seed] === 1) continue
    kept[seed] = 1
    frontier.push(seed)
  }
  for (let step = 0; step < depth && frontier.length > 0; step++) {
    const next: number[] = []
    for (const node of frontier) {
      for (let at = whole.offsets[node] ?? 0; at < (whole.offsets[node + 1] ?? 0); at++) {
        const other = whole.adj[at] ?? 0
        if (kept[other] === 1 || allowed[other] !== 1) continue
        kept[other] = 1
        next.push(other)
      }
    }
    frontier = next
  }
  return kept
}

/** The picture of the nodes `kept` (in path order) and the links between them. */
function picture(
  whole: Whole,
  kept: Uint8Array,
  center: number,
  orphans: boolean,
  facets: boolean,
): GraphPicture {
  const n = whole.paths.length
  if (!orphans) {
    // A note is an orphan when no other note shown links with it.
    const linked = new Uint8Array(n)
    for (let i = 0; i < n; i++) {
      if (kept[i] !== 1) continue
      for (let at = whole.offsets[i] ?? 0; at < (whole.offsets[i + 1] ?? 0); at++) {
        if (kept[whole.adj[at] ?? 0] === 1) {
          linked[i] = 1
          break
        }
      }
    }
    for (let i = 0; i < n; i++) if (linked[i] !== 1 && i !== center) kept[i] = 0
  }
  const renumber = new Int32Array(n).fill(-1)
  const paths: VaultPath[] = []
  const labels: string[] = []
  for (let i = 0; i < n; i++) {
    const path = whole.paths[i]
    if (kept[i] !== 1 || path === undefined) continue
    renumber[i] = paths.length
    paths.push(path)
    labels.push(whole.labels[i] ?? path)
  }
  const kinds = new Uint8Array(paths.length)
  const edges: number[] = []
  for (let i = 0; i < n; i++) {
    const a = renumber[i] ?? -1
    if (a === -1) continue
    kinds[a] = whole.kinds[i] ?? 0
    for (let at = whole.offsets[i] ?? 0; at < (whole.offsets[i + 1] ?? 0); at++) {
      const other = whole.adj[at] ?? 0
      const b = renumber[other] ?? -1
      if (b > a) edges.push(a, b)
    }
  }
  return {
    paths,
    labels,
    kinds,
    edges: Uint32Array.from(edges),
    center: center === -1 ? -1 : (renumber[center] ?? -1),
    total: n,
    folders: facets ? whole.folders : [],
    tags: facets ? whole.tagNames : [],
  }
}

/** The nodes a filter may show: every one, or the plain notes only. */
function allowedNodes(whole: Whole, areas: boolean): Uint8Array {
  const allowed = new Uint8Array(whole.paths.length)
  for (let i = 0; i < allowed.length; i++) {
    allowed[i] = areas || whole.kinds[i] === GRAPH_KIND.note ? 1 : 0
  }
  return allowed
}

const whole = (view: IndexView) => view.memo('whole', () => wholeGraph(view))

const filtersSchema = z.object({
  folder: z.string().max(4096).nullable(),
  tag: z.string().max(200).nullable(),
  depth: z.number().int().min(0).max(3),
  orphans: z.boolean(),
  areas: z.boolean(),
})

export const graphContribution: DomainContribution = {
  id: 'graph',
  queries: [
    answer(GRAPH_GLOBAL, z.tuple([filtersSchema]), (view, filters) => {
      const all = whole(view)
      const allowed = allowedNodes(all, filters.areas)
      const prefix = filters.folder === null ? null : `${filters.folder.replace(/\/+$/u, '')}/`
      const tag = filters.tag?.toLowerCase() ?? null
      if (prefix === null && tag === null) return picture(all, allowed, -1, filters.orphans, true)
      const seeds: number[] = []
      for (const [i, path] of all.paths.entries()) {
        if (allowed[i] !== 1) continue
        if (prefix !== null && !path.startsWith(prefix)) continue
        if (tag !== null && !(all.tags[i] ?? []).includes(tag)) continue
        seeds.push(i)
      }
      return picture(all, around(all, seeds, filters.depth, allowed), -1, filters.orphans, true)
    }),
    answer(
      GRAPH_LOCAL,
      z.tuple([z.string().max(4096), z.number().int().min(1).max(3), z.boolean()]),
      (view, path, depth, areas) => {
        const all = whole(view)
        const center = all.byKey.get(pathKey(path))
        if (center === undefined)
          return picture(all, new Uint8Array(all.paths.length), -1, true, false)
        const kept = around(all, [center], depth, allowedNodes(all, areas))
        return picture(all, kept, center, true, false)
      },
    ),
  ],
}
