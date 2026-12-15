import type { InterviewDifficulty, InterviewSessionData } from '@/vault/contrib/interview-format'
import { INTERVIEW_LIMITS } from '@/vault/contrib/interview-format'
import type { TrainingChallenge, TrainingChoice, TrainingQuestion } from './types'

// A training under way, as plain data, and every change to it as a pure function of the moment it
// happens (`now`, in milliseconds): the clock counts only while it runs, each stage keeps the time
// spent on it, and the training ends when the person finishes it or when the time runs out, with
// what was done by then. Kept on the device as it is, so it survives leaving the screen.

/** The training's clock: its limit, the time spent while it ran, and since when it runs. */
export interface Clock {
  limitMs: number
  /** Time counted until the last pause. */
  spentMs: number
  /** When it started running again; null while paused (or once the training ended). */
  since: number | null
}

export interface QuestionStage {
  kind: 'question'
  question: TrainingQuestion
  /** The options chosen, ascending. */
  chosen: number[]
  /** Whether the answer was given (the cards then show right and wrong). */
  answered: boolean
  /** Time spent on it, once it was left; null before (or when it was never reached). */
  ms: number | null
}

/** The last run of the person's code against the challenge's cases. */
export interface ChallengeResult {
  passed: number
  total: number
}

export interface ChallengeStage {
  kind: 'challenge'
  challenge: TrainingChallenge
  /** The person's code, as typed. */
  code: string
  /** The last run's result; null before the first. */
  result: ChallengeResult | null
  runs: number
  ms: number | null
}

export type Stage = QuestionStage | ChallengeStage

export type RunMode = 'training' | 'review'
export type RunEnd = 'done' | 'time'

export interface Run {
  v: 1
  mode: RunMode
  choice: TrainingChoice
  /** ISO time the training began. */
  startedAt: string
  clock: Clock
  stages: Stage[]
  /** The stage shown; `stages.length` once the training ended. */
  at: number
  /** The clock's time when the stage shown began. */
  stageFrom: number
  /** How it ended; null while under way. */
  ended: RunEnd | null
}

/** Time per question by difficulty, and for the challenge (paused time is not counted). */
export const TIME_PER_QUESTION_MS: Record<InterviewDifficulty, number> = {
  easy: 90_000,
  medium: 120_000,
  hard: 150_000,
}
export const TIME_FOR_CHALLENGE_MS: Record<InterviewDifficulty, number> = {
  easy: 15 * 60_000,
  medium: 25 * 60_000,
  hard: 35 * 60_000,
}

/** The time a training gets: per question, plus the challenge's when it has one. */
export function timeLimit(difficulty: InterviewDifficulty, questions: number, challenge: boolean) {
  return Math.min(
    INTERVIEW_LIMITS.maxMs,
    questions * TIME_PER_QUESTION_MS[difficulty] +
      (challenge ? TIME_FOR_CHALLENGE_MS[difficulty] : 0),
  )
}

/** Time counted so far, never past the limit. */
export function elapsed(run: Pick<Run, 'clock'>, now: number): number {
  const { clock } = run
  const running = clock.since === null ? 0 : Math.max(0, now - clock.since)
  return Math.min(clock.limitMs, clock.spentMs + running)
}

export function remaining(run: Pick<Run, 'clock'>, now: number): number {
  return run.clock.limitMs - elapsed(run, now)
}

/** Whether the clock stands still while the training is under way. */
export function isPaused(run: Run): boolean {
  return run.ended === null && run.clock.since === null
}

/** The stage shown, or null once the training ended. */
export function currentStage(run: Run): Stage | null {
  return run.ended === null ? (run.stages[run.at] ?? null) : null
}

/** A new training, running from `now`: its questions, then its challenge when it has one. */
export function startRun(input: {
  mode: RunMode
  choice: TrainingChoice
  questions: readonly TrainingQuestion[]
  challenge: TrainingChallenge | null
  now: number
}): Run {
  const { mode, choice, questions, challenge, now } = input
  const stages: Stage[] = questions.map((question) => ({
    kind: 'question',
    question,
    chosen: [],
    answered: false,
    ms: null,
  }))
  if (challenge !== null) {
    stages.push({
      kind: 'challenge',
      challenge,
      code: challenge.starter,
      result: null,
      runs: 0,
      ms: null,
    })
  }
  return {
    v: 1,
    mode,
    choice,
    startedAt: new Date(now).toISOString(),
    clock: {
      limitMs: timeLimit(choice.difficulty, questions.length, challenge !== null),
      spentMs: 0,
      since: now,
    },
    stages,
    at: 0,
    stageFrom: 0,
    ended: null,
  }
}

function withStage(run: Run, change: (stage: Stage) => Stage): Run {
  const stage = currentStage(run)
  if (stage === null) return run
  const stages = [...run.stages]
  stages[run.at] = change(stage)
  return { ...run, stages }
}

/** Whether `chosen` is exactly the question's right options. */
export function isRight(question: TrainingQuestion, chosen: readonly number[]): boolean {
  const picked = [...new Set(chosen)].sort((a, b) => a - b)
  const right = [...question.answer].sort((a, b) => a - b)
  return picked.length === right.length && picked.every((value, at) => value === right[at])
}

/**
 * Chooses option `index` of the question shown: the only one when it has one right option, else
 * added or taken out. Nothing changes once it is answered, paused or ended.
 */
