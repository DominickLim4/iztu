import type { VaultPath } from '@/platform/types'
import { normalizePath } from '@/vault'

// Where Quadros lives in the address bar: '#/quadros' is the list of boards, '#/quadros/<its
// path>' one board, each name of the path encoded (the shell encodes the segments `format` gives).
// A board may be in any folder of the vault. Light: the definition imports it.

export const BOARDS_ID = 'boards'
export const BOARDS_SLUG = 'quadros'
/**
 * BOARD_EXTENSION of '@/vault/board-format', written out: importing it would bring the board
 * format's reader into the first load (places.test.ts checks they agree).
 */
export const BOARD_FILE_EXTENSION = '.canvas'

/** The board a pane shows; null for the list of boards. */
export type BoardsLocation = VaultPath | null

export function isBoardPath(path: string): boolean {
  return path.toLowerCase().endsWith(BOARD_FILE_EXTENSION)
}

/** The board at the path the address names; null (the list) for anything else. */
export function parseBoardsPlace(path: readonly string[]): BoardsLocation {
  if (path.length === 0) return null
  try {
    const normalized = normalizePath(path.join('/'))
    return normalized !== '' && isBoardPath(normalized) ? normalized : null
  } catch {
    return null
  }
}

export function formatBoardsPlace(location: BoardsLocation): {
  path: readonly string[]
  query: ''
} {
  return { path: location === null ? [] : location.split('/'), query: '' }
}

/** A board's name, without its folder nor its extension. */
export function boardName(path: VaultPath): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  return isBoardPath(name) ? name.slice(0, -BOARD_FILE_EXTENSION.length) : name
}
