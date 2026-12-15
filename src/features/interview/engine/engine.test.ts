import { describe, expect, it } from 'vitest'
import { interviewSessionSchema } from '@/vault/contrib/interview-format'
import { BANK } from '@/features/interview/bank'
import type { Bank, BankQuestion } from '@/features/interview/bank/format'
import {
  bankChallenge,
  bankQuestion,
  challengeKey,
  drawReview,
  drawTraining,
  seededRandom,
  seenKey,
  trainingSize,
  type Pools,
  type VaultQuestionRef,
} from './draw'
import {
  advance,
  answer,
  choose,
  currentStage,
  elapsed,
  finish,
  isPaused,
  pause,
  recordResult,
  remaining,
  resume,
  sessionData,
  settle,
  startRun,
  summary,
  timeLimit,
  type Run,
} from './run'
import type { TrainingChoice } from './types'

// The training's engine: how a training is drawn from the banks, and how it runs (the clock that
// counts only while running, the time of each stage, the end by the person or by the time, the
// score and what the log keeps).

const choice = (fields: Partial<TrainingChoice> = {}): TrainingChoice => ({
  difficulty: 'medium',
  lang: 'py',
  size: 5,
  vaultQuestions: false,
  vaultProblems: false,
  ...fields,
})

const vaultRefs: VaultQuestionRef[] = Array.from({ length: 6 }, (_, at) => ({
  id: `quiz-${String(at)}`,
  path: `questions/Tema ${String(at)}.md`,
  topic: `Tema ${String(at)}`,
}))

const pools = (fields: Partial<Pools> = {}): Pools => ({
  bank: BANK,
  vaultQuestions: [],
  vaultProblems: [],
  ...fields,
})

