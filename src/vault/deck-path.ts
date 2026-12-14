import type { VaultPath } from '@/platform/types'
import { pathKey } from './paths'

// Where a flashcard pack's file is, apart from its format (deck-format.ts): a page that only asks
// whether a path is a pack's does not load the rest of the format with it.

export const DECKS_DIR = 'flashcards'
export const DECK_FILE = 'deck.md'

/** True for 'flashcards/…/<pack>/deck.md' with at least one folder for the pack. */
export function isDeckPath(path: VaultPath): boolean {
  const parts = path.split('/')
  return (
    parts.length >= 3 &&
    pathKey(parts[0] ?? '') === DECKS_DIR &&
    pathKey(parts[parts.length - 1] ?? '') === DECK_FILE
  )
}
