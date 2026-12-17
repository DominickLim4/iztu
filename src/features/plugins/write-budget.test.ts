import { describe, expect, it } from 'vitest'
import { WRITE_CAP, WRITE_WINDOW_MS, createWriteBudget, type WriteQuestion } from './write-budget'

// How many notes a plugin changes before the person is asked (plan decision 12): 20 different
// files per run of its commands, or per hour outside them. Past that the person decides: "Sim"
// allows 20 more in the same run, "Não" refuses every other file of that run without asking again.

function asker(answers: boolean[]) {
  const asked: WriteQuestion[] = []
  return {
    asked,
    ask: (question: WriteQuestion) => {
      asked.push(question)
      return Promise.resolve(answers.shift() ?? false)
    },
  }
}

const paths = (count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => `Notas/${String(from + i)}.md`)

describe('the write budget of a plugin', () => {
  it('lets 20 different notes through in a run without asking', async () => {
    const { ask, asked } = asker([])
    const budget = createWriteBudget()
    for (const path of paths(WRITE_CAP)) expect(await budget.admit(path, 1, { ask })).toBe(true)
    expect(asked).toEqual([])
  })

  it('counts a note once, however often it is written, in any letter case', async () => {
    const { ask, asked } = asker([])
    const budget = createWriteBudget()
    for (const path of paths(WRITE_CAP)) await budget.admit(path, 1, { ask })
    expect(await budget.admit('Notas/3.md', 1, { ask })).toBe(true)
    expect(await budget.admit('notas/3.md', 1, { ask })).toBe(true)
    expect(asked).toEqual([])
  })

  it('asks past the cap, with how many were written and the next one', async () => {
    const { ask, asked } = asker([false])
    const budget = createWriteBudget()
    for (const path of paths(WRITE_CAP)) await budget.admit(path, 1, { ask })
    expect(await budget.admit('Notas/extra.md', 1, { ask })).toBe(false)
    expect(asked).toEqual([
      { written: WRITE_CAP, next: 'Notas/extra.md', command: true, more: WRITE_CAP },
    ])
  })

  it('"Não" refuses every other note of that run without asking again', async () => {
    const { ask, asked } = asker([false, true])
    const budget = createWriteBudget()
    for (const path of paths(WRITE_CAP)) await budget.admit(path, 1, { ask })
    for (const path of paths(5, 100)) expect(await budget.admit(path, 1, { ask })).toBe(false)
    expect(asked).toHaveLength(1)
    // A note already written in the run is still its own: writing it again is not "more".
    expect(await budget.admit('Notas/0.md', 1, { ask })).toBe(true)
    // The next run starts afresh.
    expect(await budget.admit('Notas/extra.md', 2, { ask })).toBe(true)
  })

  it('"Sim" allows 20 more, then asks again', async () => {
    const { ask, asked } = asker([true, false])
    const budget = createWriteBudget()
    for (const path of paths(WRITE_CAP * 2)) expect(await budget.admit(path, 1, { ask })).toBe(true)
    expect(await budget.admit('Notas/extra.md', 1, { ask })).toBe(false)
    expect(asked.map((question) => question.written)).toEqual([WRITE_CAP, WRITE_CAP * 2])
  })

  it('asks once for many writes waiting at the same time', async () => {
    let answer: (yes: boolean) => void = () => undefined
    const asked: WriteQuestion[] = []
    const ask = (question: WriteQuestion) => {
      asked.push(question)
      return new Promise<boolean>((resolve) => (answer = resolve))
    }
    const budget = createWriteBudget()
    for (const path of paths(WRITE_CAP)) await budget.admit(path, 1, { ask })
    const waiting = paths(10, 100).map((path) => budget.admit(path, 1, { ask }))
    await Promise.resolve()
    answer(true)
    expect(await Promise.all(waiting)).toEqual(Array(10).fill(true))
    expect(asked).toHaveLength(1)
  })

  it('outside a command counts by the hour', async () => {
    let now = 0
    const { ask, asked } = asker([false])
    const budget = createWriteBudget({ now: () => now })
    for (const path of paths(WRITE_CAP)) await budget.admit(path, null, { ask })
    now = WRITE_WINDOW_MS - 1
    expect(await budget.admit('Notas/extra.md', null, { ask })).toBe(false)
    expect(asked).toHaveLength(1)
    now = WRITE_WINDOW_MS
    expect(await budget.admit('Notas/extra.md', null, { ask })).toBe(true)
    // A command's run does not share the hour's count.
    for (const path of paths(WRITE_CAP, 200))
      expect(await budget.admit(path, 7, { ask })).toBe(true)
  })

  it('a question the plugin no longer waits for is a "Não"', async () => {
    const ask = () => new Promise<boolean>(() => undefined)
    const budget = createWriteBudget()
    for (const path of paths(WRITE_CAP)) await budget.admit(path, 1, { ask })
    const stop = new AbortController()
    const waiting = budget.admit('Notas/extra.md', 1, { ask, signal: stop.signal })
    stop.abort()
    expect(await waiting).toBe(false)
  })
})
