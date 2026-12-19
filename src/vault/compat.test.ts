import { createHash } from 'node:crypto'
import { appendFile, cp, mkdtemp, readdir, readFile, rm, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { openNodeFolderVault } from '@/platform/node/folder'
import {
  createIndex,
  createMemoryIndexCache,
  openVault,
  readEvents,
  whenIdle,
  type SkippedLine,
  type VaultIndexHandle,
  type IndexQuery,
} from '@/vault'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'
import { DECKS_LIBRARY, DECKS_PACK } from '@/vault/contrib/decks-queries'
import { PROBLEMS_LIST, PROBLEMS_PATTERNS } from '@/vault/contrib/problems-queries'
import { QUESTIONS_BANK } from '@/vault/contrib/questions-queries'
import { READINGS_LIST } from '@/vault/contrib/readings-queries'
import { TASKS_LIST } from '@/vault/contrib/tasks-queries'
import { TRACKS_LIST } from '@/vault/contrib/tracks-queries'

// Compatibility with the vaults of released versions (layer A of the round trip between versions):
// the example vault written by v0.30.0 (testing/compat/v0.30.0/tree, made on the tag's code by
// scripts/compat/make-fixture.test.ts, which says how to make it again) opens with the current
// code, its log reads without skipping a line, every query of the index answers what v0.30.0
// answered (expected.json), and opening, indexing and asking for Saúde dos dados change no byte.
// An answer that differs is a change of behaviour for every vault written by that version: find
// out why before touching expected.json, which only the tag's code writes.
//
// The same vault is opened a second time with `ext` lines (events of modules, which no released
// version writes yet) added to one of its log files, valid and not: the core reads past them, so
// every answer, the profile and the streak among them, stays the one v0.30.0 gave.

interface ExpectedCall {
  method: string
  args: unknown[]
  result: unknown
}

interface Expected {
  appVersion: string
  now: string
  timeZone: string
  mtime: string
  vaultId: string
  files: number
  log: { events: number; byType: Record<string, number> }
  calls: ExpectedCall[]
}

const FIXTURE = fileURLToPath(new URL('./testing/compat/v0.30.0/', import.meta.url))
const expected = JSON.parse(await readFile(join(FIXTURE, 'expected.json'), 'utf8')) as Expected

const fast = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
}

/** An answer as expected.json writes it (see plain() in make-fixture.test.ts). */
function plain(value: unknown): unknown {
  if (value instanceof Map) {
    return { $map: [...value.entries()].map(([key, item]) => [plain(key), plain(item)]) }
  }
  if (value instanceof Set) return { $set: [...value].map(plain) }
  if (value instanceof Date) return { $date: value.toISOString() }
  if (typeof value === 'number' && !Number.isInteger(value)) return Number(value.toPrecision(12))
  if (Array.isArray(value)) return value.map(plain)
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, item]) => item !== undefined,
    )
    return Object.fromEntries(entries.map(([key, item]) => [key, plain(item)]))
  }
  return value
}

async function filesUnder(root: string, dir = ''): Promise<string[]> {
  const found: string[] = []
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    const path = dir === '' ? entry.name : `${dir}/${entry.name}`
    if (entry.isDirectory()) found.push(...(await filesUnder(root, path)))
    else found.push(path)
  }
  return found.sort()
}

/** Every file under `root` with the SHA-256 of its bytes. */
async function hashes(root: string): Promise<Map<string, string>> {
  const result = new Map<string, string>()
  for (const file of await filesUnder(root)) {
    result.set(
      file,
      createHash('sha256')
        .update(await readFile(join(root, file)))
        .digest('hex'),
    )
  }
  return result
}

type FolderVaultFS = Awaited<ReturnType<typeof openNodeFolderVault>>

/** The answer as it reads back from JSON (what expected.json holds). */
function asStored(answer: unknown): unknown {
  const value = plain(answer)
  return value === undefined ? undefined : (JSON.parse(JSON.stringify(value)) as unknown)
}

/**
 * Methods of the index of v0.30.0 that are now queries of a module (B2): asked by the query, with
 * the same arguments, the answer must be the one the method gave.
 */
