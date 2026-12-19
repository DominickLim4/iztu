import {
  isVaultFsError,
  type Stat,
  type VaultFS,
  type VaultFsErrorCode,
  type VaultPath,
} from '@/platform/types'
import { boardKey, type Board, type BoardProblem } from '@/vault/board-format'
import { mergeBoards } from '@/vault/board-merge'
import {
  keepBothBoards,
  readCurrentBoard,
  saveBoard,
  type BoardFile,
  type BoardOnDisk,
} from '@/vault/boards'
import { parseBoardDraft, type BoardDraft, type BoardDrafts } from './drafts'

// The save pipeline of one open board, kept apart from the canvas and from React so that its
// guarantees can be tested on their own. It follows the drawings' pipeline, with one difference:
// a change made elsewhere is joined, not put to the person.
// - nothing is written unless the board differs from what the file holds, compared by what is
//   drawn (boardKey), so opening, panning, zooming, selecting and closing never write;
// - one write at a time; changes made during a write are saved after it, from the latest board;
// - every write is conditional on the file being as it was read (ifUnchanged). When the file
//   changed elsewhere and holds a board, my unsaved changes are joined with it object by object
//   (mergeBoards: base = the file as it was, mine, theirs); the result is shown, saved on top of
//   their version and announced. Nothing either side wrote is lost: the same object edited on
//   both sides stays twice (`doubled`); moved or resized on both, it stays once, where I put it;
// - the file gone, or holding something this app cannot read: nothing is written over it. With
//   nothing unsaved, the board is read-only (unreadable) or says it is gone; with changes unsaved,
//   they stay shown and copied to the device until the person keeps a copy or discards them;
// - storage errors keep the board unsaved and visible, and saving is tried again on the next
//   change;
// - while a change is unsaved, a copy sits in the device's recovery store (when it fits; see
//   drafts.ts), written a moment after each change and at once when the page hides;
// - an answer from the disk is applied only to the buffer it was asked for (path and generation).

/** Saves wait this long after the last change: dragging is many changes in a row. */
export const SAVE_DELAY_MS = 1000
/** The device copy is written at most this often while editing (and at once on page hide). */
export const DRAFT_DELAY_MS = 300

export type SaveErrorCode = VaultFsErrorCode | 'unexpected'

export type SaveStatus =
  | { kind: 'saved' }
  | { kind: 'dirty' }
  | { kind: 'saving' }
  /** The file is gone (deleted, or moved elsewhere). */
  | { kind: 'missing' }
  /** The file holds something this app cannot open as a board: nothing is written over it. */
  | { kind: 'unreadable'; problem: BoardProblem }
  | { kind: 'error'; code: SaveErrorCode }

export type DraftState =
  | { kind: 'none' }
  | { kind: 'kept' }
  /** The board is larger than the device copy takes: it depends on the save at page hide. */
  | { kind: 'too-large' }
  /** The device refused the copy: unsaved changes are only in this page until they are saved. */
  | { kind: 'failed'; code: 'quota' | 'unavailable' }

/** What the screen shows of the save; a new object only when one of these changes. */
export interface BufferView {
  path: VaultPath
  status: SaveStatus
  /** The board holds changes the file does not have. */
  unsaved: boolean
  draft: DraftState
  /** Increases whenever the board is replaced from outside (the file, a join, a draft). */
  revision: number
  savedAt: Date | null
}

/** Told once, when a change made elsewhere was joined with the changes made here. */
export interface BoardNotice {
  kind: 'merged'
  /** How many objects stay twice, because both sides changed them. */
  doubled: number
}

export interface BoardBufferOptions {
  drafts: BoardDrafts | null
  now?: () => Date
  saveDelayMs?: number
  draftDelayMs?: number
}

function sameStat(a: Stat, b: Stat): boolean {
  return a.size === b.size && a.mtime === b.mtime
}

function errorCode(error: unknown): SaveErrorCode {
  return isVaultFsError(error) ? error.code : 'unexpected'
}

interface Asked {
  path: VaultPath
  generation: number
}

export class BoardBuffer {
  /** The file as last read or written: the base a join starts from. */
  private file: BoardFile
  private board: Board
  /** boardKey of what the file holds. */
  private baseKey: string
  private status: SaveStatus = { kind: 'saved' }
  private draft: DraftState = { kind: 'none' }
  private revision = 0
  private savedAt: Date | null = null
  private version = 0
  private savedVersion = 0
  private generation = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private draftTimer: ReturnType<typeof setTimeout> | null = null
  private running: Promise<void> | null = null
  private wantSave = false
  private disposed = false
  private view: BufferView
  /** The board the listeners were last told of. */
  private shown: Board
  private readonly listeners = new Set<() => void>()
  private readonly noticed = new Set<(notice: BoardNotice) => void>()
  private readonly now: () => Date
  private readonly delay: number
  private readonly draftDelay: number
  private readonly drafts: BoardDrafts | null

