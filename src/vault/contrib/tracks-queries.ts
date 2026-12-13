import { z } from 'zod'
import { defineQuery } from '@/vault/contrib'
import type { IndexedTrack } from '@/vault/indexer/types'

// The keys of Roadmaps' queries of the index, light enough for a screen to load: no reduction
// (that is ./tracks.ts, which the index loads). Not re-exported by '@/vault': who imports this
// file names the module, and the guard of the core counts it. IndexedTrack stays a type of the
// vault: Estudar agora, Saúde dos dados and the MCP server name it too.

const issues = z.array(z.looseObject({ field: z.string(), message: z.string() }))

/**
 * Every Markdown file under tracks/, by path: its items (what each points to and its state from
 * the log), its blocks and the progress of the roadmap.
 */
export const TRACKS_LIST = defineQuery<[], IndexedTrack[]>(
  'tracks',
  'list',
  z.array(
    z.looseObject({
      path: z.string(),
      title: z.string(),
      items: z.array(
        z.looseObject({
          target: z.string(),
          kind: z.string(),
          path: z.string().nullable(),
          title: z.string(),
          status: z.enum(['done', 'open', 'none']),
        }),
      ),
      repeated: z.array(z.looseObject({ target: z.string(), line: z.number() })),
      done: z.number(),
      total: z.number(),
      next: z.looseObject({ target: z.string(), path: z.string().nullable() }).nullable(),
      issues,
    }),
  ),
)