const MOVED: Readonly<Record<string, IndexQuery<readonly unknown[], unknown>>> = {
  readings: READINGS_LIST,
  tasks: TASKS_LIST,
  problems: PROBLEMS_LIST,
  // A key with arguments of its own is asked here with the arguments the call recorded.
  patterns: PROBLEMS_PATTERNS as unknown as IndexQuery<readonly unknown[], unknown>,
  questions: QUESTIONS_BANK,
  courses: COURSES_LIST,
  tracks: TRACKS_LIST,
  decks: DECKS_LIBRARY as unknown as IndexQuery<readonly unknown[], unknown>,
  deck: DECKS_PACK as unknown as IndexQuery<readonly unknown[], unknown>,
}

/**
 * Questions v0.30.0 answered that no reader asks any more: a lesson's highlighter marks went with
 * the Cursos area (2026-12-19). Their events stay in the log and are still read (see above).
 */
const RETIRED: ReadonlySet<string> = new Set(['marks'])

/** A date, priority or done date of a task, as the app writes it. */
const TASK_FIELD = /(^|\s)@(due|priority|done)\([^()]*\)(?=\s|…|$)/u

/**
 * Search answers as v0.30.0 gave them, but for one change made on purpose (2026-12-13, phase M0,
 * the owner's report that '@due(…)' and '@priority(…)' showed to people): an excerpt shows a task
 * by its words, without its fields. The same notes come, in the same order, with the same scores
 * and title highlights; an excerpt v0.30.0 gave without a task's field is the same excerpt, and
 * one that had a field has none now.
 */
function expectSearch(answer: unknown, result: unknown): void {
  type Hit = { snippet: string; highlights: unknown } & Record<string, unknown>
  const hits = answer as Hit[]
  const was = result as Hit[]
  const rest = (hit: Hit) => {
    const other: Record<string, unknown> = { ...hit }
    delete other['snippet']
    delete other['highlights']
    return other
  }
  expect(hits.map(rest)).toEqual(was.map(rest))
  hits.forEach((hit, at) => {
    const before = was[at]
    if (before === undefined) return
    if (TASK_FIELD.test(before.snippet)) expect(hit.snippet).not.toMatch(TASK_FIELD)
    else
      expect({ snippet: hit.snippet, highlights: hit.highlights }).toEqual({
        snippet: before.snippet,
        highlights: before.highlights,
      })
  })
}

const label = (call: ExpectedCall) =>
  `${call.method}(${call.args.map((arg) => JSON.stringify(arg)).join(', ')})`

/** Lines added to the vault's copy before it is opened, and what reading the log makes of them. */
interface Addition {
  file: string
  lines: string[]
  /** Events among them that the log reads, by type. */
  read: Record<string, number>
  /** Lines among them the log skips (line numbers counted in the whole file). */
  skipped: Omit<SkippedLine, 'path'>[]
}

