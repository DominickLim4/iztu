import type { VaultPath } from '@/platform/types'
import type { JsonValue } from '@/vault'
import type {
  InterviewDifficulty,
  InterviewLang,
  InterviewSource,
} from '@/vault/contrib/interview-format'

// What a training is made of once drawn: its questions and its challenge, each with all it needs
// to be shown and checked, whether it came from the app's bank or from the vault. Plain data, so a
// training under way is kept on the device as it is.

export type { InterviewDifficulty, InterviewLang, InterviewSource }

export type QuestionShape = 'choice' | 'truefalse' | 'complexity' | 'output' | 'vault'

/** A question of a training. */
export interface TrainingQuestion {
  id: string
  source: InterviewSource
  shape: QuestionShape
  /** What it is about; for the vault's, its topic's title. */
  topic: string
  prompt: string
  code?: { lang: InterviewLang; text: string }
  options: readonly string[]
  /** The right options, ascending: one for the app's questions, one or more for the vault's. */
  answer: readonly number[]
  explanation?: string
  /** Where a vault's question is written, to read it again later. */
  path?: VaultPath
}

export interface TrainingCase {
  id: string
  args: JsonValue[]
  expected: JsonValue
}

/** The coding challenge at the end of a training. */
export interface TrainingChallenge {
  id: string
  source: InterviewSource
  title: string
  statement: string
  entry: string
  /** The arguments' names, for the examples; empty when not known (a vault's problem). */
  params: readonly string[]
  examples: number
  cases: readonly TrainingCase[]
  /** The code the editor starts with, in the training's language. */
  starter: string
  /** The reference solution in the training's language; null when there is none. */
  solution: string | null
  /** The problem's folder in the vault, for one of the vault's. */
  dir?: VaultPath
}

/** What the person chose on the training's first screen. */
export interface TrainingChoice {
  difficulty: InterviewDifficulty
  lang: InterviewLang
  /** Questions before the challenge, 3 to 10. */
  size: number
  /** Whether to draw also from the vault's Questões and Problemas. */
  vaultQuestions: boolean
  vaultProblems: boolean
}
