import { isVaultFsError, type VaultFS, type VaultPath } from '@/platform/types'
import {
  cleanTitle,
  createFolder,
  createNote,
  emptyTrash,
  joinPath,
  moveToTrash,
  plainNoteTitle,
  isPlainNote,
  openDailyNote,
  pathKey,
  placeTreeFolder,
  readNotesTreeLayout,
  renameEntry,
  restoreFromTrash,
  titleNeedsKey,
  treeFolderMoved,
  treeFolderPlacement,
  writeFolderAppearance,
  writeNoteMarker,
  writeNoteTitle,
  type FolderAppearancePatch,
  type NoteMarker,
  type RenameResult,
  type TrashItem,
} from '@/vault'
import { filesStrings } from '@/features/notes/files-strings'
import { checkName, typedNoteTitle } from './names'
import { isTopFolder } from './tree-arrange'
import {
  baseName,
  displayName,
  isWithin,
  notesViewFolderName,
  parentPath,
  type TreeKind,
} from './tree-model'

// Every file operation the notes area offers (create, rename, move, delete, restore), done through
// the vault's own functions and followed by the open tabs. Each one reports its result in words,
// once, through `report`; nothing is partial in silence.

const text = filesStrings.status

export interface Feedback {
  message: string
  tone: 'positive' | 'negative'
  /** One action offered with the message, such as undoing a deletion. */
  action?: { label: string; run: () => void }
  /** A list to show on request (the notes a rename could not update, and why). */
  details?: { title: string; items: string[] }
}

/** What the open tabs need to follow this page's own renames, moves and deletions. */
export interface FollowingWorkspace {
  tabsWithin(path: VaultPath): VaultPath[]
  hold(path: VaultPath): () => void
  relocate(from: VaultPath, to: VaultPath): Promise<void>
  closeWithin(path: VaultPath): { closed: VaultPath[]; active: VaultPath | null }
  reopen(paths: readonly VaultPath[]): void
}

export interface FileActionsDeps {
  fs: VaultFS
  /** Saves unsaved text of `path` (or of everything); false when some could not be saved. */
  flushPending: (path?: VaultPath) => Promise<boolean>
  /** The open tabs of this page, loaded if needed; null where there are none. */
  workspace: () => Promise<FollowingWorkspace | null>
  report: (feedback: Feedback) => void
  /** Shows a note or a file; `focus` puts the keyboard in a note just created. */
  open: (path: VaultPath, options: { focus: boolean }) => void
  /** Whether `path` is what the screen shows now. */
  isShown: (path: VaultPath) => boolean
  /** After this page renamed or moved `from` (screens not tied to a tab follow it). */
  relocated?: (from: VaultPath, to: VaultPath) => void
  /** After this page deleted `path`. */
  removed?: (path: VaultPath) => void
  now?: () => Date
}

export type FailReason =
  | 'unsaved'
  | 'exists'
  | 'not-found'
  | 'into-itself'
  | 'invalid'
  | 'empty'
  | 'unusable'
  | 'failed'
  | 'refused'
  | 'changed'

export type Outcome<T extends object = object> =
  ({ ok: true } & T) | { ok: false; reason: FailReason }

export interface Relocated {
  from: VaultPath
  to: VaultPath
  /** Null when nothing moved (same name, same folder). */
  result: RenameResult | null
}

export interface Trashed {
  item: TrashItem
  kind: TreeKind
  /** Tabs that closed with it, in order, and the one that was shown. */
  closed: VaultPath[]
  shown: VaultPath | null
  /** A top-level folder's separator and place in the tree, to put it back there. */
  placement?: { section: string | null; index: number } | null
}

