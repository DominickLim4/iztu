import { z } from 'zod'
import { defineQuery } from '@/vault/contrib'
import type { QuestionBank } from '@/vault/indexer/types'

// The keys of Questões' queries of the index, light enough for a screen to load: no reduction
// (that is ./questions.ts, which the index loads). Not re-exported by '@/vault': who imports this
// file names the module, and the guard of the core counts it.

/**
 * Every topic of the bank (a file under questions/) and every lesson of a course with at least one
 * valid quiz, with each question's state from the log: the own topics by path, then each course's
 * lessons in its outline's order.
 */
export const QUESTIONS_BANK = defineQuery<[], QuestionBank>(
  'questions',
  'bank',
  z.looseObject({
    topics: z.array(
      z.looseObject({
        path: z.string(),
        source: z.enum(['own', 'course']),
        title: z.string(),
        groups: z.array(z.string()),
        questions: z.array(
          z.looseObject({ id: z.string(), state: z.enum(['new', 'right', 'wrong']) }),
        ),
        broken: z.array(z.looseObject({ line: z.number(), message: z.string() })),
        total: z.number(),
        answered: z.number(),
        right: z.number(),
        wrong: z.number(),
      }),
    ),
  }),
)