  constructor(
    private readonly fs: VaultFS,
    file: BoardFile,
    options: BoardBufferOptions,
  ) {
    this.file = file
    this.board = file.board
    this.baseKey = boardKey(file.board)
    this.drafts = options.drafts
    this.now = options.now ?? (() => new Date())
    this.delay = options.saveDelayMs ?? SAVE_DELAY_MS
    this.draftDelay = options.draftDelayMs ?? DRAFT_DELAY_MS
    this.view = this.makeView()
    this.shown = this.board
  }

  get path(): VaultPath {
    return this.file.path
  }

  /** The board to show: the file's, or the latest change. */
  getBoard = (): Board => this.board

  getView = (): BufferView => this.view

  /** Called back when the view or the board changes (every change of the board). */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  onNotice(listener: (notice: BoardNotice) => void): () => void {
    this.noticed.add(listener)
    return () => {
      this.noticed.delete(listener)
    }
  }

  get unsaved(): boolean {
    return this.version !== this.savedVersion
  }

  /**
   * A change made by the person (the board as it is now). Returns at once: saving happens later
   * and never blocks editing. A read-only board (unreadable, nothing unsaved) takes none.
   */
  change(next: Board): void {
    if (this.isDisposed() || this.readOnly()) return
    this.board = next
    this.version++
    this.scheduleDraft()
    if (this.status.kind === 'missing' || this.status.kind === 'unreadable') {
      this.notify()
      return
    }
    if (this.status.kind === 'saved') this.status = { kind: 'dirty' }
    this.schedule()
    this.notify()
  }

  /** Whether the person may change the board: not while it shows a file it cannot read. */
  readOnly(): boolean {
    return this.status.kind === 'unreadable' && !this.unsaved
  }

  /**
   * Saves now whatever is unsaved and waits for it. Resolves true when the board present at the
   * call is on disk; false when it could not be saved (missing, unreadable, storage error).
   */
  async flush(): Promise<boolean> {
    if (this.isDisposed()) return !this.unsaved
    this.clearTimer()
    const target = this.version
    while (this.savedVersion < target && this.canSave()) {
      await this.kick()
      if (this.status.kind === 'error') break
    }
    return this.savedVersion >= target
  }

  /**
   * The file may have changed elsewhere: a buffer with nothing unsaved shows the new version, one
   * with unsaved changes joins them with it. The notice of this page's own write is ignored (the
   * stat is the one the write returned).
   */
  async checkDisk(): Promise<void> {
    for (;;) {
      if (this.running) await this.idle()
      if (this.isDisposed()) return
      const asked = this.ask()
      let stat: Stat | null
      try {
        stat = await this.fs.stat(asked.path)
      } catch {
        return
      }
      if (this.isStale(asked)) continue
      const kind = this.status.kind
      if (stat !== null && sameStat(stat, this.file.stat) && kind !== 'missing') return
      let current: BoardOnDisk | null = null
      if (stat !== null) {
        try {
          current = await readCurrentBoard(this.fs, asked.path)
        } catch {
          return
        }
      }
      if (this.isStale(asked)) continue
      this.meet(current)
      return
    }
  }

  /**
   * The file is gone or unreadable, with changes unsaved: my board as it is now goes to a dated
   * copy beside it ('Nome (conflito …).canvas'), whose path is returned (the screen follows it),
   * and this buffer has nothing left to save. Null when there is nothing to keep. Throws if the
   * copy cannot be written, leaving everything as it was.
   */
  async keepCopy(): Promise<VaultPath | null> {
    const kind = this.status.kind
    if ((kind !== 'missing' && kind !== 'unreadable') || !this.unsaved) return null
    const asked = this.ask()
    const version = this.version
    const { path: copy } = await keepBothBoards(this.fs, this.file.path, this.board, this.now())
    if (this.isStale(asked)) return copy
    this.dropDraft()
    this.generation++
    this.savedVersion = Math.max(this.savedVersion, version)
    this.notify()
    return copy
  }

  /** Missing or unreadable file: forgets the unsaved changes. Nothing is left to save. */
  discard(): void {
    this.clearTimer()
    this.dropDraft()
    this.generation++
    this.savedVersion = this.version
    this.notify()
  }

