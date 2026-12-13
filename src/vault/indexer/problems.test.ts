import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS, VaultPath } from '@/platform/types'
import { newAttemptEvent, type AttemptEvent } from '@/vault/log/events'
import { LOG_DIR, appendEvent } from '@/vault/log/log'
import { createProblem } from '@/vault/problems'
import { countReads, fullSnapshot, readOnly } from '@/vault/testing/index-helpers'
import { PROBLEMS_LIST, PROBLEMS_PATTERNS } from '@/vault/contrib/problems-queries'
import { createIndex, whenIdle, type IndexOptions } from './core'
import { createMemoryIndexCache } from './memory-cache'
import { INDEX_VERSION } from './record'
import type { IndexCache, IndexEvent, StoredIndex, VaultIndexHandle } from './types'

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const ID_A = '01JE5Z1AXRQ2N4V6B8D0F2H4KA'
const ID_B = '01JE5Z1AXRQ2N4V6B8D0F2H4KB'
const DEVICE = 'mac-a1'
const fast: IndexOptions = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
}

const open: VaultIndexHandle[] = []
afterEach(() => {
  for (const index of open.splice(0)) index.dispose()
})

async function start(fs: VaultFS, cache: IndexCache = createMemoryIndexCache()) {
  const index = createIndex(fs, VAULT_ID, cache, fast)
  open.push(index)
  await whenIdle(index)
  return index
}

let clock = Date.UTC(2026, 11, 1, 10, 0)
function attempt(problem: string, passed: number, total: number, device = DEVICE): AttemptEvent {
  clock += 60_000
  return newAttemptEvent(
    { problem, solution: 'solucao.py', lang: 'py', passed, total, durationMs: 1000 },
    device,
    new Date(clock),
  )
}

function line(event: AttemptEvent): string {
  return `${JSON.stringify(event)}\n`
}

async function linesOf(fs: VaultFS, path: VaultPath): Promise<{ id: string }[]> {
  const text = (await fs.readText(path)).text
  return text
    .split('\n')
    .filter((value) => value !== '')
    .map((value) => JSON.parse(value) as { id: string })
}

const problemText = (id: string, ...fields: string[]) =>
  ['---', 'type: problem', `id: ${id}`, ...fields, '---', '## Enunciado', ''].join('\n')

async function sample(): Promise<{ fs: VaultFS; events: AttemptEvent[] }> {
  const fs = createMemoryVaultFS()
  await fs.write(
    'problems/Two Sum/problem.md',
    problemText(
      ID_A,
      'title: Two Sum',
      'difficulty: easy',
      'topics: [arrays, hash]',
      'patterns: [complemento]',
      'source: https://leetcode.com/problems/two-sum/',
    ),
  )
  await fs.write('problems/Two Sum/tests.json', '{"v":1,"entry":"twoSum","cases":[]}')
  await fs.write('problems/Two Sum/solutions/solucao.py', 'def twoSum(): pass\n')
  await fs.write('problems/Two Sum/solutions/otima.ts', 'function twoSum() {}\n')
  await fs.write('problems/Two Sum/solutions/notas.md', 'não é solução\n')
  await fs.write('problems/Heap/problem.md', problemText(ID_B, 'title: Heap'))
  await fs.write('problems/Vazio/problem.md', problemText('01JE5Z1AXRQ2N4V6B8D0F2H4KC'))
  await fs.write('problems/Quebrado/problem.md', '---\ntitle: [aberto\n---\nTexto sobre heaps.\n')
  await fs.write('problems/Binário/problem.md', Uint8Array.of(0xc3, 0x28))
  await fs.write('problems/solto.md', problemText('01JE5Z1AXRQ2N4V6B8D0F2H4KD'))
  await fs.write('notes/problem.md', problemText('01JE5Z1AXRQ2N4V6B8D0F2H4KE'))
  const events = [
    attempt(ID_A, 1, 3),
    attempt(ID_A, 3, 3, 'win-b2'),
    attempt(ID_A, 2, 3),
    attempt(ID_B, 0, 4),
    attempt(ID_B, 0, 0),
  ]
  const [a1, a2, a3, b1, b2] = events as [
    AttemptEvent,
    AttemptEvent,
    AttemptEvent,
    AttemptEvent,
    AttemptEvent,
  ]
  await fs.write(`${LOG_DIR}/${DEVICE}/2026-12.jsonl`, line(a1) + line(a3) + line(b1) + 'lixo\n')
  // A conflict copy repeating two events, and another device's file.
  await fs.write(`${LOG_DIR}/${DEVICE}/2026-12 (1).jsonl`, line(a1) + line(b1) + line(b2))
  await fs.write(`${LOG_DIR}/win-b2/2026-12.jsonl`, line(a2))
  return { fs, events }
}

