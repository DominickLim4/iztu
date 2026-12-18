import type { VaultPath } from '@/platform/types'
import { foldText, formatInstant, isInMetaDir, localDayOf, pathKey, type TreeEntry } from '@/vault'
import { boardName, isBoardPath } from '@/features/boards/places'
import { boardsStrings } from '@/features/boards/strings'

// The list of Quadros, from the index's listing of the vault: every `.canvas` file, in any folder,
// the most recently changed first. Pure: the screen gives it the listing and the time.

export interface BoardItem {
  path: VaultPath
  name: string
  /** The folder it is in, as a person reads it ("Quadros", "Minhas notas/Grafos"). */
  folder: string
  mtime: number
}

const text = boardsStrings.list

/** A board's folder in words: the app's own folders by their names, the rest as they are. */
export function folderLabel(path: VaultPath): string {
  const slash = path.lastIndexOf('/')
  if (slash < 0) return text.folder.root
  const [top = '', ...rest] = path.slice(0, slash).split('/')
  const key = pathKey(top)
  const named =
    key === pathKey('boards')
      ? text.folder.boards
      : key === pathKey('notes')
        ? text.folder.notes
        : top
  return [named, ...rest].join('/')
}

/** The boards of the listing, newest change first (then by name). */
export function boardItems(entries: readonly TreeEntry[]): BoardItem[] {
  return entries
    .filter((entry) => entry.kind === 'file' && isBoardPath(entry.path) && !isInMetaDir(entry.path))
    .map((entry) => ({
      path: entry.path,
      name: boardName(entry.path),
      folder: folderLabel(entry.path),
      mtime: entry.mtime,
    }))
    .sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name, 'pt-BR'))
}

/** The boards whose name or folder has every word of `query` (accents and case ignored). */
export function searchBoards(items: readonly BoardItem[], query: string): BoardItem[] {
  const words = foldText(query).split(/\s+/u).filter(Boolean)
  if (words.length === 0) return [...items]
  return items.filter((item) => {
    const haystack = foldText(`${item.name} ${item.folder}`)
    return words.every((word) => haystack.includes(word))
  })
}

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
const YEAR_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
const CLOCK: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }

/** When a board last changed, as the list says it: "Hoje, 14:05", "Ontem, 09:12", "12 de dez.". */
export function changedText(mtime: number, now: Date): string {
  const day = localDayOf(mtime)
  const today = localDayOf(now)
  const yesterday = localDayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  if (day === today) return text.changed.today(formatInstant(mtime, CLOCK))
  if (day === yesterday) return text.changed.yesterday(formatInstant(mtime, CLOCK))
  return formatInstant(mtime, day.slice(0, 4) === today.slice(0, 4) ? SHORT_DATE : YEAR_DATE)
}