export type FileRequest =
  /** Rename the note in place where it is shown (its title). */
  | { type: 'rename'; path: VaultPath }
  /** Choose a folder to move this to. */
  | { type: 'move'; path: VaultPath; kind: TreeKind }
  /**
   * Type the name of a new note or folder in the sidebar's tree, inside `parent` (without one, at
   * the top of what the tree shows).
   */
  | { type: 'create'; kind: 'note' | 'dir'; parent?: VaultPath }
  /**
   * Show `path` in the tree and give it the keyboard (after it moved); with `open`, a folder is
   * opened too (chosen from elsewhere, to see what it holds).
   */
  | { type: 'reveal'; path: VaultPath; open?: boolean }

function quote(name: string): string {
  return `“${name}”`
}

function nameOf(path: VaultPath, kind: TreeKind): string {
  return path === '' ? filesStrings.root : displayName(path, kind)
}

/** A folder as the notes view names it ("Minhas notas", "estruturas"), or its path elsewhere. */
function folderLabel(path: VaultPath): string {
  return path === '' ? filesStrings.root : (notesViewFolderName(path) ?? path)
}

/** The words for a finished rename or move: what changed, the links, and any note skipped. */
export function relocationFeedback(
  kind: TreeKind,
  relocated: Relocated,
  how: 'rename' | 'move',
  /** The names said for a note renamed by its title, instead of its file names. */
  titles?: { from: string; to: string },
): Feedback {
  const { from, to, result } = relocated
  const head =
    how === 'rename'
      ? text.renamed(
          quote(titles?.from ?? nameOf(from, kind)),
          quote(titles?.to ?? nameOf(to, kind)),
        )
      : text.moved(quote(titles?.to ?? nameOf(to, kind)), quote(folderLabel(parentPath(to))))
  if (result === null) return { message: head, tone: 'positive' }
  const links = result.updatedLinks.reduce((sum, note) => sum + note.count, 0)
  const parts = [head, text.links(links, result.updatedLinks.length)]
  if (result.skipped.length === 0) return { message: parts.join(' '), tone: 'positive' }
  parts.push(text.skipped(result.skipped.length))
  return {
    message: parts.join(' '),
    tone: 'negative',
    details: {
      title: text.skippedTitle,
      items: result.skipped.map(
        (skipped) => `${skipped.path}: ${text.skippedReason[skipped.reason]}`,
      ),
    },
  }
}

function reasonOf(error: unknown): FailReason {
  if (isVaultFsError(error, 'exists')) return 'exists'
  if (isVaultFsError(error, 'not-found')) return 'not-found'
  if (isVaultFsError(error, 'invalid-path')) return 'invalid'
  return 'failed'
}

export class FileActions {
  private queue: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<(request: FileRequest) => void>()

  constructor(private readonly deps: FileActionsDeps) {}

  // ---- requests the screens act on ----------------------------------------------------------

  /** Asks whoever shows `path` to start renaming it (the note title, the tree row). */
  request(request: FileRequest): void {
    for (const listener of [...this.listeners]) listener(request)
  }