function describeVault(title: string, addition: Addition | null) {
  describe(title, () => {
    const zone = process.env['TZ']
    let dir = ''
    let root = ''
    let before = new Map<string, string>()
    let fs: FolderVaultFS | null = null
    let index: VaultIndexHandle | null = null

    beforeAll(async () => {
      // The clock and the zone the answers were taken at (some answers read the clock).
      process.env['TZ'] = expected.timeZone
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(expected.now))
      dir = await mkdtemp(join(tmpdir(), 'iztu-compat-'))
      root = join(dir, 'tree')
      await cp(join(FIXTURE, 'tree'), root, { recursive: true })
      if (addition !== null) {
        await appendFile(
          join(root, addition.file),
          addition.lines.map((line) => `${line}\n`).join(''),
        )
      }
      // Git keeps no change times; the answers carry the one every file had.
      const mtime = new Date(expected.mtime)
      for (const file of await filesUnder(root)) await utimes(join(root, file), mtime, mtime)
      before = await hashes(root)
      fs = await openNodeFolderVault(root)
    })

    afterAll(async () => {
      index?.dispose()
      fs?.retire()
      vi.useRealTimers()
      if (zone === undefined) delete process.env['TZ']
      else process.env['TZ'] = zone
      if (dir !== '') await rm(dir, { recursive: true, force: true })
    })

    const open = (): FolderVaultFS => {
      if (fs === null) throw new Error('the vault was not opened')
      return fs
    }

    it('holds every file it was written with', () => {
      expect(before.size).toBe(expected.files)
    })

    it('opens', async () => {
      const result = await openVault(open())
      expect(result.status).toBe('ok')
      if (result.status === 'ok') expect(result.vault.info.vaultId).toBe(expected.vaultId)
    })

    it('reads every line of its log', async () => {
      const log = await readEvents(open())
      expect(log.skipped).toEqual(
        (addition?.skipped ?? []).map((skip) => ({ path: addition?.file, ...skip })),
      )
      const byType: Record<string, number> = {}
      for (const event of log.events) byType[event.type] = (byType[event.type] ?? 0) + 1
      const added = Object.values(addition?.read ?? {}).reduce((sum, count) => sum + count, 0)
      expect({ events: log.events.length, byType }).toEqual({
        events: expected.log.events + added,
        byType: { ...expected.log.byType, ...addition?.read },
      })
    })

    describe('the index answers as v0.30.0 did', () => {
      beforeAll(async () => {
        index = createIndex(open(), expected.vaultId, createMemoryIndexCache(), fast)
        await whenIdle(index)
      })

      const asked = expected.calls.filter((call) => !RETIRED.has(call.method))
      it.each(asked.map((call) => [label(call), call] as const))('%s', async (_, call) => {
        if (index === null) throw new Error('the index was not made')
        const query = Object.hasOwn(MOVED, call.method) ? MOVED[call.method] : undefined
        const methods = index as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>
        const method = methods[call.method]
        if (query === undefined && method === undefined) {
          throw new Error(`the index has no method ${call.method}`)
        }
        const answer =
          query !== undefined
            ? await index.contribution(query, ...call.args)
            : await method?.apply(index, call.args)
        if (call.method === 'search') expectSearch(asStored(answer), call.result)
        else expect(asStored(answer)).toEqual(call.result)
      })
    })

    it('changes no byte after opening, indexing and asking for Saúde dos dados', async () => {
      expect(index).not.toBeNull()
      await index?.health()
      index?.dispose()
      index = null
      open().retire()
      fs = null
      expect(await hashes(root)).toEqual(before)
    })
  })
}

describeVault(`a vault written by v${expected.appVersion}`, null)

const EXT_FILE = '.studydom/log/compat/2026-12.jsonl'
/** Lines already in EXT_FILE. */
const EXT_FILE_LINES = 18

function extLine(id: string, at: string, kind: unknown, data?: unknown): string {
  return JSON.stringify({ v: 1, id, at, device: 'compat', type: 'ext', kind, data })
}

describeVault(`a vault written by v${expected.appVersion}, with ext lines in its log`, {
  file: EXT_FILE,
  lines: [
    // Today and on a day with no study: if the core counted them, the streak and the profile move.
    extLine('01M9RDA9G8Q562VC0M9RRX9H60', '2026-12-10T14:00:00.000Z', 'leituras.lida', {
      item: 'a',
      nota: 5,
    }),
    extLine('01KJ0000008Q562VC0M9RRX9H6', '2026-03-01T12:00:00.000Z', 'plugin-x.evento', [1, 'b']),
    // Shaped like a passed attempt of a problem of the vault: still a module's, not an attempt.
    extLine('01M9RDA9G8Q562VC0M9RRX9H61', '2026-12-10T14:01:00.000Z', 'problems.attempt', {
      problem: '01KE70EHG0QVXZ16JBET8AREC6',
      solution: 'solucao.js',
      lang: 'js',
      passed: 4,
      total: 4,
      durationMs: 1000,
    }),
    // The id of a mark of this file, and earlier: it hides nothing.
    extLine('01M91KPXF07X6JD1NMRD9JHYTN', '2026-12-01T00:00:00.000Z', 'marks.nota', null),
    // Not events: a kind without a name, data above 8 KiB, no data.
    extLine('01M9RDA9G8Q562VC0M9RRX9H62', '2026-12-10T14:02:00.000Z', 'attempt', {}),
    extLine('01M9RDA9G8Q562VC0M9RRX9H63', '2026-12-10T14:03:00.000Z', 'leituras.lida', {
      text: 'x'.repeat(9000),
    }),
    extLine('01M9RDA9G8Q562VC0M9RRX9H64', '2026-12-10T14:04:00.000Z', 'leituras.lida'),
  ],
  read: { ext: 4 },
  skipped: [5, 6, 7].map((line) => ({ line: EXT_FILE_LINES + line, reason: 'shape' })),
})
