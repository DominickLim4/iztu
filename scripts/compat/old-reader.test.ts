// The released version's half of the round trip between versions (layer B, run by round-trip.ts):
// it is copied, with round-trip-counts.ts, into a worktree of the tag (v0.30.0) and runs on that
// code. The vault is the copy the current code used (new-writer.test.ts), and manifest.json beside
// it says what the current code found. The old code must open the vault, skip only the `ext` lines
// of the log, a module's and a plugin's (as lines of an unknown shape), answer every query with the
// same counts, change no byte by opening, indexing and asking for Saúde dos dados, and keep the
// `ext` lines' bytes when it appends an event to that same file.
//
// Only what the tag's code exports is used, and the index is asked by the methods it had then
// (named as text: the current code no longer has them, and this file is also type-checked and
// linted against it). It runs only when STUDY_DOM_ROUND_TRIP_OLD names the folder with the vault
// and the manifest (round-trip.ts sets it): the normal test run skips it.

import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { openNodeFolderVault } from '@/platform/node/folder'
import {
  appendEvent,
  createIndex,
  createMemoryIndexCache,
  newStudiedEvent,
  openVault,
  readCustomThemes,
  readEvents,
  readHomeLayout,
  readNavigationLayout,
  whenIdle,
} from '@/vault'
import { countAnswer, questionLabel, type Manifest } from './round-trip-counts'

const DIR = process.env['STUDY_DOM_ROUND_TRIP_OLD']

const fast = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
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

const manifest =
  DIR === undefined
    ? null
    : (JSON.parse(await readFile(join(DIR, 'manifest.json'), 'utf8')) as Manifest)

type FolderVaultFS = Awaited<ReturnType<typeof openNodeFolderVault>>
type IndexHandle = ReturnType<typeof createIndex>

describe.runIf(manifest !== null)('the released version, on a vault the current code used', () => {
  // Set before the tests, which do not run without a manifest.
  let m: Manifest
  const root = join(DIR ?? '', 'tree')
  const zone = process.env['TZ']
  let before = new Map<string, string>()
  let fs: FolderVaultFS | null = null
  let index: IndexHandle | null = null

  beforeAll(async () => {
    if (manifest === null) throw new Error('no manifest')
    m = manifest
    process.env['TZ'] = m.timeZone
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(m.now))
    before = await hashes(root)
    fs = await openNodeFolderVault(root)
  })

  afterAll(() => {
    index?.dispose()
    fs?.retire()
    vi.useRealTimers()
    if (zone === undefined) delete process.env['TZ']
    else process.env['TZ'] = zone
  })

  const open = (): FolderVaultFS => {
    if (fs === null) throw new Error('the vault was not opened')
    return fs
  }

  /** The ext lines, as the released version reports them: skipped, of an unknown shape. */
  const skippedExts = () =>
    m.exts.map((ext) => ({ path: ext.path, line: ext.line, reason: 'shape' }))

  it('opens', async () => {
    const result = await openVault(open())
    expect(result.status).toBe('ok')
    if (result.status === 'ok') expect(result.vault.info.vaultId).toBe(m.vaultId)
  })

  it('skips only the ext lines of the log, as lines of an unknown shape', async () => {
    const log = await readEvents(open())
    expect(log.skipped).toEqual(skippedExts())
    const byType: Record<string, number> = {}
    for (const event of log.events) byType[event.type] = (byType[event.type] ?? 0) + 1
    const { ext, ...read } = m.log.byType
    expect(ext).toBe(m.exts.length)
    expect({ events: log.events.length, byType }).toEqual({
      events: m.log.events - m.exts.length,
      byType: read,
    })
  })

  it('reads the settings the current code wrote, ids it does not know kept in place', async () => {
    expect((await readNavigationLayout(open())).entries).toEqual(m.navigation)
    expect((await readHomeLayout(open())).blocks).toEqual(m.home)
    expect((await readCustomThemes(open())).themes.map((theme) => theme.name)).toEqual(m.themes)
  })

  describe('the index answers with the counts the current code gave', () => {
    beforeAll(async () => {
      index = createIndex(open(), m.vaultId, createMemoryIndexCache(), fast)
      await whenIdle(index)
    })

    // Collected even when the run skips this file, before any manifest is read.
    it.each(
      (manifest?.questions ?? []).map((question) => [questionLabel(question), question] as const),
    )('%s', async (_, question) => {
      const methods = index as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>
      const method = methods[question.method]
      if (method === undefined) throw new Error(`the index has no method ${question.method}`)
      const answer = await method.apply(index, question.args)
      expect(countAnswer(question.method, answer)).toEqual(question.counts)
    })
  })

  it('changes no byte by opening, indexing and asking for Saúde dos dados', async () => {
    const methods = index as unknown as Record<string, (() => Promise<unknown>) | undefined>
    await methods['health']?.apply(index)
    index?.dispose()
    index = null
    expect(await hashes(root)).toEqual(before)
  })

  it('keeps the bytes of the ext lines when it appends an event to the same file', async () => {
    const vault = open()
    const path = m.exts[0]?.path ?? ''
    expect(m.exts.every((ext) => ext.path === path)).toBe(true)
    const old = await vault.readBytes(path)
    const at = new Date(Date.parse(m.now) - 60_000)
    const event = newStudiedEvent({ note: 'round-trip-old' }, m.device, at)
    const appended = await appendEvent(vault, m.device, event)
    expect(appended.status).toBe('appended')
    expect(appended.path).toBe(path)

    const now = await vault.readBytes(path)
    // Every byte that was there stays, in place: the new line only follows them.
    expect(
      Buffer.from(now.bytes.subarray(0, old.bytes.length)).equals(Buffer.from(old.bytes)),
    ).toBe(true)
    const lines = new TextDecoder().decode(now.bytes).split('\n')
    for (const ext of m.exts) expect(lines[ext.line - 1]).toBe(ext.text)
    expect((JSON.parse(lines.at(-2) ?? 'null') as { id?: string } | null)?.id).toBe(event.id)

    const log = await readEvents(vault)
    expect(log.skipped).toEqual(skippedExts())
    expect(log.events.length).toBe(m.log.events - m.exts.length + 1)
    expect(log.events.some((entry) => entry.id === event.id)).toBe(true)
  })
})
