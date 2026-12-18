import type { RecoveryStore, VaultFS, VaultPath } from '@/platform/types'
import { pathKey } from '@/vault'
import type { BoardProblem } from '@/vault/board-format'
import { createBoard, readCurrentBoard } from '@/vault/boards'
import { BoardBuffer, recoverBoardBuffer } from './buffer/board-buffer'
import {
  boardDraftKey,
  createBoardDrafts,
  parseBoardDraft,
  type BoardDraft,
  type BoardDrafts,
} from './buffer/drafts'
import { boardsStrings } from './strings'

// The boards open in this page: one buffer per board, shared by nothing else (a board shows in
// one pane at a time). Keeps them in step with the vault (changes made elsewhere are joined), saves
// them when the page hides, registers them with the session so other writers flush them first,
// and recovers changes a closed page left on the device. Nothing here loads the canvas.

export interface BoardsRuntimeOptions {
  fs: VaultFS
  /** This page's recovery store for the vault; null where there is none. */
  recovery: RecoveryStore | null
  registerPendingWrite: (path: VaultPath, flush: () => Promise<boolean>) => () => void
  now?: () => Date
}

export type BoardsNotice =
  /** A change left by a closed page was saved. */
  | { kind: 'recovered'; path: VaultPath }
  /** A change left by a closed page met a missing or unreadable file: it waits in the board. */
  | { kind: 'recovery-needs-you'; path: VaultPath }

interface Entry {
  buffer: BoardBuffer
  /** The screen showing it; another screen asking for it is told where it is. */
  holder: symbol | null
  stopPending: () => void
}

export type OpenResult =
  | { kind: 'open'; buffer: BoardBuffer }
  /** Another pane of this page shows the board. */
  | { kind: 'elsewhere' }
  /** Nothing to show: no file there, a file that is not a board, or the storage failed. */
  | { kind: 'failed'; reason: BoardProblem | 'not-found' | 'read' }

export class BoardsRuntime {
  private readonly entries = new Map<string, Entry>()
  private readonly drafts: BoardDrafts | null
  private readonly stopWatching: () => void
  private readonly stopPage: () => void
  private readonly listeners = new Set<(notice: BoardsNotice) => void>()
  private disposed = false

  constructor(private readonly options: BoardsRuntimeOptions) {
    this.drafts = options.recovery === null ? null : createBoardDrafts(options.recovery)
    this.stopWatching = options.fs.watch((paths) => {
      this.onVaultChange(paths)
    })
    this.stopPage = this.watchPage()
  }

