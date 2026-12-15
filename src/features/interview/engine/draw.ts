import type { VaultPath } from '@/platform/types'
import {
  INTERVIEW_LIMITS,
  type InterviewDifficulty,
  type InterviewLang,
  type InterviewMiss,
} from '@/vault/contrib/interview-format'
import type { Bank, BankChallenge, BankQuestion } from '@/features/interview/bank/format'
import type { TrainingChallenge, TrainingChoice, TrainingQuestion } from './types'

// How a training is drawn: which questions and which challenge, from the app's bank and, when the
// person asks, from the vault's Questões and Problemas. Pure: the randomness comes in as a
// function, so a seed gives the same training every time (tests).

/** A number in [0, 1), as Math.random gives. */
export type Random = () => number

/** A small seeded generator (mulberry32): the same seed, the same numbers. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

/** `list` in a random order (Fisher–Yates), as a new array. */
export function shuffle<T>(list: readonly T[], random: Random): T[] {
  const out = [...list]
  for (let at = out.length - 1; at > 0; at--) {
    const other = Math.floor(random() * (at + 1))
    const swap = out[at] as T
    out[at] = out[other] as T
    out[other] = swap
  }
  return out
}

/** `list` shuffled, with what was not seen lately first. */
function fresh<T>(
  list: readonly T[],
  key: (item: T) => string,
  seen: ReadonlySet<string>,
  random: Random,
): T[] {
  const mixed = shuffle(list, random)
  return [
    ...mixed.filter((item) => !seen.has(key(item))),
    ...mixed.filter((item) => seen.has(key(item))),
  ]
}

/** A question of the vault (Questões), by where it is written. */
export interface VaultQuestionRef {
  id: string
  path: VaultPath
  /** Its topic's title. */
  topic: string
}

/** A problem of the vault (Problemas) that can be a challenge. */
export interface VaultProblemRef {
  dir: VaultPath
  title: string
  difficulty?: InterviewDifficulty
}

export interface Pools {
  bank: Bank
  vaultQuestions: readonly VaultQuestionRef[]
  vaultProblems: readonly VaultProblemRef[]
}

export type QuestionPick =
  { from: 'bank'; question: BankQuestion } | { from: 'vault'; ref: VaultQuestionRef }

export type ChallengePick =
  { from: 'bank'; challenge: BankChallenge } | { from: 'vault'; ref: VaultProblemRef }

export interface Draw {
  questions: QuestionPick[]
  challenge: ChallengePick
}

/** The difficulties to draw from, the chosen first, then the nearest. */
const NEAREST: Record<InterviewDifficulty, readonly InterviewDifficulty[]> = {
  easy: ['easy', 'medium', 'hard'],
  medium: ['medium', 'easy', 'hard'],
  hard: ['hard', 'medium', 'easy'],
}

/** The number of questions a choice asks for, kept between the least and the most. */
export function trainingSize(size: number): number {
  if (!Number.isFinite(size)) return INTERVIEW_LIMITS.minQuestions
  return Math.min(
    INTERVIEW_LIMITS.maxQuestions,
    Math.max(INTERVIEW_LIMITS.minQuestions, Math.round(size)),
  )
}

/** Whether a question of the bank may be asked in a training in `lang`. */
export function askedIn(question: BankQuestion, lang: InterviewLang): boolean {
  return question.langs === undefined || question.langs.includes(lang)
}

/** The key of an item among those seen lately: its source and its id. */
export const seenKey = (source: 'iztu' | 'vault', id: string): string => `${source}:${id}`

/**
 * A training for `choice`: `size` questions (fewer only when the banks have fewer), then one
 * challenge. The app's questions of the chosen difficulty come first, then those of the nearest
 * ones; with `vaultQuestions`, up to half of the questions come from the vault, and the vault fills
 * in when the app's bank runs out. The challenge is of the chosen difficulty, from the app's bank or
 * (with `vaultProblems`) a problem of the vault of that difficulty; the nearest difficulty when
 * there is none. What was seen lately (`seen`, by seenKey) comes after the rest.
 */
