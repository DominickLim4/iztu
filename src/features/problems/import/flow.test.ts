import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { VaultFsError, type VaultFS } from '@/platform/types'
import { formatBundle } from '@/vault'
import {
  createImportFlow,
  fileCounts,
  isNothingNew,
  problemOf,
  textInput,
  type ImportFlowState,
} from './flow'

// The import flow of Problemas over the real package reader and importer, on an in-memory vault:
// each outcome of the report, a reply cut off, a broken package, a course (no longer imported), a
// storage failure, and checks that supersede each other.

const DIR = 'problems/soma'

function problem(title = 'Soma'): string {
  return ['---', 'type: problem', `title: ${title}`, '---', 'Some os números.', ''].join('\n')
}

const tests = '{"v":1,"entry":"soma","cases":[{"id":"a","args":[[1,2]],"expected":3}]}'

function problemPackage(title = 'Soma'): string {
  return formatBundle([
    { path: `${DIR}/problem.md`, text: problem(title) },
    { path: `${DIR}/tests.json`, text: tests },
    { path: `${DIR}/solutions/solucao.py`, text: 'def soma(xs):\n    return sum(xs)\n' },
  ])
}

function settled(flow: ReturnType<typeof createImportFlow>): ImportFlowState {
  return flow.getState()
}

async function checked(fs: VaultFS, text: string) {
  const flow = createImportFlow(fs)
  await flow.check(textInput(text))
  return flow
}

/** `base` with one call replaced. */
function withCall(base: VaultFS, change: Partial<VaultFS>): VaultFS {
  return {
    list: (...args) => base.list(...args),
    stat: (...args) => base.stat(...args),
    readText: (...args) => base.readText(...args),
    readBytes: (...args) => base.readBytes(...args),
    write: (...args) => base.write(...args),
    rename: (...args) => base.rename(...args),
    remove: (...args) => base.remove(...args),
    watch: (...args) => base.watch(...args),
    ...change,
  }
}

