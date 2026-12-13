import { describe, expect, it } from 'vitest'
import { APP_MODULES } from '@/app/modules'
import { resultSchemas } from './index-protocol'

// The worker's answers are checked for shape before the page uses them: an answer the schema does
// not know is refused, and the page acts as if the worker had failed.

describe('the catalog answer', () => {
  it('takes every kind the app’s modules list, and a kind of a module the page does not know', () => {
    const kinds = APP_MODULES.flatMap((module) => Object.keys(module.catalog ?? {}))
    expect(kinds).toHaveLength(6)
    for (const kind of [...kinds, 'sonda-item']) {
      const answer = [{ kind, path: 'x/y.md', title: 'Y', dir: 'x', anything: [1] }]
      expect(resultSchemas.catalog.safeParse(answer).success, kind).toBe(true)
    }
  })

  it('refuses a kind that is no module’s name, and an entry without its path or its title', () => {
    for (const entry of [
      { kind: 'Tempo bom', path: 'x.md', title: 'X' },
      { kind: '', path: 'x.md', title: 'X' },
      { kind: 'problem', title: 'X' },
      { kind: 'problem', path: 'x.md' },
    ]) {
      expect(resultSchemas.catalog.safeParse([entry]).success, JSON.stringify(entry)).toBe(false)
    }
  })
})
