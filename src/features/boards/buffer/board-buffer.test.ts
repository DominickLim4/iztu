import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryPlatform, createMemoryVaultFS } from '@/platform/memory/memory'
import {
  VaultFsError,
  type RecoveryStore,
  type Stat,
  type VaultFS,
  type WriteOptions,
} from '@/platform/types'
import { boardKey, formatBoard, type Board, type BoardNode } from '@/vault/board-format'
import { createBoard, readCurrentBoard } from '@/vault/boards'
import { MAX_DRAFT_CHARS, createBoardDrafts, parseBoardDraft } from './drafts'
import {
  BoardBuffer,
  DRAFT_DELAY_MS,
  SAVE_DELAY_MS,
  recoverBoardBuffer,
  type BoardBufferOptions,
  type BoardNotice,
} from './board-buffer'

const now = new Date('2026-12-18T14:05:00.000Z')

function sticky(id: string, text: string, x = 0, y = 0): BoardNode {
  return { id, type: 'text', text, x, y, width: 200, height: 120, rest: {} }
}

function board(...nodes: BoardNode[]): Board {
  return { nodes, edges: [], arrows: [], rest: {} }
}

/** The same board with one node replaced. */
function withNode(source: Board, node: BoardNode): Board {
  return { ...source, nodes: source.nodes.map((each) => (each.id === node.id ? node : each)) }
}

/** A file system whose writes can be counted, held and made to fail. */
function instrumented(base: VaultFS = createMemoryVaultFS()) {
  let held: Promise<void> | null = null
  let failWith: VaultFsError | null = null
  const writes: string[] = []
  const fs: VaultFS = {
    ...base,
    list: (...args) => base.list(...args),
    stat: (...args) => base.stat(...args),
    readText: (...args) => base.readText(...args),
    readBytes: (...args) => base.readBytes(...args),
    rename: (...args) => base.rename(...args),
    remove: (...args) => base.remove(...args),
    watch: (...args) => base.watch(...args),
    async write(path: string, data: string | Uint8Array, opts?: WriteOptions): Promise<Stat> {
      if (held) await held
      if (failWith) throw failWith
      const stat = await base.write(path, data, opts)
      writes.push(path)
      return stat
    },
  }
  return {
    fs,
    base,
    writes,
    hold() {
      let release: () => void = () => undefined
      held = new Promise<void>((resolve) => {
        release = resolve
      })
      return () => {
        held = null
        release()
      }
    },
    fail(error: VaultFsError | null) {
      failWith = error
    },
  }
}

let buffers: BoardBuffer[] = []

async function fileOf(fs: VaultFS, path: string) {
  const current = await readCurrentBoard(fs, path)
  if (current?.kind !== 'board') throw new Error(`no board at ${path}`)
  return current.file
}

async function open(fs: VaultFS, path: string, options: Partial<BoardBufferOptions> = {}) {
  const buffer = new BoardBuffer(fs, await fileOf(fs, path), {
    drafts: null,
    now: () => now,
    ...options,
  })
  buffers.push(buffer)
  return buffer
}

/** A board with two sticky notes, written as another device would have written it. */
async function boardOn(fs: VaultFS): Promise<{ path: string; written: Board }> {
  const path = await createBoard(fs, null, 'Ideias', 'blank')
  const written = board(sticky('a', 'Pilha'), sticky('b', 'Fila', 300))
  await fs.write(path, formatBoard(written))
  return { path, written }
}

async function onDisk(fs: VaultFS, path: string): Promise<Board> {
  return (await fileOf(fs, path)).board
}

function memoryStore(): RecoveryStore {
  return createMemoryPlatform().recovery('vault')
}

function notices(buffer: BoardBuffer): BoardNotice[] {
  const heard: BoardNotice[] = []
  buffer.onNotice((notice) => heard.push(notice))
  return heard
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  for (const buffer of buffers) buffer.dispose()
  buffers = []
  vi.useRealTimers()
})

describe('opening and looking never write', () => {
  it('writes nothing for an untouched board, nor for a change that draws the same board', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)

    // A copy of what the file holds, as a canvas gives back after a selection or a pan.
    buffer.change(structuredClone(written))
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 3)
    expect(await buffer.flush()).toBe(true)

    expect(io.writes).toEqual([])
    expect(buffer.getView()).toMatchObject({ status: { kind: 'saved' }, unsaved: false })
  })
})

