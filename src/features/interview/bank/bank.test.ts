import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { INTERVIEW_DIFFICULTIES, INTERVIEW_LANGS } from '@/vault/contrib/interview-format'
import { bankProblems, sameOption, type Bank, type BankQuestion } from './format'
import { BANK } from './index'

// The quality of the app's own bank: every item has the format's shape, ids are unique, no option
// repeats another, every question has exactly one right option, and what can be run is run here
// (JavaScript and TypeScript in Node: the output questions print what their right option says and
// no other option; the reference solutions pass every case). Python, and the three languages in
// the app's real sandbox, are checked by ./bank.browser.test.ts.

/** The lines a JavaScript snippet prints with console.log, joined as the options write them. */
function printed(code: string): string {
  const lines: string[] = []
  const format = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value))
  runInNewContext(code, {
    console: {
      log: (...values: unknown[]) => {
        lines.push(values.map(format).join(' '))
      },
    },
  })
  return lines.join(' / ')
}

/** Calls `entry` defined by `code` (JavaScript) with `args`, in a fresh context. */
function call(code: string, entry: string, args: readonly unknown[]): unknown {
  const context: Record<string, unknown> = { args: structuredClone(args) }
  return runInNewContext(`${code}\n;${entry}(...args)`, context)
}

describe('the app’s bank of the training', () => {
  it('has the format’s shape, unique ids and one right option per question', () => {
    expect(bankProblems(BANK)).toEqual([])
    for (const question of BANK.questions) {
      expect(question.answer).toBeGreaterThanOrEqual(0)
      expect(question.answer).toBeLessThan(question.options.length)
      expect(question.origem).toBe('iztu')
    }
    for (const challenge of BANK.challenges) expect(challenge.origem).toBe('iztu')
  })

  it('has, for now, 24 questions and 60 challenges: 8 and 20 of each difficulty', () => {
    for (const difficulty of INTERVIEW_DIFFICULTIES) {
      expect(BANK.questions.filter((item) => item.difficulty === difficulty)).toHaveLength(8)
      expect(BANK.challenges.filter((item) => item.difficulty === difficulty)).toHaveLength(20)
    }
  })

  it('gives each challenge its own entry and title', () => {
    const entries = BANK.challenges.map((item) => item.entry)
    const titles = BANK.challenges.map((item) => item.title)
    expect(new Set(entries).size).toBe(entries.length)
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('has every kind of question, and at least six questions of each difficulty in each language', () => {
    expect(new Set(BANK.questions.map((item) => item.kind))).toEqual(
      new Set(['choice', 'truefalse', 'complexity', 'output']),
    )
    for (const difficulty of INTERVIEW_DIFFICULTIES) {
      for (const lang of INTERVIEW_LANGS) {
        const usable = BANK.questions.filter(
          (item) =>
            item.difficulty === difficulty &&
            (item.langs === undefined || item.langs.includes(lang)),
        )
        expect(usable.length, `${difficulty} ${lang}`).toBeGreaterThanOrEqual(6)
      }
    }
  })

  it('finds the problems of a bad bank: a repeated id, two options alike, a bad answer', () => {
    const [first] = BANK.questions as [BankQuestion]
    const bad: Bank = {
      questions: [
        first,
        { ...first, options: ['Pilha', ' pilha.', 'Fila'], answer: 5 },
        { ...first, id: 'q-x', kind: 'truefalse', options: ['Sim', 'Não'], answer: 0 },
        { ...first, id: 'q-y', kind: 'complexity', options: ['O(n)', 'linear'], answer: 0 },
        { ...first, id: 'q-z', kind: 'output', answer: 0 },
      ],
      challenges: [],
    }

    expect(bankProblems(bad)).toEqual([
      `${first.id}: the id is used twice`,
      `${first.id}: the answer is not one of the options`,
      `${first.id}: two options read the same: "Pilha"`,
      'q-x: a true or false question offers exactly Verdadeiro and Falso',
      'q-y: a complexity question offers only answers of COMPLEXITIES',
      'q-z: an output question shows its code',
    ])
    expect(sameOption('O(n)', ' o(N) ')).toBe(true)
  })

  it('prints, in each JavaScript output question, its right option and no other', () => {
    const outputs = BANK.questions.filter(
      (item) => item.kind === 'output' && item.code?.lang === 'js',
    )
    expect(outputs.length).toBeGreaterThanOrEqual(3)
    for (const question of outputs) {
      const shown = printed(question.code?.text ?? '')
      const matching = question.options.filter((option) => option === shown)
      expect(matching, question.id).toEqual([question.options[question.answer]])
    }
  })

  it('passes, in each reference solution in JavaScript and TypeScript, every case of its own', () => {
    for (const challenge of BANK.challenges) {
      for (const lang of ['js', 'ts'] as const) {
        const code =
          lang === 'ts'
            ? stripTypeScriptTypes(challenge.solution.ts, { mode: 'strip' })
            : challenge.solution.js
        challenge.cases.forEach((item, at) => {
          expect(call(code, challenge.entry, item.args), `${challenge.id} ${lang} #${String(at)}`)
            // Node's own values, compared as JSON (the runner compares the same way).
            .toEqual(item.expected)
        })
      }
    }
  })

  it('fails every case of a starter that is not written yet (it only defines the function)', () => {
    for (const challenge of BANK.challenges) {
      const passed = challenge.cases.filter(
        (item) =>
          JSON.stringify(call(challenge.starter.js, challenge.entry, item.args)) ===
          JSON.stringify(item.expected),
      )
      expect(passed.length, challenge.id).toBeLessThan(challenge.cases.length)
    }
  })
})
