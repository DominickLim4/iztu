import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { defineQuery } from '@/vault/contrib'
import type { ReadingFacts } from '@/vault/readings'

// The keys of Leituras' queries of the index, light enough for a screen to load: no YAML, no
// reduction (that is ./readings.ts, which the index loads). Not re-exported by '@/vault': who
// imports this file names the module, and the guard of the core counts it.

/**
 * A reading of the reading queue: a note whose frontmatter says `type: reading`, wherever it is.
 * `url` is only ever a safe http(s) link (see safeReadingUrl); a bad one is left out and reported
 * in `issues`.
 */
export interface IndexedReading extends Omit<ReadingFacts, 'title'> {
  path: VaultPath
  /** The frontmatter `title`, or the file name. */
  title: string
  size: number
  mtime: number
}

/** Every note with `type: reading`, by path. */
export const READINGS_LIST = defineQuery<[], IndexedReading[]>(
  'readings',
  'list',
  z.array(
    z.looseObject({
      path: z.string(),
      title: z.string(),
      status: z.enum(['quero', 'lendo', 'lido']),
      issues: z.array(z.looseObject({ field: z.string(), message: z.string() })),
    }),
  ),
)
