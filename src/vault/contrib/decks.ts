import type { DomainContribution } from '@/vault/contrib'
import { isDeckPath } from '@/vault/deck-format'

// Flashcards' part of the index. For now only what Saúde dos dados needs of it: a pack's deck.md
// lives in the library, never a loose note. The queries of the packs join it here (T-B2-3c).

export const decksContribution: DomainContribution = {
  id: 'decks',
  queries: [],
  health: { ownsNote: { place: (path) => (isDeckPath(path) ? 'deck' : null) } },
}
