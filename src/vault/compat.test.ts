import { createHash } from 'node:crypto'
import { cp, mkdtemp, readdir, readFile, rm, utimes } from 'node:fs/promises'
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
  type VaultIndexHandle,
} from '@/vault'

// Compatibility with the vaults of released versions (layer A of the round trip between versions):
// the example vault written by v0.30.0 (testing/compat/v0.30.0/tree, made on the tag's code by
// scripts/compat/make-fixture.test.ts, which says how to make it again) opens with the current
// code, its log reads without skipping a line, every query of the index answers what v0.30.0
// answered (expected.json), and opening, indexing and asking for Saúde dos dados change no byte.
// An answer that differs is a change of behaviour for every vault written by that version: find
// out why before touching expected.json, which only the tag's code writes.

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

const label = (call: ExpectedCall) =>
  `${call.method}(${call.args.map((arg) => JSON.stringify(arg)).join(', ')})`

describe(`a vault written by v${expected.appVersion}`, () => {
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
    expect(log.skipped).toEqual([])
    const byType: Record<string, number> = {}
    for (const event of log.events) byType[event.type] = (byType[event.type] ?? 0) + 1
    expect({ events: log.events.length, byType }).toEqual(expected.log)
  })

  describe('the index answers as v0.30.0 did', () => {
    beforeAll(async () => {
      index = createIndex(open(), expected.vaultId, createMemoryIndexCache(), fast)
      await whenIdle(index)
    })

    it.each(expected.calls.map((call) => [label(call), call] as const))('%s', async (_, call) => {
      const methods = index as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>
      const method = methods[call.method]
      if (method === undefined) throw new Error(`the index has no method ${call.method}`)
      const answer = await method.apply(index, call.args)
      expect(asStored(answer)).toEqual(call.result)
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
