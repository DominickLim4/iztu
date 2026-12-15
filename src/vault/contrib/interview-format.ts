import { z } from 'zod'

// What the training for technical interviews (the module `interview`) writes in the event log: one
// `ext` event of kind 'interview.session' per training finished, nothing in any file of the vault.
// The page builds it (and checks it here before it is written); the index reads it back with the
// same schema (./interview.ts). Light: no reduction, so the page may load it with its screen.

/** The module's id, and the first part of the kind of its `ext` events. */
export const INTERVIEW_ID = 'interview'
/** The name of its one kind of `ext` event: 'interview.session'. */
export const INTERVIEW_SESSION = 'session'
export const INTERVIEW_SESSION_KIND = `${INTERVIEW_ID}.${INTERVIEW_SESSION}`

export const INTERVIEW_DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export const INTERVIEW_LANGS = ['js', 'ts', 'py'] as const
/** Where an item came from: the app's own bank, or the person's vault (Questões, Problemas). */
export const INTERVIEW_SOURCES = ['iztu', 'vault'] as const

export const INTERVIEW_LIMITS = {
  /** Questions of a training, at least and at most (a review of mistakes may have fewer). */
  minQuestions: 3,
  maxQuestions: 10,
  /** An item's id: the bank's, or the `id` written in the vault (a quiz's, a problem's folder). */
  maxIdLength: 128,
  /** A training never lasts longer than this, paused time left out. */
  maxMs: 4 * 60 * 60_000,
} as const

export type InterviewDifficulty = (typeof INTERVIEW_DIFFICULTIES)[number]
export type InterviewLang = (typeof INTERVIEW_LANGS)[number]
export type InterviewSource = (typeof INTERVIEW_SOURCES)[number]

const id = z.string().min(1).max(INTERVIEW_LIMITS.maxIdLength)
const ms = z.number().int().min(0).max(INTERVIEW_LIMITS.maxMs)
const count = z.number().int().min(0).max(10_000)
const isoTime = z.iso.datetime()

/** One question of a training: right, wrong, or not answered (null: the time ran out first). */
export const interviewQuestionSchema = z.looseObject({
  id,
  source: z.enum(INTERVIEW_SOURCES),
  right: z.boolean().nullable(),
  /** Time on it, pauses left out. */
  ms,
})

/** The coding challenge at the end: its cases passed in the last run, out of all of them. */
export const interviewChallengeSchema = z
  .looseObject({
    id,
    source: z.enum(INTERVIEW_SOURCES),
    passed: count,
    total: count,
    ms,
  })
  .refine((challenge) => challenge.passed <= challenge.total, {
    error: 'more cases passed than exist',
  })

/**
 * The data of an 'interview.session' event: a training ('training', always with a challenge, or
 * without one when the time ran out before it), or a round of the questions got wrong before
 * ('review', no challenge). Loose: fields a newer version adds are kept when it is read here.
 */
export const interviewSessionSchema = z
  .looseObject({
    v: z.literal(1),
    mode: z.enum(['training', 'review']),
    difficulty: z.enum(INTERVIEW_DIFFICULTIES),
    lang: z.enum(INTERVIEW_LANGS),
    startedAt: isoTime,
    /** The time the training had, and the time it took: both without the pauses. */
    limitMs: ms,
    spentMs: ms,
    /** 'done': finished by the person; 'time': the time ran out. */
    ended: z.enum(['done', 'time']),
    questions: z.array(interviewQuestionSchema).max(INTERVIEW_LIMITS.maxQuestions),
    challenge: interviewChallengeSchema.nullable(),
  })
  .refine((session) => session.mode === 'training' || session.challenge === null, {
    error: 'a review round has no challenge',
  })

export type InterviewQuestionResult = z.infer<typeof interviewQuestionSchema>
export type InterviewChallengeResult = z.infer<typeof interviewChallengeSchema>
export type InterviewSessionData = z.infer<typeof interviewSessionSchema>

/** A finished training as the history lists it: its event's id and time, and its data. */
export interface InterviewSession extends InterviewSessionData {
  /** The `id` of its event in the log. */
  event: string
  /** When it was recorded (its event's `at`). */
  at: string
}

/** A question whose last answer, over every training, was wrong: to see again in Revisão. */
export interface InterviewMiss {
  id: string
  source: InterviewSource
  /** When it was last answered (wrong). */
  at: string
}