describe('drawing a training', () => {
  it('keeps the size between 3 and 10', () => {
    expect([0, 2, 3, 7.4, 10, 11, Number.NaN].map(trainingSize)).toEqual([3, 3, 3, 7, 10, 10, 3])
  })

  it('gives the size asked, of the chosen difficulty and language, and a challenge of it', () => {
    const draw = drawTraining(pools(), choice({ size: 5 }), seededRandom(1))

    expect(draw.questions).toHaveLength(5)
    for (const pick of draw.questions) {
      expect(pick.from).toBe('bank')
      if (pick.from !== 'bank') continue
      expect(pick.question.difficulty).toBe('medium')
      expect(pick.question.langs === undefined || pick.question.langs.includes('py')).toBe(true)
    }
    expect(draw.challenge.from === 'bank' && draw.challenge.challenge.difficulty).toBe('medium')
    // No question twice.
    const ids = draw.questions.map((pick) => (pick.from === 'bank' ? pick.question.id : ''))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('is the same for the same seed, and another for another seed', () => {
    const ids = (seed: number) =>
      drawTraining(pools(), choice({ size: 6 }), seededRandom(seed)).questions.map((pick) =>
        pick.from === 'bank' ? pick.question.id : pick.ref.id,
      )
    expect(ids(7)).toEqual(ids(7))
    expect([2, 3, 4, 5].some((seed) => ids(seed).join() !== ids(7).join())).toBe(true)
  })

  it('fills from the nearest difficulty when the chosen one runs out', () => {
    // A bank with only seven hard questions that suit Python (the app's own has many more).
    const hardForPython = BANK.questions
      .filter(
        (question) =>
          question.difficulty === 'hard' &&
          (question.langs === undefined || question.langs.includes('py')),
      )
      .slice(0, 7)
    const bank: Bank = {
      questions: [
        ...BANK.questions.filter((question) => question.difficulty !== 'hard'),
        ...hardForPython,
      ],
      challenges: BANK.challenges,
    }
    const draw = drawTraining(
      pools({ bank }),
      choice({ difficulty: 'hard', size: 10 }),
      seededRandom(3),
    )
    const difficulties = draw.questions.map((pick) =>
      pick.from === 'bank' ? pick.question.difficulty : 'vault',
    )

    expect(difficulties).toHaveLength(10)
    // Every hard question that suits Python, then the medium ones: never an easy one first.
    expect(difficulties.filter((value) => value === 'hard')).toHaveLength(7)
    expect(difficulties.filter((value) => value === 'medium')).toHaveLength(3)
  })

  it('takes up to half from the vault when asked, and the vault fills in what the bank lacks', () => {
    const half = drawTraining(
      pools({ vaultQuestions: vaultRefs }),
      choice({ size: 7, vaultQuestions: true }),
      seededRandom(5),
    )
    expect(half.questions.filter((pick) => pick.from === 'vault')).toHaveLength(3)
    expect(half.questions).toHaveLength(7)

    const tiny: Bank = { questions: BANK.questions.slice(0, 2), challenges: BANK.challenges }
    const filled = drawTraining(
      pools({ bank: tiny, vaultQuestions: vaultRefs }),
      choice({ size: 6, vaultQuestions: true, lang: 'js' }),
      seededRandom(5),
    )
    expect(filled.questions.filter((pick) => pick.from === 'bank')).toHaveLength(2)
    expect(filled.questions.filter((pick) => pick.from === 'vault')).toHaveLength(4)

    // Without asking, the vault is left alone.
    const none = drawTraining(pools({ vaultQuestions: vaultRefs }), choice(), seededRandom(5))
    expect(none.questions.every((pick) => pick.from === 'bank')).toBe(true)
  })

  it('draws a vault problem of the difficulty as the challenge only when asked', () => {
    const vaultProblems = [{ dir: 'problems/fila', title: 'Fila', difficulty: 'medium' as const }]
    const asked = Array.from({ length: 30 }, (_, seed) =>
      drawTraining(pools({ vaultProblems }), choice({ vaultProblems: true }), seededRandom(seed)),
    )
    expect(asked.some((draw) => draw.challenge.from === 'vault')).toBe(true)
    expect(asked.some((draw) => draw.challenge.from === 'bank')).toBe(true)

    const notAsked = drawTraining(pools({ vaultProblems }), choice(), seededRandom(1))
    expect(notAsked.challenge.from).toBe('bank')
    // A problem of another difficulty is never the challenge.
    const other = drawTraining(
      pools({ vaultProblems }),
      choice({ difficulty: 'hard', vaultProblems: true }),
      seededRandom(1),
    )
    expect(other.challenge.from).toBe('bank')
  })

  it('puts what was seen lately after the rest', () => {
    const all = BANK.questions.filter(
      (question) => question.difficulty === 'easy' && question.langs?.includes('ts') !== false,
    )
    const seen = new Set(all.slice(0, 3).map((question) => seenKey('iztu', question.id)))
    const challenges = BANK.challenges.filter((challenge) => challenge.difficulty === 'easy')
    seen.add(seenKey('iztu', challenges[0]?.id ?? ''))
    for (let seed = 0; seed < 10; seed++) {
      const draw = drawTraining(
        pools(),
        choice({ difficulty: 'easy', lang: 'ts', size: 3 }),
        seededRandom(seed),
        seen,
      )
      for (const pick of draw.questions) {
        expect(pick.from === 'bank' && seen.has(seenKey('iztu', pick.question.id))).toBe(false)
      }
      expect(seen.has(challengeKey(draw.challenge))).toBe(false)
    }
  })

  it('makes a review of the misses still there, most recent first, at most ten', () => {
    const [a, b] = BANK.questions as [BankQuestion, BankQuestion]
    const picks = drawReview(
      [
        { id: b.id, source: 'iztu', at: '2026-12-02T00:00:00.000Z' },
        { id: 'removido', source: 'iztu', at: '2026-12-02T00:00:00.000Z' },
        { id: 'quiz-1', source: 'vault', at: '2026-12-01T00:00:00.000Z' },
        { id: 'sumiu', source: 'vault', at: '2026-12-01T00:00:00.000Z' },
        { id: a.id, source: 'iztu', at: '2026-11-30T00:00:00.000Z' },
      ],
      { bank: BANK, vaultQuestions: vaultRefs },
    )

    expect(picks.map((pick) => (pick.from === 'bank' ? pick.question.id : pick.ref.id))).toEqual([
      b.id,
      'quiz-1',
      a.id,
    ])
    const many = Array.from({ length: 14 }, (_, at) => ({
      id: BANK.questions[at]?.id ?? '',
      source: 'iztu' as const,
      at: '2026-12-01T00:00:00.000Z',
    }))
    expect(drawReview(many, { bank: BANK, vaultQuestions: [] })).toHaveLength(10)
  })
})

/** A training of the bank's first `size` questions and its first challenge, started at 0. */
function training(size = 3, fields: Partial<TrainingChoice> = {}): Run {
  const made = choice({ size, ...fields })
  return startRun({
    mode: 'training',
    choice: made,
    questions: BANK.questions.slice(0, size).map(bankQuestion),
    challenge: bankChallenge(firstChallenge(), made.lang),
    now: 0,
  })
}

/** Answers the question shown with its right option (or a wrong one), at `now`, and goes on. */
function reply(run: Run, now: number, right: boolean): Run {
  const stage = currentStage(run)
  if (stage?.kind !== 'question') throw new Error('not a question')
  const correct = stage.question.answer[0] ?? 0
  const option = right ? correct : (correct + 1) % stage.question.options.length
  return advance(answer(choose(run, option)), now)
}

describe('running a training', () => {
  it('gives the time per question and for the challenge, by difficulty', () => {
    expect(timeLimit('easy', 3, true)).toBe(3 * 90_000 + 15 * 60_000)
    expect(timeLimit('medium', 5, true)).toBe(5 * 120_000 + 25 * 60_000)
    expect(timeLimit('hard', 10, false)).toBe(10 * 150_000)
    expect(training(3).clock.limitMs).toBe(timeLimit('medium', 3, true))
  })

  it('counts time only while running: a pause stops the clock and resuming goes on', () => {
    let run = training()
    expect(elapsed(run, 10_000)).toBe(10_000)
    run = pause(run, 10_000)
    expect(isPaused(run)).toBe(true)
    expect(elapsed(run, 500_000)).toBe(10_000)
    // Nothing answers while paused.
    expect(choose(run, 0)).toBe(run)
    expect(advance(run, 500_000)).toBe(run)
    run = resume(run, 500_000)
    expect(elapsed(run, 520_000)).toBe(30_000)
    expect(pause(pause(run, 530_000), 600_000).clock.spentMs).toBe(40_000)
    expect(resume(run, 999_999)).toBe(run)
  })

  it('keeps the time of each stage, pauses left out, and finishes after the challenge', () => {
    let run = training(3)
    run = reply(run, 20_000, true)
    run = pause(run, 25_000)
    run = resume(run, 100_000)
    run = reply(run, 105_000, false) // 5 s before the pause, 5 s after
    run = reply(run, 135_000, true)
    expect(currentStage(run)?.kind).toBe('challenge')
    run = recordResult(run, { passed: 4, total: 7 })
    run = advance(run, 435_000)

    expect(run.ended).toBe('done')
    expect(run.stages.map((stage) => stage.ms)).toEqual([20_000, 10_000, 30_000, 300_000])
    expect(summary(run)).toEqual({
      questions: 3,
      right: 2,
      wrong: 1,
      open: 0,
      challenge: { passed: 4, total: 7 },
      spentMs: 360_000,
    })
  })

  it('ends by the time with what was done: the rest unanswered, a challenge never reached left out', () => {
    let run = training(4)
    run = reply(run, 30_000, true)
    run = choose(run, 0) // chosen, never answered
    const limit = run.clock.limitMs
    expect(settle(run, limit - 1)).toBe(run)
    expect(remaining(run, limit - 1)).toBe(1)
    run = settle(run, limit + 60_000)

    expect(run.ended).toBe('time')
    expect(run.clock.spentMs).toBe(limit)
    expect(currentStage(run)).toBeNull()
    expect(summary(run)).toMatchObject({ right: 1, wrong: 0, open: 3, challenge: null })
    const data = sessionData(run)
    expect(data.ended).toBe('time')
    expect(data.questions.map((question) => question.right)).toEqual([true, null, null, null])
    expect(data.questions.map((question) => question.ms)).toEqual([30_000, limit - 30_000, 0, 0])
    expect(data.challenge).toBeNull()
    expect(interviewSessionSchema.safeParse(data).success).toBe(true)
  })

  it('counts a challenge reached but never run as no case passed', () => {
    let run = training(3)
    for (let at = 0; at < 3; at++) run = reply(run, (at + 1) * 1000, true)
    run = finish(run, 60_000)

    expect(sessionData(run).challenge).toMatchObject({ passed: 0, total: 7, ms: 57_000 })
  })

  it('chooses one option for a question with one right answer, several for one with more', () => {
    let run = training(3)
    run = choose(choose(run, 1), 2)
    expect(currentStage(run)).toMatchObject({ chosen: [2] })
    // Nothing chosen: no answer.
    expect(answer(training(3))).toEqual(training(3))

    const many = startRun({
      mode: 'review',
      choice: choice(),
      questions: [
        {
          id: 'quiz-1',
          source: 'vault',
          shape: 'vault',
          topic: 'Redes',
          prompt: 'Quais são protocolos de transporte?',
          options: ['TCP', 'IP', 'UDP'],
          answer: [0, 2],
        },
      ],
      challenge: null,
      now: 0,
    })
    let multi = choose(choose(choose(many, 2), 0), 1)
    expect(currentStage(multi)).toMatchObject({ chosen: [0, 1, 2] })
    multi = answer(choose(multi, 1))
    expect(summary(advance(multi, 5000))).toMatchObject({ right: 1, challenge: null })
    // An answer given stays: choosing again changes nothing.
    expect(choose(multi, 1)).toEqual(multi)
  })

  it('writes what the log keeps for a finished training, which the schema takes', () => {
    let run = training(3, { lang: 'ts', difficulty: 'easy' })
    run = reply(run, 1000, true)
    run = reply(run, 2000, false)
    run = reply(run, 3000, true)
    run = advance(recordResult(run, { passed: 7, total: 7 }), 4000)
    const data = sessionData(run)

    expect(data).toMatchObject({
      v: 1,
      mode: 'training',
      difficulty: 'easy',
      lang: 'ts',
      startedAt: new Date(0).toISOString(),
      ended: 'done',
      spentMs: 4000,
      challenge: { source: 'iztu', passed: 7, total: 7, ms: 1000 },
    })
    expect(data.questions.map((question) => question.right)).toEqual([true, false, true])
    expect(interviewSessionSchema.safeParse(data).success).toBe(true)
    expect(() => sessionData(training())).toThrow('still under way')
  })
})

function firstChallenge() {
  const [first] = BANK.challenges
  if (first === undefined) throw new Error('the bank has no challenge')
  return first
}
