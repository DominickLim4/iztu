import { afterAll, describe, expect, it } from 'vitest'
import { createRunner, type RunLang } from '@/runner'
import { BANK } from './index'

// The bank through the app's real runner, in all three languages: the Node test checks JavaScript
// and TypeScript with Node's own engine, but Python only runs here (Pyodide in the runner's
// sandbox), and the challenge must pass as the person's code will run. Each reference solution
// passes every case; each starter does not; each "o que este código imprime" prints exactly its
// right option and none of the others.

const runner = createRunner()
afterAll(() => {
  runner.dispose()
})

const LANGS: readonly RunLang[] = ['js', 'ts', 'py']
/** Python's first run downloads and starts it: generous, so a slow machine does not fail it. */
const TIMEOUT_MS = 60_000
/**
 * The app gives a run of the cases 5 s (ChallengeStage); a reference solution, loading aside, takes
 * at most half of it, so the biggest cases pass with room to spare on a slower machine.
 */
const SOLUTION_BUDGET_MS = 2500

describe('the challenges of the bank, in the real runner', () => {
  for (const challenge of BANK.challenges) {
    for (const lang of LANGS) {
      it(`${challenge.id} (${lang}): the reference solution passes every case, the starter does not`, async () => {
        const cases = challenge.cases.map((item, at) => ({
          id: `c${String(at + 1)}`,
          args: structuredClone([...item.args]),
          expected: structuredClone(item.expected),
        }))
        const solved = await runner.run({
          lang,
          code: challenge.solution[lang],
          entry: challenge.entry,
          cases,
          timeoutMs: TIMEOUT_MS,
        })
        expect(solved.outcome, solved.error?.message).toBe('completed')
        expect(
          solved.cases.filter((item) => item.status !== 'passed').map((item) => item.id),
        ).toEqual([])
        expect(solved.passed).toBe(cases.length)
        expect(solved.durationMs).toBeLessThan(SOLUTION_BUDGET_MS)

        const started = await runner.run({
          lang,
          code: challenge.starter[lang],
          entry: challenge.entry,
          cases,
          timeoutMs: TIMEOUT_MS,
        })
        expect(started.outcome, started.error?.message).toBe('completed')
        expect(started.passed).toBeLessThan(cases.length)
      }, 120_000)
    }
  }
})

describe('the questions that ask what code prints, in the real runner', () => {
  for (const question of BANK.questions.filter((item) => item.kind === 'output')) {
    it(`${question.id}: prints its right option and no other`, async () => {
      const code = question.code
      if (code === undefined) throw new Error('an output question has code')
      const result = await runner.runScript({
        lang: code.lang,
        code: code.text,
        timeoutMs: TIMEOUT_MS,
      })
      expect(result.outcome, result.error?.message).toBe('completed')
      // The options write each printed line, joined by ' / ' (the format's rule).
      const printed = result.output
        .map((chunk) => chunk.text)
        .join('')
        .trimEnd()
        .split('\n')
        .join(' / ')
      expect(printed).toBe(question.options[question.answer])
      expect(question.options.filter((option) => option === printed)).toHaveLength(1)
    }, 120_000)
  }
})