  onNotice(listener: (notice: BoardsNotice) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /**
   * The buffer of `path` for the screen `holder`. A draft this page holds for the board (left by
   * a page that closed) is taken up.
   */
  async open(path: VaultPath, holder: symbol): Promise<OpenResult> {
    const key = pathKey(path)
    const existing = this.entries.get(key)
    if (existing !== undefined) {
      if (existing.holder !== null && existing.holder !== holder) return { kind: 'elsewhere' }
      existing.holder = holder
      return { kind: 'open', buffer: existing.buffer }
    }
    let buffer: BoardBuffer
    try {
      const draft = this.draftFor(path)
      if (draft !== null) {
        buffer = await recoverBoardBuffer(this.options.fs, draft.value, this.bufferOptions())
        if (draft.key !== boardDraftKey(buffer.path) && buffer.getView().draft.kind !== 'failed') {
          this.drafts?.forget(draft.key)
        }
      } else {
        const current = await readCurrentBoard(this.options.fs, path)
        if (current === null) return { kind: 'failed', reason: 'not-found' }
        if (current.kind === 'unreadable') return { kind: 'failed', reason: current.problem }
        buffer = new BoardBuffer(this.options.fs, current.file, this.bufferOptions())
      }
    } catch {
      return { kind: 'failed', reason: 'read' }
    }
    if (this.isDisposed()) {
      buffer.dispose()
      throw new Error('the boards of this vault were closed')
    }
    // Opened twice at once: the first one wins.
    if (this.entries.has(key)) {
      buffer.dispose()
      return this.open(path, holder)
    }
    this.adopt(buffer, holder)
    return { kind: 'open', buffer }
  }

  /**
   * The screen `holder` no longer shows `path`. Its changes are saved; a buffer that cannot be
   * saved (missing or unreadable file, storage error) stays here, with its device copy, for when
   * the board is opened again.
   */
  async release(path: VaultPath, holder: symbol): Promise<void> {
    const key = pathKey(path)
    const entry = this.entries.get(key)
    if (entry?.holder !== holder) return
    entry.holder = null
    const clean = await entry.buffer.flush()
    // Read again: another screen may have taken the board while it was saved.
    if (clean && this.unheld(key, entry)) this.forget(key, entry)
  }

  /** Creates an empty board in `dir` (boards/ for null) and returns its path. */
  create(dir: VaultPath | null): Promise<VaultPath> {
    return createBoard(this.options.fs, dir, boardsStrings.untitled, 'blank')
  }

  /** Saves every open board; resolves false when something stays unsaved. */
  async flushAll(): Promise<boolean> {
    const results = await Promise.all(
      [...this.entries.values()].map((entry) => entry.buffer.flush()),
    )
    return results.every(Boolean)
  }

  /**
   * Takes up the board drafts of pages that closed: saved (joined with the file when it changed
   * since), or kept for when the board is opened when the file is gone or unreadable (and
   * announced). Safe to call again.
   */
  async recover(): Promise<void> {
    if (this.drafts === null || this.options.recovery === null) return
    try {
      await this.options.recovery.adoptOrphans()
    } catch {
      // Leftovers stay on the device for the next try.
    }
    for (const entry of this.drafts.list()) {
      if (this.isDisposed()) return
      let draft: BoardDraft
      try {
        draft = parseBoardDraft(entry.value)
      } catch {
        continue // unreadable: left on the device, never deleted
      }
      const key = pathKey(draft.path)
      const open = this.entries.get(key)
      let buffer: BoardBuffer
      if (open !== undefined) {
        // Shown here already (a pane restored on it): it takes the change only if it has none of
        // its own; otherwise the draft waits on the device.
        if (!(await open.buffer.takeDraft(draft))) continue
        buffer = open.buffer
      } else {
        try {
          buffer = await recoverBoardBuffer(this.options.fs, entry.value, this.bufferOptions())
        } catch {
          continue
        }
        if (this.isDisposed() || this.entries.has(key)) {
          buffer.dispose()
          continue
        }
        this.adopt(buffer, null)
      }
      if (entry.key !== boardDraftKey(buffer.path) && buffer.getView().draft.kind !== 'failed') {
        this.drafts.forget(entry.key)
      }
      const kind = buffer.getView().status.kind
      if (kind !== 'missing' && kind !== 'unreadable' && (await buffer.flush())) {
        this.notice({ kind: 'recovered', path: buffer.path })
        const adopted = this.entries.get(key)
        if (adopted !== undefined && this.unheld(key, adopted)) this.forget(key, adopted)
      } else {
        this.notice({ kind: 'recovery-needs-you', path: buffer.path })
      }
    }
  }

  dispose(): void {
    this.disposed = true
    this.stopWatching()
    this.stopPage()
    for (const [key, entry] of this.entries) this.forget(key, entry)
    this.listeners.clear()
  }

  /** Read through a method: a dispose can happen during any await. */
  private isDisposed(): boolean {
    return this.disposed
  }

  /** The entry is still the one for `key` and no screen shows it. */
  private unheld(key: string, entry: Entry): boolean {
    return this.entries.get(key) === entry && entry.holder === null
  }

  private bufferOptions() {
    return {
      drafts: this.drafts,
      ...(this.options.now === undefined ? {} : { now: this.options.now }),
    }
  }

  private draftFor(path: VaultPath): { key: string; value: string } | null {
    if (this.drafts === null) return null
    const key = pathKey(path)
    for (const entry of this.drafts.list()) {
      try {
        if (pathKey(parseBoardDraft(entry.value).path) === key) return entry
      } catch {
        // Not readable: left alone.
      }
    }
    return null
  }

  private adopt(buffer: BoardBuffer, holder: symbol | null): void {
    const stopPending = this.options.registerPendingWrite(buffer.path, () => buffer.flush())
    this.entries.set(pathKey(buffer.path), { buffer, holder, stopPending })
  }

  private forget(key: string, entry: Entry): void {
    entry.stopPending()
    entry.buffer.dispose()
    this.entries.delete(key)
  }

  private notice(notice: BoardsNotice): void {
    for (const listener of [...this.listeners]) listener(notice)
  }

  private onVaultChange(paths: VaultPath[]): void {
    for (const entry of this.entries.values()) {
      const key = pathKey(entry.buffer.path)
      const touched = paths.some((path) => {
        const changed = pathKey(path)
        return changed === '' || changed === key || key.startsWith(`${changed}/`)
      })
      if (touched) void entry.buffer.checkDisk()
    }
  }

  /** Copies unsaved boards to the device and saves them when the page hides or closes. */
  private watchPage(): () => void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return () => undefined
    // The device copy is written synchronously first: a save started while the page closes
    // never finishes (measured for the notes), the copy does.
    const hide = () => {
      for (const entry of this.entries.values()) {
        entry.buffer.keepDraftNow()
        void entry.buffer.flush()
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hide()
    }
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }
}

export function createBoardsRuntime(options: BoardsRuntimeOptions): BoardsRuntime {
  return new BoardsRuntime(options)
}