export function drawTraining(
  pools: Pools,
  choice: TrainingChoice,
  random: Random,
  seen: ReadonlySet<string> = new Set(),
): Draw {
  const size = trainingSize(choice.size)
  const vault = choice.vaultQuestions
    ? fresh(pools.vaultQuestions, (ref) => seenKey('vault', ref.id), seen, random)
    : []
  const fromVault = vault.splice(0, Math.floor(size / 2))
  const bank: BankQuestion[] = []
  for (const difficulty of NEAREST[choice.difficulty]) {
    const tier = pools.bank.questions.filter(
      (question) => question.difficulty === difficulty && askedIn(question, choice.lang),
    )
    bank.push(...fresh(tier, (question) => seenKey('iztu', question.id), seen, random))
  }
  const fromBank = bank.slice(0, size - fromVault.length)
  // The vault fills in what the app's bank could not.
  fromVault.push(...vault.splice(0, size - fromVault.length - fromBank.length))
  const questions = shuffle<QuestionPick>(
    [
      ...fromBank.map((question) => ({ from: 'bank' as const, question })),
      ...fromVault.map((ref) => ({ from: 'vault' as const, ref })),
    ],
    random,
  )
  return { questions, challenge: drawChallenge(pools, choice, random, seen) }
}

function drawChallenge(
  pools: Pools,
  choice: TrainingChoice,
  random: Random,
  seen: ReadonlySet<string>,
): ChallengePick {
  for (const difficulty of NEAREST[choice.difficulty]) {
    const options: ChallengePick[] = [
      ...pools.bank.challenges
        .filter((challenge) => challenge.difficulty === difficulty)
        .map((challenge) => ({ from: 'bank' as const, challenge })),
      ...(choice.vaultProblems ? pools.vaultProblems : [])
        .filter((ref) => ref.difficulty === difficulty)
        .map((ref) => ({ from: 'vault' as const, ref })),
    ]
    const [first] = fresh(options, challengeKey, seen, random)
    if (first !== undefined) return first
  }
  throw new Error('the bank has no challenge')
}

/** The key of a challenge among those seen lately. */
export function challengeKey(pick: ChallengePick): string {
  return pick.from === 'bank' ? seenKey('iztu', pick.challenge.id) : seenKey('vault', pick.ref.dir)
}

/**
 * A round of the questions last answered wrong (`misses`, most recent first), at most
 * INTERVIEW_LIMITS.maxQuestions of them: those still in the app's bank or in the vault (a
 * question removed since is left out), in the order of `misses`.
 */
export function drawReview(
  misses: readonly InterviewMiss[],
  pools: Pick<Pools, 'bank' | 'vaultQuestions'>,
): QuestionPick[] {
  const picks: QuestionPick[] = []
  for (const miss of misses) {
    if (picks.length >= INTERVIEW_LIMITS.maxQuestions) break
    if (miss.source === 'iztu') {
      const question = pools.bank.questions.find((item) => item.id === miss.id)
      if (question !== undefined) picks.push({ from: 'bank', question })
    } else {
      const ref = pools.vaultQuestions.find((item) => item.id === miss.id)
      if (ref !== undefined) picks.push({ from: 'vault', ref })
    }
  }
  return picks
}

/** A question of the app's bank as a training shows it. */
export function bankQuestion(question: BankQuestion): TrainingQuestion {
  const made: TrainingQuestion = {
    id: question.id,
    source: 'iztu',
    shape: question.kind,
    topic: question.topic,
    prompt: question.prompt,
    options: [...question.options],
    answer: [question.answer],
    explanation: question.explanation,
  }
  if (question.code !== undefined) made.code = { ...question.code }
  return made
}

/** A challenge of the app's bank as a training in `lang` shows it. */
export function bankChallenge(challenge: BankChallenge, lang: InterviewLang): TrainingChallenge {
  return {
    id: challenge.id,
    source: 'iztu',
    title: challenge.title,
    statement: challenge.statement,
    entry: challenge.entry,
    params: [...challenge.params],
    examples: challenge.examples,
    cases: challenge.cases.map((item, at) => ({
      id: `c${String(at + 1)}`,
      args: structuredClone([...item.args]),
      expected: structuredClone(item.expected),
    })),
    starter: challenge.starter[lang],
    solution: challenge.solution[lang],
  }
}
