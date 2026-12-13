import type { Place } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { dirname, normalizePath, pathKey } from '@/vault'

// Where Flashcards is shown, and how its addresses read below '#/flashcards': the library at a
// category ('/c/<folders>', the top without one) or a pack's page ('/p/<folders>/<pack>'). The
// addresses are the ones the app has always written, so links and history keep opening the same
// place. Light: the first load carries it (never the pack format's own module).

export const DECKS_ID = 'decks'

/** The packs' folder, written out (the vault's DECKS_DIR): one folder per pack, in categories. */
export const DECKS_FOLDER = 'flashcards'

const CATEGORY_SEGMENT = 'c'
const PACK_SEGMENT = 'p'

/**
 * Where Flashcards is shown: the library at `category` ('flashcards' or 'flashcards/<folders>'),
 * or the page of the pack in `dir` ('flashcards/<categories>/<pack>').
 */
export type DecksLocation =
  { screen: 'library'; category: VaultPath } | { screen: 'pack'; dir: VaultPath }

const TOP: DecksLocation = { screen: 'library', category: DECKS_FOLDER }

/** 'flashcards/<names>' for the names below the folder; null unless at least one valid folder. */
function below(names: readonly string[]): VaultPath | null {
  if (names.length === 0) return null
  try {
    const path = normalizePath([DECKS_FOLDER, ...names].join('/'))
    const parts = path.split('/')
    return parts.length > 1 && parts[0] === DECKS_FOLDER ? path : null
  } catch {
    return null
  }
}

/**
 * Never throws: anything that is not a category or a pack below flashcards/ is the top of the
 * library. `path` comes decoded, one string per segment.
 */
export function parseDecks(path: readonly string[]): DecksLocation {
  const [kind, ...rest] = path
  if (kind === CATEGORY_SEGMENT) {
    const category = below(rest)
    return category === null ? TOP : { screen: 'library', category }
  }
  if (kind === PACK_SEGMENT) {
    const dir = below(rest)
    return dir === null ? TOP : { screen: 'pack', dir }
  }
  return TOP
}

export function formatDecks(location: DecksLocation): { path: string[]; query: string } {
  if (location.screen === 'pack') {
    return { path: [PACK_SEGMENT, ...location.dir.split('/').slice(1)], query: '' }
  }
  const names = location.category.split('/').slice(1)
  return { path: names.length === 0 ? [] : [CATEGORY_SEGMENT, ...names], query: '' }
}

/** The key of the palette's recent entry: a pack, compared as the vault compares names. */
export function decksRecentKey(location: DecksLocation): string | null {
  return location.screen === 'pack' ? `deck:${pathKey(location.dir)}` : null
}

/** The guide may start by itself on the library, at any category; never on a pack's page. */
export function decksStartsTour(location: DecksLocation): boolean {
  return location.screen === 'library'
}

/** A pack's deck.md is shown as the pack's page; any other file of flashcards/ as its kind. */
export function decksOfPath(path: VaultPath): DecksLocation | null {
  if (!/\/deck\.md$/iu.test(path)) return null
  const dir = below(dirname(path).split('/').slice(1))
  return dir === null ? null : { screen: 'pack', dir }
}

/** The category a location is in: the library's own, a pack's, or the top when none (null). */
export function categoryOf(location: DecksLocation | null): VaultPath {
  if (location === null) return DECKS_FOLDER
  return location.screen === 'library' ? location.category : dirname(location.dir)
}

export function decksPlace(location: DecksLocation): Place {
  const { path, query } = formatDecks(location)
  return { name: 'module', module: DECKS_ID, path, query }
}

export function libraryPlace(category: VaultPath = DECKS_FOLDER): Place {
  return decksPlace({ screen: 'library', category })
}

export function packPlace(dir: VaultPath): Place {
  return decksPlace({ screen: 'pack', dir })
}