export function choose(run: Run, index: number): Run {
  if (isPaused(run)) return run
  return withStage(run, (stage) => {
    if (stage.kind !== 'question' || stage.answered) return stage
    if (index < 0 || index >= stage.question.options.length) return stage
    if (stage.question.answer.length <= 1) return { ...stage, chosen: [index] }
    const chosen = stage.chosen.includes(index)
      ? stage.chosen.filter((value) => value !== index)
      : [...stage.chosen, index].sort((a, b) => a - b)
    return { ...stage, chosen }
  })
}

/** Gives the answer chosen to the question shown (nothing chosen: nothing happens). */
export function answer(run: Run): Run {
  if (isPaused(run)) return run
  return withStage(run, (stage) =>
    stage.kind !== 'question' || stage.answered || stage.chosen.length === 0
      ? stage
      : { ...stage, answered: true },
  )
}

/** The person's code in the challenge, as typed. */
export function setCode(run: Run, code: string): Run {
  return withStage(run, (stage) => (stage.kind === 'challenge' ? { ...stage, code } : stage))
}

/** The result of a run of the code against the challenge's cases. */
export function recordResult(run: Run, result: ChallengeResult): Run {
  return withStage(run, (stage) =>
    stage.kind === 'challenge' ? { ...stage, result: { ...result }, runs: stage.runs + 1 } : stage,
  )
}

/** The stage shown, closed at `time` on the clock. */
function closeStage(run: Run, time: number): Stage[] {
  const stages = [...run.stages]
  const stage = stages[run.at]
  if (stage?.ms === null) {
    stages[run.at] = { ...stage, ms: Math.max(0, time - run.stageFrom) }
  }
  return stages
}

/** Ends the training at `now`: the stage shown keeps its time; the clock stops. */
export function finish(run: Run, now: number, ended: RunEnd = 'done'): Run {
  if (run.ended !== null) return run
  const time = elapsed(run, now)
  return {
    ...run,
    stages: closeStage(run, time),
    at: run.stages.length,
    clock: { ...run.clock, spentMs: time, since: null },
    ended,
  }
}

/** Goes on to the next stage at `now`; after the last one, the training is done. */
export function advance(run: Run, now: number): Run {
  if (run.ended !== null || isPaused(run)) return run
  if (run.at >= run.stages.length - 1) return finish(run, now, 'done')
  const time = elapsed(run, now)
  return { ...run, stages: closeStage(run, time), at: run.at + 1, stageFrom: time }
}

export function pause(run: Run, now: number): Run {
  if (run.ended !== null || run.clock.since === null) return run
  return { ...run, clock: { ...run.clock, spentMs: elapsed(run, now), since: null } }
}

export function resume(run: Run, now: number): Run {
  if (run.ended !== null || run.clock.since !== null) return run
  return { ...run, clock: { ...run.clock, since: now } }
}

/** The training as of `now`: ended by the time when it has run out, as it was otherwise. */
export function settle(run: Run, now: number): Run {
  return run.ended === null && remaining(run, now) <= 0 ? finish(run, now, 'time') : run
}

/** What a finished training says: hits, misses, the challenge's cases and the time. */
export interface RunSummary {
  questions: number
  right: number
  wrong: number
  /** Not answered (the time ran out, or it was left before answering). */
  open: number
  /** Null for a round without a challenge or one that never reached it. */
  challenge: ChallengeResult | null
  spentMs: number
}

export function summary(run: Run): RunSummary {
  let right = 0
  let wrong = 0
  let open = 0
  let challenge: ChallengeResult | null = null
  for (const stage of run.stages) {
    if (stage.kind === 'question') {
      if (!stage.answered) open++
      else if (isRight(stage.question, stage.chosen)) right++
      else wrong++
    } else if (stage.ms !== null) {
      challenge = stage.result ?? { passed: 0, total: stage.challenge.cases.length }
    }
  }
  return {
    questions: right + wrong + open,
    right,
    wrong,
    open,
    challenge,
    spentMs: run.clock.spentMs,
  }
}

/**
 * What the log keeps of a finished training (the data of its 'interview.session' event): each
 * question right, wrong or not answered, and the challenge's last run when it was reached.
 */
export function sessionData(run: Run): InterviewSessionData {
  if (run.ended === null) throw new Error('the training is still under way')
  let challenge: InterviewSessionData['challenge'] = null
  const questions: InterviewSessionData['questions'] = []
  for (const stage of run.stages) {
    if (stage.kind === 'question') {
      questions.push({
        id: stage.question.id,
        source: stage.question.source,
        right: stage.answered ? isRight(stage.question, stage.chosen) : null,
        ms: stage.ms ?? 0,
      })
    } else if (stage.ms !== null) {
      challenge = {
        id: stage.challenge.id,
        source: stage.challenge.source,
        passed: stage.result?.passed ?? 0,
        total: stage.result?.total ?? stage.challenge.cases.length,
        ms: stage.ms,
      }
    }
  }
  return {
    v: 1,
    mode: run.mode,
    difficulty: run.choice.difficulty,
    lang: run.choice.lang,
    startedAt: run.startedAt,
    limitMs: run.clock.limitMs,
    spentMs: run.clock.spentMs,
    ended: run.ended,
    questions,
    challenge,
  }
}