describe('the import flow of Problemas', () => {
  it('starts empty, and blank text is nothing to check', async () => {
    const flow = createImportFlow(createMemoryVaultFS())
    expect(flow.getState()).toEqual({ phase: 'empty' })
    expect(textInput('  \n ')).toBeNull()
    await flow.check(textInput('   '))
    expect(flow.getState()).toEqual({ phase: 'empty' })
  })

  it('shows what a new problem would create, writes nothing until asked, then imports it', async () => {
    const fs = createMemoryVaultFS()
    const flow = await checked(fs, problemPackage())
    const ready = settled(flow)
    expect(ready.phase).toBe('ready')
    if (ready.phase !== 'ready') return
    expect(ready.nothingNew).toBe(false)
    expect(ready.groups.map((group) => [group.kind, group.to, group.outcome])).toEqual([
      ['problem', DIR, 'created'],
    ])
    expect(await fs.stat(`${DIR}/problem.md`)).toBeNull()

    const seen: string[] = []
    flow.subscribe(() => seen.push(flow.getState().phase))
    await flow.run()
    expect(seen).toEqual(['importing', 'imported'])
    const done = settled(flow)
    expect(done.phase).toBe('imported')
    if (done.phase !== 'imported') return
    expect(done.failed).toBeUndefined()
    expect(fileCounts(done.groups)).toEqual({ created: 3, skipped: 0, beside: 0 })
    expect(problemOf(done.groups)).toBe(DIR)
    expect(done.ids.map((change) => change.reason)).toContain('missing')
    expect((await fs.readText(`${DIR}/problem.md`)).text).toMatch(/^id: /m)
  })

  it('reports the same reply pasted again as already there, and does not import it', async () => {
    const fs = createMemoryVaultFS()
    const first = await checked(fs, problemPackage())
    await first.run()
    const again = await checked(fs, problemPackage())
    const state = settled(again)
    expect(state).toMatchObject({ phase: 'ready', nothingNew: true })
    if (state.phase === 'ready') expect(isNothingNew(state.groups)).toBe(true)
    const before = await fs.list('', { recursive: true })
    await again.run()
    expect(settled(again).phase).toBe('ready')
    expect(await fs.list('', { recursive: true })).toEqual(before)
  })

  it('puts a different problem with the same folder beside the existing one', async () => {
    const fs = createMemoryVaultFS()
    const first = await checked(fs, problemPackage())
    await first.run()
    const flow = await checked(fs, problemPackage('Outra soma'))
    expect(settled(flow)).toMatchObject({ phase: 'ready' })
    await flow.run()
    const done = settled(flow)
    expect(done.phase).toBe('imported')
    if (done.phase !== 'imported') return
    expect(done.groups.map((group) => [group.outcome, group.to])).toEqual([
      ['beside', 'problems/soma 2'],
    ])
    expect(problemOf(done.groups)).toBe('problems/soma 2')
  })

  it('refuses a course, saying so, and writes nothing', async () => {
    const fs = createMemoryVaultFS()
    const withCourse = formatBundle([
      { path: `${DIR}/problem.md`, text: problem() },
      { path: `${DIR}/tests.json`, text: tests },
      { path: 'courses/grafos/course.md', text: '---\ntype: course\ntitle: Grafos\n---\n' },
    ])
    const flow = await checked(fs, withCourse)
    const state = settled(flow)
    expect(state.phase).toBe('invalid')
    if (state.phase !== 'invalid') return
    expect(state.problems).toEqual([
      expect.objectContaining({ code: 'course', path: 'courses/grafos' }),
    ])
    await flow.run()
    expect(await fs.list('', { recursive: true })).toEqual([])
  })

  it('refuses a reply that was cut off, and a file outside problems/, writing nothing', async () => {
    const fs = createMemoryVaultFS()
    const cut = await checked(fs, problemPackage().replace('=== fim ===\n', ''))
    const state = settled(cut)
    expect(state.phase).toBe('invalid')
    if (state.phase === 'invalid') {
      expect(state.problems.map((item) => item.code)).toContain('truncated')
    }
    const outside = await checked(
      fs,
      formatBundle([{ path: 'notes/fora.md', text: 'Fora de problems/.' }]),
    )
    expect(settled(outside)).toMatchObject({
      phase: 'invalid',
      problems: [expect.objectContaining({ code: 'path', path: 'notes/fora.md' })],
    })
    await cut.run()
    await outside.run()
    expect(problemOf([])).toBeNull()
    expect(await fs.list('', { recursive: true })).toEqual([])
  })

  it('reports storage that fails while checking or importing', async () => {
    const base = createMemoryVaultFS()
    const failing = withCall(base, {
      list: () => Promise.reject(new VaultFsError('unavailable', '')),
    })
    expect(settled(await checked(failing, problemPackage()))).toMatchObject({
      phase: 'error',
      during: 'check',
    })

    let fail = false
    const flaky = withCall(base, {
      list: (...args) => (fail ? Promise.reject(new Error('gone')) : base.list(...args)),
    })
    const later = await checked(flaky, problemPackage())
    fail = true
    await later.run()
    expect(settled(later)).toMatchObject({ phase: 'error', during: 'import', message: 'gone' })
  })

  it('reports a write that fails part of the way with what was written', async () => {
    const base = createMemoryVaultFS()
    const partial = withCall(base, {
      write: (path, data, opts) =>
        path.endsWith('tests.json')
          ? Promise.reject(new VaultFsError('quota', path))
          : base.write(path, data, opts),
    })
    const flow = await checked(partial, problemPackage())
    await flow.run()
    const state = settled(flow)
    expect(state.phase).toBe('imported')
    if (state.phase !== 'imported') return
    expect(state.failed?.path).toBe(`${DIR}/tests.json`)
  })

  it('keeps only the latest check when they overlap', async () => {
    const fs = createMemoryVaultFS()
    const flow = createImportFlow(fs)
    const first = flow.check(textInput(problemPackage().replace('=== fim ===\n', '')))
    const second = flow.check(textInput(problemPackage()))
    await Promise.all([first, second])
    expect(flow.getState().phase).toBe('ready')
    await flow.check(null)
    expect(flow.getState()).toEqual({ phase: 'empty' })
  })
})
