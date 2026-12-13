import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { defineQuery } from '@/vault/contrib'
import type { DeckDetail, DeckLibrary } from '@/vault/indexer/types'

// The keys of Flashcards' queries of the index, light enough for a screen to load: no reduction
// (that is ./decks.ts, which the index loads). Not re-exported by '@/vault': who imports this file
// names the module, and the guard of the core counts it. DeckLibrary, DeckDetail and the types of
// a pack stay types of the vault: the review screens and the sample vault name them too.

const deckSummary = z.looseObject({
  path: z.string(),
  dir: z.string(),
  title: z.string(),
  categories: z.array(z.string()),
  cards: z.number(),
  due: z.number(),
  fresh: z.number(),
  mastery: z.number(),
  issues: z.array(z.looseObject({ field: z.string(), message: z.string() })),
})

/**
 * The packs and categories under flashcards/, with their cards' state at `now` (ISO); days are
 * calendar days in `timeZone` (IANA), or in the local zone.
 */
export const DECKS_LIBRARY = defineQuery<[now: string, timeZone?: string | undefined], DeckLibrary>(
  'decks',
  'library',
  z.looseObject({
    now: z.string(),
    today: z.string(),
    root: z.looseObject({
      name: z.string(),
      path: z.string(),
      decks: z.array(z.string()),
      children: z.array(z.unknown()),
    }),
    decks: z.array(deckSummary),
    misplaced: z.array(z.looseObject({ path: z.string(), message: z.string() })),
  }),
)

/** One pack, by its folder, with every card at `now` (ISO); null when there is no pack there. */
export const DECKS_PACK = defineQuery<
  [dir: VaultPath, now: string, timeZone?: string | undefined],
  DeckDetail | null
>(
  'decks',
  'pack',
  deckSummary
    .extend({
      cardList: z.array(
        z.looseObject({
          id: z.string(),
          front: z.string(),
          back: z.string(),
          due: z.boolean(),
          mastered: z.boolean(),
        }),
      ),
      brokenCards: z.array(z.looseObject({ line: z.number(), message: z.string() })),
    })
    .nullable(),
)
