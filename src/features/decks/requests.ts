import type { VaultPath } from '@/platform/types'
import { DECKS_FOLDER } from './places'

// What the rest of the app asks of Flashcards (the palette, "Novo", the first steps, the screens)
// and the provider, mounted while a vault is open, does: "Novo pacote" and "Nova categoria", which
// load the dialogs' code first. Without the provider, nothing opens.

export interface DecksRequests {
  /** "Novo pacote" in `category` ('flashcards' or below). */
  newDeck: (category: VaultPath) => void
  /** "Nova categoria" inside `category`. */
  newCategory: (category: VaultPath) => void
}

let requests: DecksRequests | null = null

/** Shows "Novo pacote" in `category` (the top of the library when absent). */
export function newDeck(category: VaultPath = DECKS_FOLDER): void {
  requests?.newDeck(category)
}

/** Shows "Nova categoria" inside `category` (the top of the library when absent). */
export function newCategory(category: VaultPath = DECKS_FOLDER): void {
  requests?.newCategory(category)
}

/** The provider's ways to do what is asked, until the returned function is called. */
export function provideRequests(provided: DecksRequests): () => void {
  requests = provided
  return () => {
    if (requests === provided) requests = null
  }
}