describe('saving', () => {
  it('saves one second after the last change, once, with the latest board', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)

    buffer.change(withNode(written, sticky('a', 'Pilha de chamadas')))
    await vi.advanceTimersByTimeAsync(500)
    const latest = withNode(written, sticky('a', 'Pilha de chamadas e heap'))
    buffer.change(latest)
    expect(buffer.getView()).toMatchObject({ status: { kind: 'dirty' }, unsaved: true })
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1)
    expect(io.writes).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    await vi.waitFor(() => {
      expect(buffer.getView().status.kind).toBe('saved')
    })

    expect(io.writes).toEqual([path])
    expect(boardKey(await onDisk(io.base, path))).toBe(boardKey(latest))
    expect(buffer.getView()).toMatchObject({ unsaved: false, savedAt: now })
  })

  it('keeps the board on a storage error and saves it with the next change', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)
    io.fail(new VaultFsError('quota', path))

    const changed = withNode(written, sticky('a', 'Árvore'))
    buffer.change(changed)
    expect(await buffer.flush()).toBe(false)
    expect(buffer.getView().status).toEqual({ kind: 'error', code: 'quota' })
    expect(buffer.getBoard()).toBe(changed)

    io.fail(null)
    const next = withNode(changed, sticky('b', 'Grafo', 300))
    buffer.change(next)
    expect(await buffer.flush()).toBe(true)
    expect(boardKey(await onDisk(io.base, path))).toBe(boardKey(next))
  })
})

describe('a change made elsewhere (another device, through the Drive)', () => {
  it('a board with nothing unsaved shows the new version and writes nothing', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)
    const revision = buffer.getView().revision

    const theirs = withNode(written, sticky('b', 'Fila', 900, 40))
    await io.base.write(path, formatBoard(theirs))
    await buffer.checkDisk()

    expect(boardKey(buffer.getBoard())).toBe(boardKey(theirs))
    expect(buffer.getView().revision).toBe(revision + 1)
    expect(buffer.getView().status.kind).toBe('saved')
    expect(io.writes).toEqual([])
  })

  it('joins an unsaved change with theirs, object by object, saves the result and says so', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)
    const heard = notices(buffer)

    buffer.change(withNode(written, sticky('a', 'Pilha de chamadas')))
    const theirs = withNode(written, sticky('b', 'Fila', 900, 40))
    await io.base.write(path, formatBoard(theirs))
    await buffer.checkDisk()

    const joined = board(sticky('a', 'Pilha de chamadas'), sticky('b', 'Fila', 900, 40))
    expect(boardKey(buffer.getBoard())).toBe(boardKey(joined))
    expect(heard).toEqual([{ kind: 'merged', doubled: 0 }])
    expect(await buffer.flush()).toBe(true)
    expect(boardKey(await onDisk(io.base, path))).toBe(boardKey(joined))
    expect(buffer.getView()).toMatchObject({ status: { kind: 'saved' }, unsaved: false })
  })

  it('a save that finds their version joins it and writes again, never over it', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)
    const heard = notices(buffer)

    // Their write lands between my change and my save, with no notice of it (the Drive is late).
    buffer.change(withNode(written, sticky('a', 'Pilha de chamadas')))
    await io.base.write(path, formatBoard(withNode(written, sticky('b', 'Deque', 300))))
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
    await vi.waitFor(() => {
      expect(buffer.getView().status.kind).toBe('saved')
    })

    const joined = board(sticky('a', 'Pilha de chamadas'), sticky('b', 'Deque', 300))
    expect(boardKey(await onDisk(io.base, path))).toBe(boardKey(joined))
    expect(heard).toEqual([{ kind: 'merged', doubled: 0 }])
  })

  it('the same object changed on both sides keeps both, and says how many were doubled', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)
    const heard = notices(buffer)

    buffer.change(withNode(written, sticky('a', 'Pilha (minha)')))
    await io.base.write(path, formatBoard(withNode(written, sticky('a', 'Pilha (de lá)'))))
    await buffer.checkDisk()
    expect(await buffer.flush()).toBe(true)

    const texts = (await onDisk(io.base, path)).nodes.map((node) =>
      node.type === 'text' ? node.text : node.type,
    )
    expect(texts).toEqual(expect.arrayContaining(['Pilha (minha)', 'Pilha (de lá)', 'Fila']))
    expect(texts).toHaveLength(3)
    expect(heard).toEqual([{ kind: 'merged', doubled: 1 }])
  })

  it('the same object moved on both sides stays one, where I put it, with nothing doubled', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)
    const heard = notices(buffer)

    buffer.change(withNode(written, sticky('a', 'Pilha', 80, 60)))
    await io.base.write(path, formatBoard(withNode(written, sticky('a', 'Pilha', -120, 10))))
    await buffer.checkDisk()
    expect(await buffer.flush()).toBe(true)

    const mine = board(sticky('a', 'Pilha', 80, 60), sticky('b', 'Fila', 300))
    expect(boardKey(await onDisk(io.base, path))).toBe(boardKey(mine))
    expect(heard).toEqual([{ kind: 'merged', doubled: 0 }])
  })

  it('a file that is gone stops saving; keeping a copy writes mine beside it', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)

    const mine = withNode(written, sticky('a', 'Pilha de chamadas'))
    buffer.change(mine)
    await io.base.remove(path)
    await buffer.checkDisk()
    expect(buffer.getView().status).toEqual({ kind: 'missing' })
    expect(await buffer.flush()).toBe(false)
    expect(io.writes).toEqual([])

    const copy = await buffer.keepCopy()
    expect(copy).toMatch(/^boards\/Ideias \(conflito \d{4}-\d{2}-\d{2} \d{4}\)\.canvas$/)
    expect(boardKey(await onDisk(io.base, copy ?? ''))).toBe(boardKey(mine))
    expect(buffer.getView().unsaved).toBe(false)
  })

  it('a clean board whose file becomes unreadable turns read-only, and never writes', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)

    await io.base.write(path, '{"nodes": [')
    await buffer.checkDisk()
    expect(buffer.getView().status).toEqual({ kind: 'unreadable', problem: 'not-json' })

    buffer.change(withNode(written, sticky('a', 'Nada disso')))
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2)
    expect(io.writes).toEqual([])
    expect(buffer.getView().unsaved).toBe(false)
  })

  it('an unsaved board whose file became unreadable keeps the change until a copy is asked', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const buffer = await open(io.fs, path)

    const mine = withNode(written, sticky('a', 'Pilha de chamadas'))
    buffer.change(mine)
    await io.base.write(path, '[1, 2]')
    await buffer.checkDisk()
    expect(buffer.getView()).toMatchObject({
      status: { kind: 'unreadable', problem: 'not-canvas' },
      unsaved: true,
    })
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2)
    expect(io.writes).toEqual([])
    expect(await io.base.readText(path)).toMatchObject({ text: '[1, 2]' })

    const copy = await buffer.keepCopy()
    expect(boardKey(await onDisk(io.base, copy ?? ''))).toBe(boardKey(mine))
    expect(buffer.getView().unsaved).toBe(false)
  })
})

