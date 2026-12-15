import { z } from 'zod'
import { defineQuery } from '@/vault/contrib'
import type { InterviewMiss, InterviewSession } from './interview-format'

// The keys of the interview training's queries of the index, light enough for a screen to load: no
// reduction (that is ./interview.ts, which the index loads). Not re-exported by '@/vault': who
// imports this file names the module, and the guard of the core counts it.

/** Every training finished on any device, newest first (its `ext` events of kind session). */
export const INTERVIEW_HISTORY = defineQuery<[], InterviewSession[]>(
  'interview',
  'history',
  z.array(
    z.looseObject({
      event: z.string(),
      at: z.string(),
      mode: z.string(),
      spentMs: z.number(),
      questions: z.array(z.looseObject({ id: z.string(), right: z.boolean().nullable() })),
    }),
  ),
)

/**
 * The questions whose last answer, over every training, was wrong, most recent first: what Revisão
 * offers to see again. A question answered right later is no longer one.
 */
export const INTERVIEW_MISSED = defineQuery<[], InterviewMiss[]>(
  'interview',
  'missed',
  z.array(z.looseObject({ id: z.string(), source: z.string(), at: z.string() })),
)