  /**
   * Takes up a change a page that closed left on the device for this board, when nothing here is
   * unsaved: it is shown and saved like a change made here; if the file changed since the draft
   * was made, it is joined with the file as it is now. False when this buffer has changes of its
   * own (the draft then waits on the device) or shows a file it cannot read.
   */
  async takeDraft(draft: BoardDraft): Promise<boolean> {
    if (this.running) await this.idle()
    if (this.isDisposed() || this.unsaved || this.status.kind === 'unreadable') return false
    const based = sameStat(draft.base, this.file.stat)
    if (!based) {
      // Joined with the file as it is now, from the version the draft was made on.
      this.file = { path: this.file.path, stat: draft.base, board: draft.baseBoard }
      this.baseKey = boardKey(draft.baseBoard)
      this.generation++
    }
    this.revision++
    this.change(draft.board)
    if (!based) await this.checkDisk()
    return true
  }

  /** Writes the device copy now, synchronously: the page is being hidden or closed. */
  keepDraftNow(): void {
    if (this.isDisposed() || !this.unsaved) return
    this.clearDraftTimer()
    this.keepDraft()
    this.notify()
  }

  dispose(): void {
    this.disposed = true
    this.clearTimer()
    this.clearDraftTimer()
    this.listeners.clear()
    this.noticed.clear()
  }

  private isDisposed(): boolean {
    return this.disposed
  }

  private ask(): Asked {
    return { path: this.file.path, generation: this.generation }
  }

  private isStale(asked: Asked): boolean {
    return (
      this.isDisposed() || this.generation !== asked.generation || this.file.path !== asked.path
    )
  }

  private async idle(): Promise<void> {
    while (this.running) await this.running
  }

  // ---- meeting the disk ---------------------------------------------------------------------

  /** What the disk holds now, found different from the file this buffer knows. */
  private meet(current: BoardOnDisk | null): void {
    if (current === null) {
      if (this.status.kind === 'missing') return
      this.clearTimer()
      this.generation++
      this.status = { kind: 'missing' }
    } else if (current.kind === 'unreadable') {
      this.clearTimer()
      this.generation++
      this.file = { ...this.file, stat: current.stat }
      this.status = { kind: 'unreadable', problem: current.problem }
    } else if (!this.unsaved) {
      this.reloadFrom(current.file)
    } else {
      this.join(current.file)
    }
    this.notify()
  }

  /** Shows what the file holds now; nothing here was unsaved. */
  private reloadFrom(file: BoardFile): void {
    this.clearTimer()
    this.generation++
    this.version++
    this.savedVersion = this.version
    this.dropDraft()
    this.file = file
    this.board = file.board
    this.baseKey = boardKey(file.board)
    this.revision++
    this.status = { kind: 'saved' }
  }

  /**
   * Unsaved changes met another version of the file: they are joined with it, the result is shown
   * and saved on top of it (at once). Holding the same board, it was saved after all.
   */
  private join(theirs: BoardFile): void {
    const theirKey = boardKey(theirs.board)
    const { board, doubled } = mergeBoards(this.file.board, this.board, theirs.board)
    const key = boardKey(board)
    this.generation++
    this.file = theirs
    this.baseKey = theirKey
    if (key === boardKey(this.board)) {
      this.board = board
    } else {
      // The canvas shows a board it did not make.
      this.board = board
      this.revision++
    }
    if (key === theirKey) {
      this.clearTimer()
      this.savedVersion = this.version
      this.status = { kind: 'saved' }
      this.dropDraft()
      return
    }
    this.version++
    this.status = { kind: 'dirty' }
    this.clearTimer()
    this.scheduleDraft()
    for (const listener of [...this.noticed]) listener({ kind: 'merged', doubled: doubled.length })
    void this.kick()
  }

  // ---- saving -------------------------------------------------------------------------------

  private canSave(): boolean {
    const kind = this.status.kind
    return !this.isDisposed() && kind !== 'missing' && kind !== 'unreadable'
  }

