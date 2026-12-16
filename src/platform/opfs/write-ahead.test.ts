import { describe, expect, it } from 'vitest'
import type { LocalStore } from '@/platform/types'
import { JOURNAL_LIMIT, withWriteAhead, type Journal } from './write-ahead'

// A change to what the device keeps is noted at once in a synchronous journal and the note goes
// when the device's store has it: a page that goes away before that (a reload right after a click)
// loses nothing, since the next page reads the note first.

const PREFIX = 'teste-local:pending:'

/** localStorage as a map; `full` makes it refuse every write, as a full one does. */
function journal(full = false): Journal & { entries: Map<string, string> } {
  const entries = new Map<string, string>()
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem(key, value) {
      if (full) throw new DOMException('full', 'QuotaExceededError')
      entries.set(key, value)
    },
    removeItem(key) {
      entries.delete(key)
    },
  }
}

/** The device's store as a map; with `stall`, a write never ends (the page went away first). */
function store(options: { stall?: boolean; fail?: boolean } = {}) {
  const values = new Map<string, unknown>()
  const local: LocalStore = {
    get: (key) => Promise.resolve(values.get(key) as never),
    set(key, value) {
      if (options.stall === true) return new Promise(() => undefined)
      if (options.fail === true) return Promise.reject(new Error('io'))
      values.set(key, structuredClone(value))
      return Promise.resolve()
    },
    delete(key) {
      if (options.stall === true) return new Promise(() => undefined)
      values.delete(key)
      return Promise.resolve()
    },
  }
  return { local, values }
}

describe('a change to the device’s store, noted ahead', () => {
  it('is read back by the next page when the page asking for it went away first', async () => {
    const notes = journal()
    const gone = withWriteAhead(store({ stall: true }).local, notes, PREFIX)
    void gone.set('courses-list', { filter: 'new', sort: 'name' })

    const device = store()
    const next = withWriteAhead(device.local, notes, PREFIX)
    expect(await next.get('courses-list')).toEqual({ filter: 'new', sort: 'name' })
    // The next page stores it, and the note goes.
    await expect
      .poll(() => device.values.get('courses-list'))
      .toEqual({
        filter: 'new',
        sort: 'name',
      })
    await expect.poll(() => notes.entries.size).toBe(0)
  })

  it('reads a deletion that did not reach the store as nothing kept', async () => {
    const notes = journal()
    const device = store()
    device.values.set('k', 1)
    void withWriteAhead(store({ stall: true }).local, notes, PREFIX).delete('k')

    expect(await withWriteAhead(device.local, notes, PREFIX).get('k')).toBeUndefined()
    await expect.poll(() => device.values.has('k')).toBe(false)
  })

  it('leaves no note once the store has the change, and reads the store then', async () => {
    const notes = journal()
    const device = store()
    const local = withWriteAhead(device.local, notes, PREFIX)

    await local.set('a', [1, 'dois', { três: true, nada: null }])
    await local.delete('b')

    expect(notes.entries.size).toBe(0)
    expect(await local.get('a')).toEqual([1, 'dois', { três: true, nada: null }])
  })

  it('leaves no note when the store refuses the change: it was not kept, as before', async () => {
    const notes = journal()
    const local = withWriteAhead(store({ fail: true }).local, notes, PREFIX)

    await expect(local.set('a', 1)).rejects.toThrow('io')
    expect(notes.entries.size).toBe(0)
  })

  it('keeps a later change’s note when an earlier one ends (two tabs)', async () => {
    const notes = journal()
    let finish: () => void = () => undefined
    const slow: LocalStore = {
      ...store().local,
      set: () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    }
    const first = withWriteAhead(slow, notes, PREFIX).set('k', 'antes')
    void withWriteAhead(store({ stall: true }).local, notes, PREFIX).set('k', 'depois')
    finish()
    await first

    expect(await withWriteAhead(store().local, notes, PREFIX).get('k')).toBe('depois')
  })

  it('notes nothing it could not give back as it is, and forgets an older note of the key', async () => {
    const notes = journal()
    void withWriteAhead(store({ stall: true }).local, notes, PREFIX).set('k', 'velho')
    const device = store()
    const local = withWriteAhead(device.local, notes, PREFIX)

    for (const value of [new Date(0), new Map([[1, 2]]), [undefined], Number.NaN]) {
      await local.set('k', value)
      expect(notes.entries.size).toBe(0)
    }
    await local.set('k', 'x'.repeat(JOURNAL_LIMIT))
    expect(notes.entries.size).toBe(0)
    expect(device.values.get('k')).toBe('x'.repeat(JOURNAL_LIMIT))
  })

  it('still stores the change when the journal refuses it (full)', async () => {
    const device = store()
    const local = withWriteAhead(device.local, journal(true), PREFIX)

    await local.set('k', { a: 1 })
    expect(device.values.get('k')).toEqual({ a: 1 })
  })

  it('ignores a note it cannot read, and the notes of another store', async () => {
    const notes = journal()
    notes.entries.set(`${PREFIX}k`, '{não é json')
    notes.entries.set('outro-local:pending:j', JSON.stringify({ s: '1', v: 9 }))
    const device = store()
    device.values.set('k', 'guardado')
    device.values.set('j', 'guardado')
    const local = withWriteAhead(device.local, notes, PREFIX)

    expect(await local.get('k')).toBe('guardado')
    expect(await local.get('j')).toBe('guardado')
  })

  it('is the store itself without a journal (no localStorage)', () => {
    const device = store()
    expect(withWriteAhead(device.local, null, PREFIX)).toBe(device.local)
  })
})
