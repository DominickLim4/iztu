import {
  VaultFsError,
  isVaultFsError,
  type Stat,
  type VaultFS,
  type VaultPath,
} from '@/platform/types'
import {
  BOARDS_DIR,
  BOARD_EXTENSION,
  BOARD_LIMITS,
  boardKey,
  formatBoard,
  parseBoard,
  type Board,
  type BoardProblem,
} from './board-format'
import { createWithUniqueName, folderName, isInMetaDir, splitExtension } from './names'
import { basename, dirname, normalizePath } from './paths'
import { strings } from './strings'

// Boards in the vault: creating one, reading what is on disk, saving only over the version that
// was read, and keeping both versions when that is not possible. As with drawings, reading never
// writes, and nothing is ever written over a file that changed since it was read.

/** What a new board starts from. The templates (brainstorm, mind map…) come later. */
export type BoardTemplate = 'blank'

/** A board as read from the vault (or as last written there). */
export interface BoardFile {
  path: VaultPath
  stat: Stat
  board: Board
}

/** What is at a board's path: a board, or a file this app does not open as one. */
export type BoardOnDisk =
  | { kind: 'board'; file: BoardFile }
  | { kind: 'unreadable'; path: VaultPath; stat: Stat; problem: BoardProblem }

export type SaveBoardResult =
  | { status: 'saved'; file: BoardFile }
  /** The file changed since it was read and holds something else; nothing was written. */
  | { status: 'conflict'; current: BoardOnDisk }
  /** The file is gone (deleted, moved, or a folder took its place). */
  | { status: 'missing' }

const TEMPLATES: Readonly<Record<BoardTemplate, () => Board>> = {
  blank: () => ({ nodes: [], edges: [], arrows: [], rest: {} }),
}

/** The board written as `text`, as it reads back (ids and whole numbers as the file has them). */
function written(text: string, fallback: Board): Board {
  const result = parseBoard(text)
  return result.ok ? result.board : fallback
}

/**
 * Creates a board from `template` in `dir` (`boards/` when null), named after `name` made usable
 * as a file name ('Quadro' when nothing of it is). Never writes over anything: a name already
 * taken, even by another writer meanwhile, moves on to 'Nome 2', 'Nome 3'… Returns its path.
 * Throws VaultFsError('invalid-path') for a folder inside `.studydom`.
 */
export async function createBoard(
  fs: VaultFS,
  dir: VaultPath | null,
  name: string,
  template: BoardTemplate,
): Promise<VaultPath> {
  const folder = normalizePath(dir ?? BOARDS_DIR)
  if (isInMetaDir(folder)) {
    throw new VaultFsError('invalid-path', folder, { detail: 'boards do not go in .studydom' })
  }
  const stem = folderName(name) ?? strings.untitledBoard
  const text = formatBoard(TEMPLATES[template]())
  return createWithUniqueName(fs, folder, { stem, ext: BOARD_EXTENSION }, async (path) => {
    await fs.write(path, text, { ifUnchanged: null })
    return path
  })
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

/**
 * Reads what is at `path` now: the board, or why it is not one (a file over the size limit is not
 * even read; one that is not UTF-8 text is not JSON). null when nothing, or a folder, is there.
 * Never writes.
 */
export async function readCurrentBoard(fs: VaultFS, path: VaultPath): Promise<BoardOnDisk | null> {
  const normalized = normalizePath(path)
  const known = await fs.stat(normalized)
  if (known === null) return null
  if (known.size > BOARD_LIMITS.bytes) {
    return { kind: 'unreadable', path: normalized, stat: known, problem: 'too-large' }
  }
  let bytes: Uint8Array
  let stat: Stat
  try {
    ;({ bytes, stat } = await fs.readBytes(normalized))
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return null
    throw error
  }
  let text: string
  try {
    text = utf8.decode(bytes)
  } catch {
    return { kind: 'unreadable', path: normalized, stat, problem: 'not-json' }
  }
  const result = parseBoard(text)
  if (!result.ok) return { kind: 'unreadable', path: normalized, stat, problem: result.problem }
  return { kind: 'board', file: { path: normalized, stat, board: result.board } }
}

/**
 * Writes `board` over the file at `path` only if it still has the stat `expected` (the one that
 * came with what was read or last written). The caller decides first whether there is anything to
 * save. When the file changed meanwhile it is read again: holding this very board (boardKey) it
 * counts as saved, otherwise it is a conflict and nothing is written; the caller joins the two
 * (mergeBoards) and saves again over the stat it got.
 */
export async function saveBoard(
  fs: VaultFS,
  path: VaultPath,
  board: Board,
  expected: Stat,
): Promise<SaveBoardResult> {
  const normalized = normalizePath(path)
  const text = formatBoard(board)
  let stat: Stat
  try {
    stat = await fs.write(normalized, text, { ifUnchanged: expected })
  } catch (error) {
    // 'exists': a folder took the path, or a file took the place of a parent folder.
    if (isVaultFsError(error, 'exists')) return { status: 'missing' }
    if (!isVaultFsError(error, 'changed')) throw error
    const current = await readCurrentBoard(fs, normalized)
    if (current === null) return { status: 'missing' }
    if (current.kind === 'board' && boardKey(current.file.board) === boardKey(board)) {
      return { status: 'saved', file: current.file }
    }
    return { status: 'conflict', current }
  }
  return { status: 'saved', file: { path: normalized, stat, board: written(text, board) } }
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

/**
 * Writes `board` as a new file beside the board at `path`: 'Nome (conflito AAAA-MM-DD HHmm).canvas'
 * in local time, numbered if taken. The original is not touched and need not exist any more.
 */
export async function keepBothBoards(
  fs: VaultFS,
  path: VaultPath,
  board: Board,
  now: Date = new Date(),
): Promise<BoardFile> {
  const normalized = normalizePath(path)
  const text = formatBoard(board)
  const { stem, ext } = splitExtension(basename(normalized))
  const date = `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const label = ` (${strings.conflict} ${date} ${pad(now.getHours())}${pad(now.getMinutes())})`
  return createWithUniqueName(fs, dirname(normalized), { stem, label, ext }, async (copy) => {
    const stat = await fs.write(copy, text, { ifUnchanged: null })
    return { path: copy, stat, board: written(text, board) }
  })
}