describe('index: problems', () => {
  it('lists every problem with its metadata, solutions and status from the log', async () => {
    const { fs, events } = await sample()
    const index = await start(fs)

    const problems = await index.contribution(PROBLEMS_LIST)

    expect(problems.map((problem) => problem.path)).toEqual([
      'problems/Binário/problem.md',
      'problems/Heap/problem.md',
      'problems/Quebrado/problem.md',
      'problems/Two Sum/problem.md',
      'problems/Vazio/problem.md',
    ])
    const [binary, heap, broken, twoSum, empty] = problems
    expect(twoSum).toEqual({
      path: 'problems/Two Sum/problem.md',
      dir: 'problems/Two Sum',
      id: ID_A,
      title: 'Two Sum',
      difficulty: 'easy',
      topics: ['arrays', 'hash'],
      patterns: ['complemento'],
      source: 'https://leetcode.com/problems/two-sum/',
      solutions: [
        { path: 'problems/Two Sum/solutions/otima.ts', name: 'otima.ts', lang: 'ts' },
        { path: 'problems/Two Sum/solutions/solucao.py', name: 'solucao.py', lang: 'py' },
      ],
      size: expect.any(Number) as number,
      mtime: expect.any(Number) as number,
      issues: [],
      status: 'solved',
      attempts: 3,
      lastAttemptAt: events[2]?.at,
      best: { passed: 3, total: 3, at: events[1]?.at },
    })
    expect(heap).toMatchObject({
      title: 'Heap',
      status: 'attempted',
      attempts: 2,
      lastAttemptAt: events[4]?.at,
      best: { passed: 0, total: 0 },
      solutions: [],
    })
    expect(empty).toMatchObject({ title: 'Vazio', status: 'untried', attempts: 0, issues: [] })
    expect(empty).not.toHaveProperty('best')
    // Q5: broken files are listed with what could be read and why the rest could not.
    expect(broken).toMatchObject({
      title: 'Quebrado',
      status: 'untried',
      issues: [{ field: 'frontmatter' }],
    })
    expect(broken).not.toHaveProperty('id')
    expect(binary).toMatchObject({ title: 'Binário', issues: [{ field: 'file' }] })
  })

  it('keeps the log out of the tree, the notes and the search', async () => {
    const { fs } = await sample()
    const index = await start(fs)
    expect((await index.tree()).some((entry) => entry.path.startsWith('.studydom'))).toBe(false)
    expect((await index.notes()).some((note) => note.path.startsWith('.studydom'))).toBe(false)
    expect(await index.search('attempt')).toEqual([])
    expect(await index.search('durationMs')).toEqual([])
  })

  it('reads only the log file that changed when an attempt is appended, and reports that problem', async () => {
    const { fs } = await sample()
    const counted = countReads(fs)
    const index = await start(counted.fs)
    const events: IndexEvent[] = []
    index.subscribe((event) => events.push(event))
    counted.reads.length = 0

    const result = await appendEvent(fs, DEVICE, attempt(ID_B, 4, 4))
    await whenIdle(index)

    expect(result.status).toBe('appended')
    expect(counted.reads).toEqual([`${LOG_DIR}/${DEVICE}/2026-12.jsonl`])
    expect(events.flatMap((event) => event.changed)).toEqual(['problems/Heap/problem.md'])
    expect(await index.contribution(PROBLEMS_LIST)).toEqual(
      await fullSnapshot(await start(fs)).then((s) => s.problems),
    )
    expect(
      (await index.contribution(PROBLEMS_LIST)).find((problem) => problem.id === ID_B),
    ).toMatchObject({
      status: 'solved',
      attempts: 3,
    })
  })

  it('reports no problem when a log change does not change any status', async () => {
    const { fs } = await sample()
    const index = await start(fs)
    const events: IndexEvent[] = []
    index.subscribe((event) => events.push(event))

    await fs.write(`${LOG_DIR}/${DEVICE}/2026-11.jsonl`, 'linha ruim\n')
    await whenIdle(index)

    expect(events.flatMap((event) => event.changed)).toEqual([])
  })

  it('follows a log file removed, and the whole log folder removed', async () => {
    const { fs } = await sample()
    const index = await start(fs)
    await fs.remove(`${LOG_DIR}/win-b2`)
    await whenIdle(index)
    expect(
      (await index.contribution(PROBLEMS_LIST)).find((problem) => problem.id === ID_A),
    ).toMatchObject({
      status: 'attempted',
      attempts: 2,
    })
    await fs.remove('.studydom')
    await whenIdle(index)
    expect(
      (await index.contribution(PROBLEMS_LIST)).every((problem) => problem.status === 'untried'),
    ).toBe(true)
  })

  it('reports a problem whose solutions changed, and lists them', async () => {
    const { fs } = await sample()
    const index = await start(fs)
    const events: IndexEvent[] = []
    index.subscribe((event) => events.push(event))

    await fs.write('problems/Heap/solutions/heap.js', 'function f() {}\n')
    await whenIdle(index)

    expect(events.flatMap((event) => event.changed)).toEqual([
      'problems/Heap/problem.md',
      'problems/Heap/solutions',
      'problems/Heap/solutions/heap.js',
    ])
    expect(
      (await index.contribution(PROBLEMS_LIST)).find((problem) => problem.id === ID_B)?.solutions,
    ).toEqual([{ path: 'problems/Heap/solutions/heap.js', name: 'heap.js', lang: 'js' }])
  })

  it('lists a problem created by createProblem', async () => {
    const fs = createMemoryVaultFS()
    const index = await start(fs)
    const created = await createProblem(fs, { title: 'Novo', difficulty: 'hard' })
    await whenIdle(index)
    expect(await index.contribution(PROBLEMS_LIST)).toMatchObject([
      { path: created.path, id: created.id, title: 'Novo', difficulty: 'hard', issues: [] },
    ])
  })

  it('reads no file on a warm start, and answers the same', async () => {
    const { fs } = await sample()
    const cache = createMemoryIndexCache()
    const first = await start(fs, cache)
    const expected = await fullSnapshot(first)
    first.dispose()

    const counted = countReads(fs)
    const warm = await start(counted.fs, cache)

    // Only the note that could not be read: such notes are tried again at every open.
    expect(counted.reads).toEqual(['problems/Binário/problem.md'])
    expect(await fullSnapshot(warm)).toEqual(expected)
  })

  it('reads a log file that changed while the index was off', async () => {
    const { fs } = await sample()
    const cache = createMemoryIndexCache()
    ;(await start(fs, cache)).dispose()
    await appendEvent(fs, 'win-b2', attempt(ID_B, 4, 4, 'win-b2'))

    const counted = countReads(fs)
    const warm = await start(counted.fs, cache)

    expect(counted.reads).toEqual([
      'problems/Binário/problem.md',
      `${LOG_DIR}/win-b2/2026-12.jsonl`,
    ])
    expect(
      (await warm.contribution(PROBLEMS_LIST)).find((problem) => problem.id === ID_B)?.status,
    ).toBe('solved')
  })

  it('discards the whole cache when a cached log file is not what this version writes', async () => {
    const { fs } = await sample()
    const cache = createMemoryIndexCache()
    ;(await start(fs, cache)).dispose()
    const stored = await cache.load(VAULT_ID)
    if (stored === null) throw new Error('nothing cached')
    expect(stored.version).toBe(INDEX_VERSION)
    const logs = stored.logs as Record<string, { events: unknown[] }>
    const path: VaultPath = `${LOG_DIR}/win-b2/2026-12.jsonl`
    const corrupt: unknown[] = [
      { ...stored, logs: { ...logs, [path]: { ...logs[path], events: [{ v: 1 }] } } },
      { ...stored, logs: { ...logs, [path]: { size: -1, mtime: 0, events: [] } } },
      { ...stored, logs: { ...logs, [path]: 'x' } },
      { ...stored, logs: [] },
    ]
    for (const value of corrupt) {
      await cache.save(VAULT_ID, value as StoredIndex)
      const counted = countReads(fs)
      const index = await start(counted.fs, cache)
      expect(counted.reads.length).toBeGreaterThan(5)
      expect((await index.contribution(PROBLEMS_LIST)).find((p) => p.id === ID_A)?.attempts).toBe(3)
      index.dispose()
    }
  })

  it('reads again a log cached by version 17, which left its ext lines out, and counts none', async () => {
    const { fs } = await sample()
    const plain = await (await start(fs)).contribution(PROBLEMS_LIST)
    const path: VaultPath = `${LOG_DIR}/win-b2/2026-12.jsonl`
    // A module's event, its data shaped like a passed attempt, and one with an attempt's id.
    const ext = {
      v: 1,
      id: '01JE5Z1AXRQ2N4V6B8D0F2H4KF',
      at: '2026-12-01T09:00:00.000Z',
      device: 'win-b2',
      type: 'ext',
      kind: 'problems.attempt',
      data: { problem: ID_B, solution: 'solucao.py', lang: 'py', passed: 4, total: 4 },
    }
    const twin = { ...ext, id: (await linesOf(fs, path))[0]?.id, kind: 'leituras.lida', data: 1 }
    await fs.write(
      path,
      `${(await fs.readText(path)).text}${JSON.stringify(ext)}\n${JSON.stringify(twin)}\n`,
    )
    const cache = createMemoryIndexCache()

    expect(await (await start(fs, cache)).contribution(PROBLEMS_LIST)).toEqual(plain)
    const stored = await cache.load(VAULT_ID)
    if (stored === null) throw new Error('nothing cached')
    const logs = stored.logs as Record<string, { events: { type: string }[] }>
    const cached = logs[path]
    if (cached === undefined) throw new Error('the log file was not cached')
    // Kept for modules (architecture-b2b §3.3), so a later version need not read the file again.
    expect(cached.events.filter((event) => event.type === 'ext')).toEqual([ext, twin])

    // What version 17 cached for the same file: the same stat, without the lines it skipped.
    const old = cached.events.filter((event) => event.type !== 'ext')
    await cache.save(VAULT_ID, {
      ...stored,
      version: 17,
      logs: { ...logs, [path]: { ...cached, events: old } },
    })
    const counted = countReads(fs)
    const warm = await start(counted.fs, cache)

    expect(counted.reads).toContain(path)
    expect(await warm.contribution(PROBLEMS_LIST)).toEqual(plain)
    const again = (await cache.load(VAULT_ID))?.logs as Record<string, { events: unknown[] }>
    expect(again[path]?.events).toEqual(cached.events)
  })

  it('never writes to the vault while reading the log', async () => {
    const { fs } = await sample()
    const guarded = readOnly(fs)
    const index = await start(guarded.fs)
    await appendEvent(fs, DEVICE, attempt(ID_A, 0, 1))
    await whenIdle(index)
    await index.contribution(PROBLEMS_LIST)
    await index.rebuild()
    expect(guarded.attempts).toEqual([])
  })
})