  private schedule(): void {
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.timer = null
      void this.kick()
    }, this.delay)
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private kick(): Promise<void> {
    this.wantSave = true
    this.running ??= this.loop()
    return this.running
  }

  private async loop(): Promise<void> {
    try {
      while (this.wantSave && this.canSave() && this.unsaved) {
        this.wantSave = false
        await this.saveOnce()
      }
    } finally {
      this.wantSave = false
      this.running = null
    }
  }

  private async saveOnce(): Promise<void> {
    const version = this.version
    const board = this.board
    let key: string
    try {
      key = boardKey(board)
    } catch {
      this.status = { kind: 'error', code: 'unexpected' }
      this.notify()
      return
    }
    // The board draws what the file holds (a change undone, a selection, a pan): nothing to write.
    if (key === this.baseKey) {
      this.saved(this.file, version, key)
      this.notify()
      return
    }
    const asked = this.ask()
    this.status = { kind: 'saving' }
    this.notify()
    let result
    try {
      result = await saveBoard(this.fs, this.file.path, board, this.file.stat)
    } catch (error) {
      if (this.isStale(asked)) return
      this.status = { kind: 'error', code: errorCode(error) }
      this.notify()
      return
    }
    if (this.isStale(asked)) return
    switch (result.status) {
      case 'saved':
        this.savedAt = this.now()
        this.saved(result.file, version, key)
        this.notify()
        break
      case 'conflict':
        // Back to 'dirty' first: what is met now decides what follows.
        this.status = { kind: 'dirty' }
        this.meet(result.current)
        break
      case 'missing':
        this.meet(null)
        break
    }
  }

  /** The file now holds the board as it was at `version` (whose key is `key`). */
  private saved(file: BoardFile, version: number, key: string): void {
    if (file !== this.file) this.generation++
    this.file = file
    this.baseKey = key
    this.savedVersion = Math.max(this.savedVersion, version)
    if (this.unsaved) {
      this.status = { kind: 'dirty' }
      if (this.timer === null) this.schedule()
    } else {
      this.status = { kind: 'saved' }
      this.dropDraft()
    }
  }

  // ---- device copy --------------------------------------------------------------------------

  private scheduleDraft(): void {
    if (this.drafts === null || this.draftTimer !== null) return
    this.draftTimer = setTimeout(() => {
      this.draftTimer = null
      if (this.isDisposed() || !this.unsaved) return
      this.keepDraft()
      this.notify()
    }, this.draftDelay)
  }

  private clearDraftTimer(): void {
    if (this.draftTimer !== null) clearTimeout(this.draftTimer)
    this.draftTimer = null
  }

  private keepDraft(): void {
    if (this.drafts === null) return
    try {
      const kept = this.drafts.write({
        v: 1,
        path: this.file.path,
        base: this.file.stat,
        baseBoard: this.file.board,
        board: this.board,
        at: this.now().toISOString(),
      })
      this.draft = { kind: kept }
    } catch (error) {
      this.draft = {
        kind: 'failed',
        code: isVaultFsError(error, 'quota') ? 'quota' : 'unavailable',
      }
    }
  }

  private dropDraft(): void {
    this.clearDraftTimer()
    if (this.drafts !== null) this.drafts.remove(this.file.path)
    this.draft = { kind: 'none' }
  }

  // ---- notifying ----------------------------------------------------------------------------

  private makeView(): BufferView {
    return {
      path: this.file.path,
      status: this.status,
      unsaved: this.unsaved,
      draft: this.draft,
      revision: this.revision,
      savedAt: this.savedAt,
    }
  }

  /** Tells the listeners when the view or the board shown changed (`getBoard` for the canvas). */
  private notify(): void {
    const next = this.makeView()
    const previous = this.view
    const same =
      previous.path === next.path &&
      previous.status === next.status &&
      previous.unsaved === next.unsaved &&
      previous.draft.kind === next.draft.kind &&
      previous.revision === next.revision &&
      previous.savedAt === next.savedAt
    if (same && this.shown === this.board) return
    if (!same) this.view = next
    this.shown = this.board
    for (const listener of [...this.listeners]) listener()
  }
}

/**
 * Opens a board from a draft left by a page that closed with unsaved changes. When the file is as
 * the draft found it, the draft becomes a pending change (saved by the normal pipeline); when the
 * file changed, the draft is joined with it; when the file is gone or unreadable, the buffer starts
 * there with the change kept. Throws if `value` is not a draft this version can read.
 */
export async function recoverBoardBuffer(
  fs: VaultFS,
  value: string,
  options: BoardBufferOptions,
): Promise<BoardBuffer> {
  const draft = parseBoardDraft(value)
  const current = await readCurrentBoard(fs, draft.path)
  if (current?.kind === 'board' && sameStat(current.file.stat, draft.base)) {
    const buffer = new BoardBuffer(fs, current.file, options)
    buffer.change(draft.board)
    return buffer
  }
  const base: BoardFile = { path: draft.path, stat: draft.base, board: draft.baseBoard }
  const buffer = new BoardBuffer(fs, base, options)
  buffer.change(draft.board)
  await buffer.checkDisk()
  return buffer
}
