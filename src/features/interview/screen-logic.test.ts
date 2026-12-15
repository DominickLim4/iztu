import { describe, expect, it } from 'vitest'
import { createModuleRegistry, type ModuleLocation } from '@/kernel'
import { INTERVIEW_ID } from '@/vault/contrib/interview-format'
import { BANK } from './bank'
import { bankChallenge, bankQuestion } from './engine/draw'
import { advance, answer, choose, pause, startRun, type Run } from './engine/run'
import { tally, trackStages } from './marks'
import { interviewModule, type InterviewLocation } from './module'
import { proseBlocks } from './Prose'
import { DEFAULT_CHOICE, readChoice, readStoredRun } from './stored'
import { clockText, durationText, spokenClock } from './time'

// What the screen relies on besides the engine: its addresses, what it keeps on the device (a
// training left running is paused where it was last seen), how it writes time, the marks of the
// track, and the statements as paragraphs and code.

function location(): ModuleLocation<InterviewLocation> {
  const route = interviewModule.route
  if (route === undefined) throw new Error('Entrevistas has a route')
  return route.location as ModuleLocation<InterviewLocation>
}

function firstChallenge() {
  const [first] = BANK.challenges
  if (first === undefined) throw new Error('the bank has no challenge')
  return first
}

function training(now = 1_000_000): Run {
  return startRun({
    mode: 'training',
    choice: { ...DEFAULT_CHOICE, size: 3 },
    questions: BANK.questions.slice(0, 3).map(bankQuestion),
    challenge: bankChallenge(firstChallenge(), 'js'),
    now,
  })
}

describe('Entrevistas as a module', () => {
  it('lives at #/treino, in Prática, and writes only its own kind of ext event', () => {
    expect(interviewModule.id).toBe('interview')
    // Its domain part, and the screen's way back to the first screen, use the same id.
    expect(INTERVIEW_ID).toBe(interviewModule.id)
    expect(location().slug).toBe('treino')
    expect(interviewModule.label).toBe('Entrevistas')
    expect(interviewModule.nav?.group).toBe('practice')
    const registry = createModuleRegistry([interviewModule], { slugs: [], areas: [] })
    expect([...registry.extKinds]).toEqual(['interview.session'])
  })

  it('writes the places it reads, and opens the first screen for anything else', () => {
    const at = location()
    for (const place of [{ view: 'start' }, { view: 'review' }] as const) {
      expect(at.parse(at.format(place).path, '')).toEqual(place)
    }
    expect(at.format({ view: 'review' })).toEqual({ path: ['rever'], query: '' })
    expect(at.parse(['outra', 'coisa'], 'x=1')).toEqual({ view: 'start' })
    expect(at.startsTour?.({ view: 'review' })).toBe(false)
    expect(at.recentKey?.({ view: 'start' })).toBeNull()
  })
})

describe('what the training keeps on the device', () => {
  it('reads back the choices, each valid one kept and the rest from the default', () => {
    expect(readChoice({ difficulty: 'hard', lang: 'py', size: 12, vaultQuestions: true })).toEqual({
      difficulty: 'hard',
      lang: 'py',
      size: 10,
      vaultQuestions: true,
      vaultProblems: false,
    })
    expect(readChoice({ difficulty: 'impossível', lang: 'rust', size: '7' })).toEqual(
      DEFAULT_CHOICE,
    )
    expect(readChoice(null)).toEqual(DEFAULT_CHOICE)
  })

  it('pauses a training left running where it was last seen: time with the app closed does not count', () => {
    const run = advance(answer(choose(training(0), 0)), 20_000)
    const back = readStoredRun({ v: 1, run, beat: 50_000, recorded: false }, 9_000_000)

    expect(back?.run.clock).toEqual({ limitMs: run.clock.limitMs, spentMs: 50_000, since: null })
    expect(back?.run.ended).toBeNull()
    expect(back?.run.at).toBe(1)
    // A beat from the future (another clock) counts as now.
    expect(
      readStoredRun({ v: 1, run, beat: 10_000_000, recorded: false }, 60_000)?.run.clock.spentMs,
    ).toBe(60_000)
  })

  it('ends by the time a training whose time ran out before it was left', () => {
    const run = training(0)
    const late = readStoredRun({ v: 1, run, beat: run.clock.limitMs + 5000, recorded: false }, 9e9)
    expect(late?.run.ended).toBe('time')
    expect(late?.run.clock.spentMs).toBe(run.clock.limitMs)
    // A paused one stays as it was.
    const paused = pause(training(0), 1000)
    expect(readStoredRun({ v: 1, run: paused, beat: 1000, recorded: true }, 9e9)).toEqual({
      v: 1,
      run: paused,
      beat: 1000,
      recorded: true,
    })
  })

  it('drops what does not look like a training of this version', () => {
    const run = training()
    for (const bad of [
      null,
      { v: 2, run, beat: 0 },
      { v: 1, run: { ...run, v: 2 }, beat: 0 },
      { v: 1, run: { ...run, stages: [] }, beat: 0 },
      { v: 1, run: { ...run, clock: { limitMs: -1, spentMs: 0, since: null } }, beat: 0 },
      { v: 1, run: { ...run, stages: [{ kind: 'quiz' }] }, beat: 0 },
    ]) {
      expect(readStoredRun(bad, 0)).toBeNull()
    }
  })
})

describe('the time as the training writes it', () => {
  it('shows the clock in minutes and seconds, rounding up, with the hours past one', () => {
    expect(clockText(0)).toBe('00:00')
    expect(clockText(1)).toBe('00:01')
    expect(clockText(247_000)).toBe('04:07')
    expect(clockText(3_750_000)).toBe('1:02:30')
    expect(clockText(-5)).toBe('00:00')
  })

  it('says durations and the clock in words', () => {
    expect(durationText(45_400)).toBe('45 s')
    expect(durationText(25 * 60_000)).toBe('25 min')
    expect(durationText(150 * 60_000)).toBe('2 h 30 min')
    expect(durationText(120 * 60_000)).toBe('2 h')
    expect(spokenClock(247_000)).toBe('4 minutos e 7 segundos')
    expect(spokenClock(60_000)).toBe('1 minuto')
    expect(spokenClock(1000)).toBe('1 segundo')
  })
})

describe('the track of a training', () => {
  it('marks each question right, wrong or open, and the challenge by its cases', () => {
    let run = training(0)
    const right = (at: number) =>
      run.stages[at]?.kind === 'question' ? (run.stages[at].question.answer[0] ?? 0) : 0
    run = advance(answer(choose(run, right(0))), 1000)
    run = advance(answer(choose(run, (right(1) + 1) % 4)), 2000)
    expect(trackStages(run).map((stage) => stage.mark)).toEqual(['right', 'wrong', 'open', 'open'])
    expect(trackStages(run).map((stage) => stage.challenge)).toEqual([false, false, false, true])
    expect(tally(run)).toEqual({ right: 1, wrong: 1, left: 2, done: 2 })
  })
})

describe('a statement as paragraphs', () => {
  it('parts paragraphs by blank lines, keeps fenced code as code and drops heading marks', () => {
    expect(
      proseBlocks('# Título\n\nUma linha\ne outra.\n\n```py\nprint(1)\n  x = 2\n```\nFim.'),
    ).toEqual([
      { kind: 'text', text: 'Título' },
      { kind: 'text', text: 'Uma linha e outra.' },
      { kind: 'code', text: 'print(1)\n  x = 2' },
      { kind: 'text', text: 'Fim.' },
    ])
    expect(proseBlocks('')).toEqual([])
  })
})