describe('index: weak points by pattern', () => {
  it('reports each pattern of the problems from the merged log of every device', async () => {
    const { fs } = await sample()
    await fs.write(
      'problems/Heap/problem.md',
      problemText(ID_B, 'title: Heap', 'patterns: [Complemento, heap]'),
    )
    const index = await start(fs)
    const report = await index.contribution(PROBLEMS_PATTERNS, '2026-12-03T12:00:00.000Z', 'UTC')
    expect(report.tried).toBe(2)
    expect(report.ready).toBe(false)
    expect(
      report.patterns.map((item) => [item.label, item.problems, item.tried, item.solved]),
    ).toEqual([
      ['heap', 1, 1, 0],
      ['Complemento', 2, 2, 1],
    ])
    const complemento = report.patterns[1]
    // Two Sum: 1 of 3, then 3 of 3 on the other device (one second each); Heap: never solved.
    expect(complemento).toMatchObject({
      firstTry: { solved: 0, tried: 2 },
      medianSolveMs: 2000,
      daysSincePractice: 2,
      practice: { title: 'Heap', reason: 'unsolved' },
    })
  })

  it('refuses a time that is not one, and fails only that call', async () => {
    const { fs } = await sample()
    const index = await start(fs)
    await expect(index.contribution(PROBLEMS_PATTERNS, 'ontem', 'UTC')).rejects.toThrow(TypeError)
    await expect(
      index.contribution(PROBLEMS_PATTERNS, '2026-12-03T12:00:00.000Z', ''),
    ).rejects.toThrow(TypeError)
    expect((await index.contribution(PROBLEMS_PATTERNS, '2026-12-03T12:00:00.000Z')).tried).toBe(1)
  })
})
