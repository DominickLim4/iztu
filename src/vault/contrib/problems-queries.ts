import { z } from 'zod'
import { defineQuery } from '@/vault/contrib'
import type { IndexedProblem } from '@/vault/indexer/types'
import type { PatternReport } from '@/vault/patterns'

// The keys of Problemas' queries of the index, light enough for a screen to load: no reduction
// (that is ./problems.ts, which the index loads). Not re-exported by '@/vault': who imports this
// file names the module, and the guard of the core counts it.

/**
 * Every 'problems/<slug>/problem.md', by path, with its status from the event log of every device.
 * Problems that share an id (a copied folder) share their progress.
 */
export const PROBLEMS_LIST = defineQuery<[], IndexedProblem[]>(
  'problems',
  'list',
  z.array(
    z.looseObject({
      path: z.string(),
      title: z.string(),
      status: z.enum(['untried', 'attempted', 'solved']),
      attempts: z.number(),
      solutions: z.array(z.looseObject({ path: z.string(), lang: z.string() })),
      issues: z.array(z.looseObject({ field: z.string(), message: z.string() })),
    }),
  ),
)

/**
 * Weak points by pattern (see patternReport): the problems' `patterns` against the merged log,
 * weakest first, each with the problem to practice. Days are calendar days at `now` (ISO) in
 * `timeZone` (IANA), or in the local zone.
 */
export const PROBLEMS_PATTERNS = defineQuery<
  [now: string, timeZone?: string | undefined],
  PatternReport
>(
  'problems',
  'patterns',
  z.looseObject({
    patterns: z.array(
      z.looseObject({
        label: z.string(),
        problems: z.number(),
        tried: z.number(),
        solved: z.number(),
        practice: z.looseObject({ dir: z.string(), title: z.string() }).nullable(),
      }),
    ),
    tried: z.number(),
    ready: z.boolean(),
  }),
)
