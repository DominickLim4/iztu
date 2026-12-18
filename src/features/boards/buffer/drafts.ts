import { z } from 'zod'
import type { RecoveryStore, Stat, VaultPath } from '@/platform/types'
import { formatBoard, parseBoard, type Board } from '@/vault/board-format'

/**
 * The unsaved board of one open board, kept on the device while a save is pending: the board
 * shown, and the file's version it started from (its stat and its board), so a page that closed
 * before the save can still join its change with a file that changed meanwhile. Written shortly
 * after each change and at once when the page is hidden or closed; removed once the save is
 * confirmed.
 */
export interface BoardDraft {
  v: 1
  path: VaultPath
  base: Stat
  /** The file's board the change started from. */
  baseBoard: Board
  board: Board
  /** When the draft was written (ISO). */
  at: string
}

/**
 * The longest draft kept on the device, in characters. The recovery store is the browser's
 * localStorage (about 5 MB per site, shared with the drafts of notes and drawings); a board larger
 * than this is not copied there and depends on the save made when the page hides.
 */
export const MAX_DRAFT_CHARS = 1_500_000

const PREFIX = 'board:'

// The boards travel as the text of a `.canvas` file: read back by the vault's own reader, which
// checks them as it checks a file.
const draftSchema = z.object({
  v: z.literal(1),
  path: z.string().min(1),
  base: z.object({ size: z.number().int().nonnegative(), mtime: z.number() }),
  baseText: z.string(),
  text: z.string(),
  at: z.string(),
})

function boardOf(text: string): Board {
  const parsed = parseBoard(text)
  if (!parsed.ok) throw new Error(`not a board: ${parsed.problem}`)
  return parsed.board
}

/** Reads a draft written by a BoardDrafts store; throws if it is not one (or holds no board). */
export function parseBoardDraft(value: string): BoardDraft {
  const parsed = draftSchema.parse(JSON.parse(value) as unknown)
  return {
    v: 1,
    path: parsed.path,
    base: parsed.base,
    baseBoard: boardOf(parsed.baseText),
    board: boardOf(parsed.text),
    at: parsed.at,
  }
}

export function boardDraftKey(path: VaultPath): string {
  return PREFIX + path
}

export interface DraftEntry {
  key: string
  value: string
}

/** Drafts of boards in this page's recovery store. */
export interface BoardDrafts {
  /**
   * Replaces the draft of `draft.path`. Returns 'too-large' (and removes the older draft, which
   * would no longer be the latest) when it does not fit; throws VaultFsError('quota' |
   * 'unavailable') when the device refuses it.
   */
  write(draft: BoardDraft): 'kept' | 'too-large'
  remove(path: VaultPath): void
  /** Removes an entry by its key, for drafts listed by `list`. */
  forget(key: string): void
  /** Every board draft of this page, including those adopted from pages that closed. */
  list(): DraftEntry[]
}

export function createBoardDrafts(store: RecoveryStore): BoardDrafts {
  return {
    write(draft) {
      const value = JSON.stringify({
        v: draft.v,
        path: draft.path,
        base: draft.base,
        baseText: formatBoard(draft.baseBoard),
        text: formatBoard(draft.board),
        at: draft.at,
      })
      if (value.length > MAX_DRAFT_CHARS) {
        store.remove(boardDraftKey(draft.path))
        return 'too-large'
      }
      store.set(boardDraftKey(draft.path), value)
      return 'kept'
    },
    remove(path) {
      store.remove(boardDraftKey(path))
    },
    forget(key) {
      store.remove(key)
    },
    list() {
      const entries: DraftEntry[] = []
      for (const key of store.keys()) {
        if (!key.startsWith(PREFIX)) continue
        const value = store.get(key)
        if (value !== null) entries.push({ key, value })
      }
      return entries
    },
  }
}
