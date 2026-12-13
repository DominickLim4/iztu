import { z } from 'zod'
import { defineQuery } from '@/vault/contrib'
import type { IndexedCourse } from '@/vault/indexer/types'
import type { MarkChangeEvent, MarkEvent } from '@/vault/log/events'

// The keys of Cursos' queries of the index, light enough for a screen to load: no reduction (that
// is ./courses.ts, which the index loads). Not re-exported by '@/vault': who imports this file
// names the module, and the guard of the core counts it. IndexedCourse stays a type of the vault:
// Estudar agora, the profile and the MCP server name it too.

const issues = z.array(z.looseObject({ field: z.string(), message: z.string() }))

/** Every 'courses/<folder>/course.md', by path, with its lessons and progress from the log. */
export const COURSES_LIST = defineQuery<[], IndexedCourse[]>(
  'courses',
  'list',
  z.array(
    z.looseObject({
      path: z.string(),
      dir: z.string(),
      title: z.string(),
      modules: z.array(z.string()),
      lessons: z.array(
        z.looseObject({
          target: z.string(),
          path: z.string().nullable(),
          title: z.string(),
          module: z.number(),
          done: z.boolean(),
          activities: z.array(
            z.looseObject({ id: z.string(), kind: z.string(), attempts: z.number() }),
          ),
          issues,
        }),
      ),
      done: z.number(),
      total: z.number(),
      next: z.looseObject({ target: z.string(), path: z.string().nullable() }).nullable(),
      issues,
    }),
  ),
)

/**
 * The highlighter marks of the lesson whose id is `lesson` (see marks.ts): its `mark` and
 * `mark-change` events, in log order. They live in the log, never in a lesson.
 */
export const COURSES_MARKS = defineQuery<[lesson: string], (MarkEvent | MarkChangeEvent)[]>(
  'courses',
  'marks',
  z.array(
    z.looseObject({
      type: z.enum(['mark', 'mark-change']),
      id: z.string(),
      at: z.string(),
      lesson: z.string(),
    }),
  ),
)
