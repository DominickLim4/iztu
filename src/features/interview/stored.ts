import {
  INTERVIEW_DIFFICULTIES,
  INTERVIEW_LANGS,
  type InterviewDifficulty,
  type InterviewLang,
} from '@/vault/contrib/interview-format'
import { trainingSize } from './engine/draw'
import { pause, settle, type Run } from './engine/run'
import type { TrainingChoice } from './engine/types'

// What the training keeps on the device: the training under way (per vault) with the last moment
// it was seen running, and the last choices of the first screen. Written by this module only, but
// read back with care: anything that does not look right is dropped, never shown half-read.

export interface StoredRun {
  v: 1
  run: Run
  /** The last moment the screen saw the training running: a training left running is paused there. */
  beat: number
  /** Whether the finished training is already in the event log (so it is written once). */
  recorded: boolean
}

export const DEFAULT_CHOICE: TrainingChoice = {
  difficulty: 'medium',
  lang: 'js',
  size: 5,
  vaultQuestions: false,
  vaultProblems: false,
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/** The last choices, each kept when valid and the default otherwise. */
export function readChoice(value: unknown): TrainingChoice {
  if (!isObject(value)) return DEFAULT_CHOICE
  const difficulty = INTERVIEW_DIFFICULTIES.includes(value['difficulty'] as InterviewDifficulty)
    ? (value['difficulty'] as InterviewDifficulty)
    : DEFAULT_CHOICE.difficulty
  const lang = INTERVIEW_LANGS.includes(value['lang'] as InterviewLang)
    ? (value['lang'] as InterviewLang)
    : DEFAULT_CHOICE.lang
  return {
    difficulty,
    lang,
    size: typeof value['size'] === 'number' ? trainingSize(value['size']) : DEFAULT_CHOICE.size,
    vaultQuestions: value['vaultQuestions'] === true,
    vaultProblems: value['vaultProblems'] === true,
  }
}

function looksLikeRun(value: unknown): value is Run {
  if (!isObject(value) || value['v'] !== 1) return false
  const clock = value['clock']
  const stages = value['stages']
  return (
    isObject(clock) &&
    isTime(clock['limitMs']) &&
    isTime(clock['spentMs']) &&
    (clock['since'] === null || isTime(clock['since'])) &&
    Array.isArray(stages) &&
    stages.length > 0 &&
    stages.every(
      (stage) =>
        isObject(stage) &&
        (stage['kind'] === 'question' || stage['kind'] === 'challenge') &&
        isObject(stage['kind'] === 'question' ? stage['question'] : stage['challenge']),
    ) &&
    typeof value['at'] === 'number' &&
    typeof value['startedAt'] === 'string' &&
    isObject(value['choice']) &&
    (value['ended'] === null || value['ended'] === 'done' || value['ended'] === 'time')
  )
}

/**
 * The training kept on the device as of `now`, or null: one left running is paused at the last
 * moment it was seen (time with the app closed does not count), then ended if its time is over.
 */
export function readStoredRun(value: unknown, now: number): StoredRun | null {
  if (!isObject(value) || value['v'] !== 1 || !looksLikeRun(value['run'])) return null
  const beat = isTime(value['beat']) ? Math.min(value['beat'], now) : now
  const kept = value['run']
  const run = kept.ended === null && kept.clock.since !== null ? pause(kept, beat) : kept
  return { v: 1, run: settle(run, now), beat, recorded: value['recorded'] === true }
}
