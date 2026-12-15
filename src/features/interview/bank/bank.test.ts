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

/** Each topic a question may name, and the theme of the bank it belongs to. */
const THEME_OF_TOPIC: Readonly<Record<string, string>> = {
  'Estruturas de dados': 'estruturas',
  Algoritmos: 'estruturas',
  Grafos: 'estruturas',
  Complexidade: 'complexidade',
  JavaScript: 'javascript',
  TypeScript: 'javascript',
  Python: 'python',
  'Redes e web': 'redes',
  'Bancos de dados': 'bancos',
  Sistemas: 'sistemas',
  'Sistemas operacionais': 'sistemas',
  Concorrência: 'sistemas',
  'Sistemas distribuídos': 'sistemas',
  'Design de código': 'padroes',
  Testes: 'padroes',
  Git: 'padroes',
}

/** A text with case, accents, spacing and punctuation set aside: near-duplicates read the same. */
function plain(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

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

  it('has 240 questions and 60 challenges: 80 and 20 of each difficulty', () => {
    expect(BANK.questions).toHaveLength(240)
    for (const difficulty of INTERVIEW_DIFFICULTIES) {
      expect(BANK.questions.filter((item) => item.difficulty === difficulty)).toHaveLength(80)
      expect(BANK.challenges.filter((item) => item.difficulty === difficulty)).toHaveLength(20)
    }
  })

  it('covers the eight themes, each with about thirty questions of all three difficulties', () => {
    const themes = new Map<string, BankQuestion[]>()
    for (const question of BANK.questions) {
      const theme = THEME_OF_TOPIC[question.topic]
      expect(theme, `${question.id}: topic "${question.topic}" belongs to no theme`).toBeDefined()
      if (theme === undefined) continue
      themes.set(theme, [...(themes.get(theme) ?? []), question])
    }
    expect([...themes.keys()].sort()).toEqual([...new Set(Object.values(THEME_OF_TOPIC))].sort())
    for (const [theme, questions] of themes) {
      expect(questions.length, theme).toBeGreaterThanOrEqual(25)
      expect(questions.length, theme).toBeLessThanOrEqual(35)
      for (const difficulty of INTERVIEW_DIFFICULTIES) {
        const some = questions.filter((item) => item.difficulty === difficulty)
        expect(some.length, `${theme} ${difficulty}`).toBeGreaterThanOrEqual(7)
      }
    }
  })

  it('asks each question once: no prompt (with its code) repeats another, even with other spacing, case or accents', () => {
    const seen = new Map<string, string>()
    for (const question of BANK.questions) {
      const key = `${plain(question.prompt)}|${plain(question.code?.text ?? '')}`
      expect(seen.get(key), `${question.id} repeats ${seen.get(key) ?? ''}`).toBeUndefined()
      seen.set(key, question.id)
    }
  })

  it('does not give the answer away by its place: the right option moves around, and true or false is about even', () => {
    // The training shows the options in the bank's order, so the bank itself spreads the answers.
    const ordered = BANK.questions.filter(
      (item) => item.kind === 'choice' || item.kind === 'output',
    )
    const atPlace = new Map<number, number>()
    for (const question of ordered) {
      atPlace.set(question.answer, (atPlace.get(question.answer) ?? 0) + 1)
    }
    for (const [place, count] of atPlace) {
      expect(count, `answers at option ${String(place + 1)}`).toBeLessThanOrEqual(
        ordered.length * 0.4,
      )
    }
    const truefalse = BANK.questions.filter((item) => item.kind === 'truefalse')
    const truths = truefalse.filter((item) => item.answer === 0).length
    expect(truths).toBeGreaterThanOrEqual(truefalse.length * 0.35)
    expect(truths).toBeLessThanOrEqual(truefalse.length * 0.65)
  })

  it('offers no catch-all option ("todas as anteriores", "nenhuma das anteriores")', () => {
    for (const question of BANK.questions) {
      for (const option of question.options) {
        expect(option, question.id).not.toMatch(
          /(todas|nenhuma) (das|as) (anteriores|alternativas)/iu,
        )
      }
    }
  })

  it('gives each challenge its own entry and title', () => {
    const entries = BANK.challenges.map((item) => item.entry)
    const titles = BANK.challenges.map((item) => item.title)
    expect(new Set(entries).size).toBe(entries.length)
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('has every kind of question, mostly choice, and at least fifty questions of each difficulty in each language', () => {
    expect(new Set(BANK.questions.map((item) => item.kind))).toEqual(
      new Set(['choice', 'truefalse', 'complexity', 'output']),
    )
    const ofKind = (kind: string) => BANK.questions.filter((item) => item.kind === kind).length
    expect(ofKind('choice')).toBeGreaterThan(BANK.questions.length / 2)
    expect(ofKind('truefalse')).toBeGreaterThanOrEqual(20)
    expect(ofKind('complexity')).toBeGreaterThanOrEqual(15)
    expect(ofKind('output')).toBeGreaterThanOrEqual(28)
    for (const lang of ['js', 'py'] as const) {
      const outputs = BANK.questions.filter(
        (item) => item.kind === 'output' && item.code?.lang === lang,
      )
      for (const difficulty of INTERVIEW_DIFFICULTIES) {
        expect(
          outputs.filter((item) => item.difficulty === difficulty).length,
          `${lang} ${difficulty}`,
        ).toBeGreaterThanOrEqual(3)
      }
    }
    for (const difficulty of INTERVIEW_DIFFICULTIES) {
      for (const lang of INTERVIEW_LANGS) {
        const usable = BANK.questions.filter(
          (item) =>
            item.difficulty === difficulty &&
            (item.langs === undefined || item.langs.includes(lang)),
        )
        expect(usable.length, `${difficulty} ${lang}`).toBeGreaterThanOrEqual(50)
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
    expect(outputs.length).toBeGreaterThanOrEqual(12)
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