  onRequest(listener: (request: FileRequest) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  // ---- operations ---------------------------------------------------------------------------

  /**
   * Renames `path` to the file name `typed` becomes (see checkName), rewriting links to it. A note
   * takes `typed` as its title: when the file name cannot hold it ('Aula #1' is 'Aula 1.md') the
   * title is written in the note's frontmatter, and a title the file name says takes that line
   * away (see note-title.ts in the vault).
   */
  rename(path: VaultPath, kind: TreeKind, typed: string): Promise<Outcome<Relocated>> {
    return this.serial(async () => {
      const name = checkName(kind, typed)
      if (!name.ok) return this.fail(name.reason, path, kind)
      const to = joinPath(parentPath(path), name.fileName)
      if (kind === 'note') {
        // A module's note (a lesson, a roadmap, a problem…) reads `title` as its own field:
        // renaming it renames its file and never touches that line.
        const now = await this.readNote(path)
        if (now !== null && isPlainNote(path, now)) {
          return this.renameNote(path, to, typedNoteTitle(typed), now)
        }
      }
      if (to === path) {
        this.deps.report({ message: text.sameName, tone: 'positive' })
        return { ok: true, from: path, to, result: null }
      }
      return this.relocate(path, to, kind, 'rename')
    })
  }

  /** Moves `path` into the folder `dir` ('' is the vault root), keeping its name. */
  move(path: VaultPath, kind: TreeKind, dir: VaultPath): Promise<Outcome<Relocated>> {
    return this.serial(async () => {
      if (kind === 'dir' && isWithin(dir, path)) return this.fail('into-itself', path, kind)
      const to = joinPath(dir, baseName(path))
      const label = await this.labelOf(path, kind)
      if (pathKey(parentPath(path)) === pathKey(dir)) {
        this.deps.report({ message: text.sameFolder(quote(label)), tone: 'positive' })
        return { ok: true, from: path, to: path, result: null }
      }
      return this.relocate(path, to, kind, 'move', { from: label, to: label })
    })
  }

  /**
   * Moves `path` to the trash; the report offers to undo it. `label` names it in the reports
   * instead of its file name (a course by its title).
   */
  trash(
    path: VaultPath,
    kind: TreeKind,
    options: { label?: string } = {},
  ): Promise<Outcome<Trashed>> {
    return this.serial(async () => {
      const workspace = await this.deps.workspace()
      if (!(await this.settle(path, workspace))) {
        return this.fail('unsaved', path, kind, undefined, options.label)
      }
      const shown = workspace?.tabsWithin(path).find((tab) => this.deps.isShown(tab)) ?? null
      const release = workspace?.hold(path)
      let trashed: Trashed
      const placement = kind === 'dir' ? await this.placementOf(path) : null
      const label = options.label ?? (await this.labelOf(path, kind))
      try {
        // The place goes with the item too, for a restore from the Trash screen later.
        const item = await moveToTrash(this.deps.fs, path, this.now(), { placement })
        const { closed } = workspace?.closeWithin(path) ?? { closed: [] }
        trashed = { item, kind, closed, shown, placement }
        if (kind === 'dir') await this.followLayout(path, null)
        this.deps.removed?.(path)
      } catch (error) {
        return this.fail(reasonOf(error), path, kind, text.what.trash, options.label)
      } finally {
        release?.()
      }
      this.deps.report({
        message: text.trashed(quote(label)),
        tone: 'positive',
        action: {
          label: text.undo,
          run: () => {
            void this.undoTrash(trashed)
          },
        },
      })
      return { ok: true, ...trashed }
    })
  }

  /** Puts back what `trash` removed, with the tabs that closed with it. */
  undoTrash(trashed: Trashed): Promise<Outcome<{ restored: VaultPath }>> {
    return this.serial(async () => {
      const outcome = await this.restoreItem(trashed.item, trashed.kind)
      if (!outcome.ok) return outcome
      const { restored } = outcome
      await this.placeBack(restored, trashed.placement ?? trashed.item.placement)
      const original = trashed.item.originalPath
      const moved = (path: VaultPath) =>
        pathKey(path) === pathKey(original) ? restored : `${restored}${path.slice(original.length)}`
      const workspace = await this.deps.workspace()
      workspace?.reopen(trashed.closed.map(moved))
      if (trashed.shown !== null) this.deps.open(moved(trashed.shown), { focus: false })
      return outcome
    })
  }

  /** Restores an item from the Trash screen; a folder goes back to its place in the tree. */
  restore(item: TrashItem): Promise<Outcome<{ restored: VaultPath }>> {
    return this.serial(async () => {
      const outcome = await this.restoreItem(item, item.kind === 'dir' ? 'dir' : kindOf(item))
      if (outcome.ok && item.kind === 'dir') await this.placeBack(outcome.restored, item.placement)
      return outcome
    })
  }

  emptyTrash(): Promise<Outcome> {
    return this.serial(async () => {
      try {
        await emptyTrash(this.deps.fs)
      } catch (error) {
        return this.fail(reasonOf(error), '', 'dir', text.what.empty)
      }
      this.deps.report({ message: text.emptied, tone: 'positive' })
      return { ok: true }
    })
  }

  /** Creates a note named after `typed` (untitled when empty) in `dir`, and opens it. */
  createNote(dir: VaultPath, typed = ''): Promise<Outcome<{ path: VaultPath }>> {
    return this.serial(async () => {
      if (typed.trim() !== '') {
        const name = checkName('note', typed)
        if (!name.ok) return this.fail(name.reason, dir, 'note')
      }
      try {
        const note = await createNote(this.deps.fs, dir, typed.trim(), this.now())
        this.deps.open(note.path, { focus: true })
        return { ok: true, path: note.path }
      } catch (error) {
        return this.fail(reasonOf(error), dir, 'note', text.what.create)
      }
    })
  }

  /** Creates an empty folder named after `typed` inside `parent`. */
  createFolder(parent: VaultPath, typed: string): Promise<Outcome<{ path: VaultPath }>> {
    return this.serial(async () => {
      const name = checkName('dir', typed)
      if (!name.ok) return this.fail(name.reason, parent, 'dir')
      const path = joinPath(parent, name.fileName)
      try {
        await createFolder(this.deps.fs, path)
      } catch (error) {
        return this.fail(reasonOf(error), path, 'dir', text.what.create)
      }
      this.deps.report({ message: text.folderCreated(quote(name.fileName)), tone: 'positive' })
      return { ok: true, path }
    })
  }

  /**
   * Sets the importance marker of the note at `path`: what is unsaved of it is saved first, then
   * only its `marker` frontmatter line is written (see writeNoteMarker). A note open in the editor
   * follows the change like any change made elsewhere.
   */
  mark(path: VaultPath, marker: NoteMarker): Promise<Outcome> {
    return this.serial(async () => {
      const name = quote(await this.labelOf(path, 'note'))
      const saved = await this.deps.flushPending(path).catch(() => false)
      if (!saved) return this.refuse('unsaved', text.markUnsaved(name))
      let result
      try {
        result = await writeNoteMarker(this.deps.fs, path, marker)
      } catch {
        return this.refuse('failed', text.failed(filesStrings.marker.menu.toLowerCase()))
      }
      switch (result.status) {
        case 'saved':
          this.deps.report({
            message: text.marked(
              name,
              filesStrings.marker.describe(marker.importance, marker.pinned),
            ),
            tone: 'positive',
          })
          return { ok: true }
        case 'missing':
          return this.fail('not-found', path, 'note')
        case 'refused':
          return this.refuse('refused', text.markRefused(name))
        case 'changed':
          return this.refuse('changed', text.markChanged(name))
      }
    })
  }

  /** Sets the icon and/or colour of `folder` (null: back to the default), in its `.folder.json`. */
  dress(folder: VaultPath, patch: FolderAppearancePatch): Promise<Outcome> {
    return this.serial(async () => {
      const name = quote(nameOf(folder, 'dir'))
      let result
      try {
        result = await writeFolderAppearance(this.deps.fs, folder, patch)
      } catch {
        return this.refuse('failed', text.failed(text.what.dress))
      }
      if (result.status === 'missing') return this.fail('not-found', folder, 'dir')
      if (result.status === 'unreadable') return this.refuse('refused', text.dressUnreadable(name))
      this.deps.report({ message: text.dressed(name), tone: 'positive' })
      return { ok: true }
    })
  }

  /** Opens today's note ('daily/AAAA-MM-DD.md'), creating it the first time. */
  openDaily(): Promise<Outcome<{ path: VaultPath }>> {
    return this.serial(async () => {
      try {
        const note = await openDailyNote(this.deps.fs, this.now(), this.now())
        this.deps.open(note.path, { focus: false })
        return { ok: true, path: note.path }
      } catch (error) {
        return this.fail(reasonOf(error), '', 'note', text.what.create)
      }
    })
  }

  // ---- inside -------------------------------------------------------------------------------

  /** A plain note, whose text is `now`, renamed to the file `to` and the title `typed`. */
  private async renameNote(
    path: VaultPath,
    to: VaultPath,
    typed: string,
    now: string,
  ): Promise<Outcome<Relocated>> {
    const wanted = titleNeedsKey(typed) ? cleanTitle(typed) : null
    const titles = {
      from: plainNoteTitle(path, now) ?? nameOf(path, 'note'),
      to: wanted ?? nameOf(to, 'note'),
    }
    if (to === path) {
      const retitled = await this.retitle(path, wanted)
      if (!retitled.ok) return retitled
      this.deps.report(
        retitled.changed
          ? { message: text.renamed(quote(titles.from), quote(titles.to)), tone: 'positive' }
          : { message: text.sameName, tone: 'positive' },
      )
      return { ok: true, from: path, to, result: null }
    }
    const moved = await this.relocate(path, to, 'note', 'rename', titles)
    if (!moved.ok) return moved
    const retitled = await this.retitle(to, wanted)
    return retitled.ok ? moved : retitled
  }

  /** How `path` is named in a report: a plain note by its own title, the rest by file name. */
  private async labelOf(path: VaultPath, kind: TreeKind): Promise<string> {
    if (kind !== 'note') return nameOf(path, kind)
    const text = await this.readNote(path)
    return (text === null ? null : plainNoteTitle(path, text)) ?? nameOf(path, kind)
  }

  /** The text of the note at `path`; null when it cannot be read (the rename then says why). */
  private async readNote(path: VaultPath): Promise<string | null> {
    try {
      return (await this.deps.fs.readText(path)).text
    } catch {
      return null
    }
  }

  /**
   * Sets (or with null removes) the `title` line of the note at `path`, after saving what is
   * unsaved of it: a note open in the editor follows the change like any change made elsewhere.
   */
  private async retitle(
    path: VaultPath,
    title: string | null,
  ): Promise<{ ok: true; changed: boolean } | { ok: false; reason: FailReason }> {
    const name = quote(title ?? nameOf(path, 'note'))
    const saved = await this.deps.flushPending(path).catch(() => false)
    if (!saved) return this.fail('unsaved', path, 'note')
    let result
    try {
      result = await writeNoteTitle(this.deps.fs, path, title)
    } catch {
      return this.refuse('failed', text.failed(text.what.rename))
    }
    switch (result.status) {
      case 'saved':
        return { ok: true, changed: result.changed }
      case 'missing':
        return this.fail('not-found', path, 'note')
      case 'refused':
        return this.refuse('refused', text.titleRefused(name))
      case 'changed':
        return this.refuse('changed', text.titleChanged(name))
    }
  }

  private now(): Date {
    return (this.deps.now ?? (() => new Date()))()
  }

  /** One operation at a time, in the order asked: a second Delete never races the first. */
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work)
    this.queue = next.catch(() => undefined)
    return next
  }

  /**
   * Saves what is unsaved before a file moves: everything (any note may hold a link the rename
   * rewrites), and above all the notes at or under `path`. False when those could not be saved.
   */
  private async settle(path: VaultPath, workspace: FollowingWorkspace | null): Promise<boolean> {
    const targets = new Set(workspace?.tabsWithin(path) ?? [])
    targets.add(path)
    const everything = this.deps.flushPending().catch(() => false)
    const own = await Promise.all(
      [...targets].map((target) => this.deps.flushPending(target).catch(() => false)),
    )
    await everything
    return own.every(Boolean)
  }

  private async relocate(
    from: VaultPath,
    to: VaultPath,
    kind: TreeKind,
    how: 'rename' | 'move',
    titles?: { from: string; to: string },
  ): Promise<Outcome<Relocated>> {
    const workspace = await this.deps.workspace()
    if (!(await this.settle(from, workspace))) return this.fail('unsaved', from, kind)
    const release = workspace?.hold(from)
    let result: RenameResult
    try {
      try {
        result = await renameEntry(this.deps.fs, from, to)
      } catch (error) {
        return this.fail(reasonOf(error), to, kind, text.what[how])
      }
      await workspace?.relocate(from, to)
    } finally {
      release?.()
    }
    const relocated = { from, to, result }
    if (kind === 'dir') await this.followLayout(from, isTopFolder(to) ? to : null)
    this.deps.relocated?.(from, to)
    this.deps.report(relocationFeedback(kind, relocated, how, titles))
    return { ok: true, ...relocated }
  }

  /**
   * The separators and manual order of the tree's first level follow a folder renamed, moved or
   * deleted (`to` null). It only arranges the tree: a failure leaves the folder loose, nothing else.
   */
  private async followLayout(from: VaultPath, to: VaultPath | null): Promise<void> {
    if (from === '') return
    await treeFolderMoved(this.deps.fs, from, to).catch(() => undefined)
  }

  private async placementOf(
    folder: VaultPath,
  ): Promise<{ section: string | null; index: number } | null> {
    if (!isTopFolder(folder)) return null
    try {
      return treeFolderPlacement(await readNotesTreeLayout(this.deps.fs), folder)
    } catch {
      return null
    }
  }

  /**
   * Puts a restored top-level folder back in its separator, at its place (loose at that place when
   * the separator is gone). It only arranges the tree: a failure leaves the folder loose.
   */
  private async placeBack(
    restored: VaultPath,
    place: { section: string | null; index: number } | null | undefined,
  ): Promise<void> {
    if (place === undefined || place === null || !isTopFolder(restored)) return
    await placeTreeFolder(this.deps.fs, restored, place.section, place.index)
      .catch(() => placeTreeFolder(this.deps.fs, restored, null, place.index))
      .catch(() => undefined)
  }

  private async restoreItem(
    item: TrashItem,
    kind: TreeKind,
  ): Promise<Outcome<{ restored: VaultPath }>> {
    let restored: VaultPath
    try {
      restored = await restoreFromTrash(this.deps.fs, item.id)
    } catch (error) {
      return this.fail(reasonOf(error), item.originalPath, kind, text.what.restore)
    }
    // A note back from the trash is named by its own title, read from it where it landed.
    const own = kind === 'note' ? await this.readNote(restored) : null
    const name = quote(
      (own === null ? null : plainNoteTitle(item.originalPath, own)) ??
        nameOf(item.originalPath, kind),
    )
    const inPlace = pathKey(restored) === pathKey(item.originalPath)
    // A previous version (kept before the file was written over) lands beside the current file.
    const message =
      item.replaced === true
        ? inPlace
          ? text.previousBack(name, restored)
          : text.previousBeside(name, restored)
        : inPlace
          ? text.restored(name)
          : text.restoredAs(name, restored)
    this.deps.report({
      message,
      tone: 'positive',
    })
    return { ok: true, restored }
  }

  private refuse(reason: FailReason, message: string): { ok: false; reason: FailReason } {
    this.deps.report({ message, tone: 'negative' })
    return { ok: false, reason }
  }

  private fail(
    reason: FailReason,
    path: VaultPath,
    kind: TreeKind,
    what?: string,
    label?: string,
  ): { ok: false; reason: FailReason } {
    const name = quote(label ?? nameOf(path, kind))
    const message = {
      unsaved: () => text.unsaved(name),
      exists: () => text.exists(quote(baseName(path))),
      'not-found': () => text.notFound(name),
      'into-itself': () => text.intoItself,
      invalid: () => text.invalid,
      empty: () => filesStrings.nameEmpty,
      unusable: () => filesStrings.nameUnusable,
      failed: () => text.failed(what ?? text.what.rename),
      refused: () => text.failed(what ?? text.what.rename),
      changed: () => text.failed(what ?? text.what.rename),
    }[reason]()
    this.deps.report({ message, tone: 'negative' })
    return { ok: false, reason }
  }
}

function kindOf(item: TrashItem): TreeKind {
  return /\.md$/i.test(item.originalPath) ? 'note' : 'file'
}

export function createFileActions(deps: FileActionsDeps): FileActions {
  return new FileActions(deps)
}
