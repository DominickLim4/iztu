import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { defineQuery } from '@/vault/contrib'

// The keys of Grafo's queries of the index, light enough for a screen to load: the reduction is
// ./graph.ts, which only the index loads. Not re-exported by '@/vault'.

/** What a node is, by the area its note belongs to: a plain note, a course's or a roadmap's. */
export const GRAPH_KIND = { note: 0, course: 1, roadmap: 2 } as const

/** What the global graph shows. */
export interface GraphFilters {
  /** Only the notes of this folder and of the folders inside it; null for every note. */
  folder: string | null
  /** Only the notes with this tag (case ignored); null for every note. */
  tag: string | null
  /**
   * With a folder or a tag: also the notes up to this many links away from those (0 to 3). Without
   * either, every note is shown and the depth does nothing.
   */
  depth: number
  /** Whether notes linked to no other note shown are shown. */
  orphans: boolean
  /** Whether the notes of courses (lessons, course.md) and of roadmaps are shown. */
  areas: boolean
}

export const DEFAULT_GRAPH_FILTERS: GraphFilters = {
  folder: null,
  tag: null,
  depth: 1,
  orphans: true,
  areas: true,
}

/**
 * A graph of notes, as compact arrays: node `i` is the note at `paths[i]`, named `labels[i]`, of
 * kind `kinds[i]` (GRAPH_KIND); the links are `edges` as pairs of node numbers (`edges[2k]`,
 * `edges[2k + 1]`), each pair of notes once whichever note wrote the link, the lower number first.
 * Nodes are in the order of their paths. Never one object per node.
 */
export interface GraphPicture {
  paths: VaultPath[]
  labels: string[]
  kinds: Uint8Array
  edges: Uint32Array
  /** The node a local graph is about; -1 in the global graph or when its note is not known. */
  center: number
  /** Every note of the vault, before any filter. */
  total: number
  /** The folders that hold notes and the tags in use, for the filters (empty in a local graph). */
  folders: string[]
  tags: string[]
}

const picture = z.looseObject({
  paths: z.array(z.string()),
  labels: z.array(z.string()),
  kinds: z.instanceof(Uint8Array),
  edges: z.instanceof(Uint32Array),
  center: z.number().int(),
  total: z.number().int(),
  folders: z.array(z.string()),
  tags: z.array(z.string()),
})

/** Every note of the vault with the links between them, as `filters` say. */
export const GRAPH_GLOBAL = defineQuery<[GraphFilters], GraphPicture>('graph', 'global', picture)

/**
 * The note at `path`, the notes it links to or that link to it, and so on up to `depth` links away
 * (1 to 3); without the courses' and roadmaps' notes unless `areas` (the note itself is always in).
 */
export const GRAPH_LOCAL = defineQuery<
  [path: VaultPath, depth: number, areas: boolean],
  GraphPicture
>('graph', 'local', picture)