describe('the device copy (item 5: reloading right after a change loses nothing)', () => {
  it('is written 300 ms after a change, at once on page hide, and dropped once saved', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const drafts = createBoardDrafts(memoryStore())
    const buffer = await open(io.fs, path, { drafts })

    const changed = withNode(written, sticky('a', 'Pilha de chamadas'))
    buffer.change(changed)
    expect(drafts.list()).toEqual([])
    await vi.advanceTimersByTimeAsync(DRAFT_DELAY_MS)
    expect(buffer.getView().draft).toEqual({ kind: 'kept' })
    const [entry] = drafts.list()
    expect(entry?.key).toBe(`board:${path}`)
    const kept = parseBoardDraft(entry?.value ?? '')
    expect(boardKey(kept.board)).toBe(boardKey(changed))
    expect(boardKey(kept.baseBoard)).toBe(boardKey(written))

    // The page goes away right after one more change: the copy is written synchronously.
    const latest = withNode(changed, sticky('b', 'Fila de prioridade', 300))
    buffer.change(latest)
    buffer.keepDraftNow()
    expect(boardKey(parseBoardDraft(drafts.list()[0]?.value ?? '').board)).toBe(boardKey(latest))

    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
    await vi.waitFor(() => {
      expect(buffer.getView().status.kind).toBe('saved')
    })
    expect(buffer.getView().draft).toEqual({ kind: 'none' })
    expect(drafts.list()).toEqual([])
  })

  it('does not copy a board that does not fit, and says so', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const drafts = createBoardDrafts(memoryStore())
    const buffer = await open(io.fs, path, { drafts })
    io.hold()

    buffer.change(withNode(written, sticky('a', 'pouco')))
    buffer.keepDraftNow()
    expect(drafts.list()).toHaveLength(1)
    buffer.change(withNode(written, sticky('a', 'x'.repeat(MAX_DRAFT_CHARS))))
    buffer.keepDraftNow()
    expect(buffer.getView().draft).toEqual({ kind: 'too-large' })
    expect(drafts.list()).toEqual([])
  })

  it('reports a device that refuses the copy', async () => {
    const io = instrumented()
    const { path, written } = await boardOn(io.base)
    const full: RecoveryStore = {
      ...memoryStore(),
      set: () => {
        throw new VaultFsError('quota')
      },
    }
    const buffer = await open(io.fs, path, { drafts: createBoardDrafts(full) })
    buffer.change(withNode(written, sticky('a', 'Pilha')))
    buffer.keepDraftNow()
    expect(buffer.getView().draft).toEqual({ kind: 'failed', code: 'quota' })
  })

  describe('a page that closed before saving', () => {
    function leftDraft(path: string, base: Stat, baseBoard: Board, left: Board): string {
      const store = memoryStore()
      createBoardDrafts(store).write({
        v: 1,
        path,
        base,
        baseBoard,
        board: left,
        at: now.toISOString(),
      })
      const [key] = store.keys()
      return store.get(key ?? '') ?? ''
    }

    it('saves the draft when the file is as it was', async () => {
      const io = instrumented()
      const { path, written } = await boardOn(io.base)
      const base = (await fileOf(io.base, path)).stat
      const left = withNode(written, sticky('a', 'Depois de recarregar'))
      const buffer = await recoverBoardBuffer(io.fs, leftDraft(path, base, written, left), {
        drafts: null,
      })
      buffers.push(buffer)

      expect(buffer.getView().unsaved).toBe(true)
      expect(boardKey(buffer.getBoard())).toBe(boardKey(left))
      expect(await buffer.flush()).toBe(true)
      expect(boardKey(await onDisk(io.base, path))).toBe(boardKey(left))
    })

    it('joins the draft with a file that changed since, and opens at missing when it is gone', async () => {
      const io = instrumented()
      const { path, written } = await boardOn(io.base)
      const base = (await fileOf(io.base, path)).stat
      const left = withNode(written, sticky('a', 'Depois de recarregar'))
      const value = leftDraft(path, base, written, left)
      await io.base.write(path, formatBoard(withNode(written, sticky('b', 'Fila', 600))))

      const joined = await recoverBoardBuffer(io.fs, value, { drafts: null })
      buffers.push(joined)
      expect(boardKey(joined.getBoard())).toBe(
        boardKey(board(sticky('a', 'Depois de recarregar'), sticky('b', 'Fila', 600))),
      )
      expect(await joined.flush()).toBe(true)
      expect(boardKey(await onDisk(io.base, path))).toBe(boardKey(joined.getBoard()))

      await io.base.remove(path)
      const missing = await recoverBoardBuffer(io.fs, value, { drafts: null })
      buffers.push(missing)
      expect(missing.getView().status).toEqual({ kind: 'missing' })
      expect(boardKey(missing.getBoard())).toBe(boardKey(left))
    })

    it('an open board with nothing unsaved takes the draft and saves it', async () => {
      const io = instrumented()
      const { path, written } = await boardOn(io.base)
      const buffer = await open(io.fs, path)
      const revision = buffer.getView().revision
      const left = withNode(written, sticky('a', 'Recuperado'))
      const draft = parseBoardDraft(
        leftDraft(path, (await fileOf(io.base, path)).stat, written, left),
      )

      expect(await buffer.takeDraft(draft)).toBe(true)
      expect(buffer.getView().revision).toBe(revision + 1)
      expect(await buffer.flush()).toBe(true)
      expect(boardKey(await onDisk(io.base, path))).toBe(boardKey(left))

      // With changes of its own, it leaves the draft on the device.
      buffer.change(withNode(left, sticky('b', 'Minha', 300)))
      expect(await buffer.takeDraft(draft)).toBe(false)
    })

    it('refuses a draft that is not one', async () => {
      const fs = createMemoryVaultFS()
      await expect(recoverBoardBuffer(fs, '{"v":1}', { drafts: null })).rejects.toThrow()
      await expect(
        recoverBoardBuffer(
          fs,
          JSON.stringify({
            v: 1,
            path: 'boards/x.canvas',
            base: { size: 1, mtime: 1 },
            baseText: '{"nodes":[],"edges":[]}',
            text: 'not a board',
            at: '',
          }),
          { drafts: null },
        ),
      ).rejects.toThrow()
    })
  })
})
