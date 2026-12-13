import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { answer, type DomainContribution, type IndexView, type ReviewView } from '@/vault/contrib'
import {
  DECKS_DIR,
  DECK_LIMITS,
  DECK_MEDIA_DIR,
  cardSides,
  checkDeckMedia,
  deckCategories,
  isDeckPath,
  isMisplacedDeckPath,
  type DeckMediaFiles,
} from '@/vault/deck-format'
import { byPath } from '@/vault/indexer/picture'
import type {
  DeckCategory,
  DeckDetail,
  DeckLibrary,
  IndexedDeck,
  IndexedDeckCard,
  TreeEntry,
} from '@/vault/indexer/types'
import type { ReviewRating } from '@/vault/log/events'
import { basename, dirname, pathKey } from '@/vault/paths'
import { dayOf, reviewKey } from '@/vault/review-format'
import { DECKS_LIBRARY, DECKS_PACK } from './decks-queries'

// Flashcards' part of the index: each pack from its deck.md (record.deck and record.cards), the
// files beside it and the review state the core keeps (IndexView.review: the memory of each card,
// and where each card is written); the categories of flashcards/ with their totals. A pack's
// deck.md lives in the library, never a loose note of Saúde dos dados.

/** A time as the page sends it (Date.toISOString), an IANA zone, a pack's folder. */
const time = z.iso.datetime()
const timeZone = z.string().min(1).max(100)
const folder = z.string().max(4096)

type LastReviews = ReadonlyMap<string, { rating: ReviewRating; at: string }>

/** The vault's files and folders, kept while the picture holds (the view gives a new copy). */
function treeOf(view: IndexView): readonly TreeEntry[] {
  return view.memo('tree', () => view.tree())
}

/** The files of the vault by pathKey, kept while the picture holds. */
function filesOf(view: IndexView): ReadonlyMap<string, TreeEntry> {
  return view.memo('files', () => {
    const files = new Map<string, TreeEntry>()
    for (const entry of treeOf(view)) {
      if (entry.kind === 'file') files.set(pathKey(entry.path), entry)
    }
    return files
  })
}

/** The last review event of each card id in the log, kept while the picture holds. */
function lastReviewsOf(view: IndexView): LastReviews {
  return view.memo('last-reviews', () => {
    const byCard = new Map<string, { rating: ReviewRating; at: string }>()
    // The merged log is in (at, id) order: the last event of a card wins.
    for (const event of view.events()) {
      if (event.type === 'review' && event.kind === 'card') {
        byCard.set(event.item, { rating: event.rating, at: event.at })
      }
    }
    return byCard
  })
}

/** Every pack's deck.md, by path. */
function deckPaths(view: IndexView): VaultPath[] {
  return [...view.notes().keys()].filter(isDeckPath).sort(byPath)
}

/** `now` as a time (the arguments were checked: an ISO time) and its calendar day in the zone. */
function dayAt(now: string, zone: string | undefined): { time: Date; today: string } {
  const at = new Date(now)
  return { time: at, today: dayOf(at, zone) }
}

interface PackContext {
  today: string
  timeZone: string | undefined
  files: ReadonlyMap<string, TreeEntry>
  last: LastReviews
  review: ReviewView
}

/** One pack from its deck.md, the files beside it and the review state. */
function deckOf(
  view: IndexView,
  path: VaultPath,
  context: PackContext,
): { deck: IndexedDeck; cardList: IndexedDeckCard[]; brokenCards: DeckDetail['brokenCards'] } {
  const { today, timeZone: zone, files, last, review } = context
  const note = view.notes().get(path)
  const record = note?.record
  const facts = record?.deck
  const dir = dirname(path)
  const issues = (facts?.issues ?? []).map((issue) => ({ ...issue }))
  if (note?.issue !== undefined) issues.unshift({ field: 'file', message: note.issue.message })
  const parts = dir.split('/')
  for (let depth = 2; depth < parts.length; depth++) {
    const outer = parts.slice(0, depth).join('/')
    if (files.has(pathKey(`${outer}/deck.md`))) {
      issues.push({ field: 'place', message: `inside the pack "${outer}"` })
      break
    }
  }
  const mediaKey = pathKey(`${dir}/${DECK_MEDIA_DIR}`)
  let mediaBytes = 0
  for (const [key, entry] of files) {
    if (key.startsWith(`${mediaKey}/`)) mediaBytes += entry.size
  }
  if (mediaBytes > DECK_LIMITS.maxPackMediaBytes) {
    issues.push({ field: 'media', message: 'the media folder holds more than 64 MB' })
  }

  const media: () => DeckMediaFiles = () => files
  const cardList: IndexedDeckCard[] = []
  let lastStudiedAt: string | undefined
  for (const card of record?.cards ?? []) {
    const memory = review.memory.get(reviewKey('card', card.id)) ?? null
    const due = memory !== null && dayOf(new Date(memory.due), zone) <= today
    const previous = last.get(card.id)
    const item: IndexedDeckCard = {
      id: card.id,
      line: card.line,
      ...cardSides(card, dir, media),
      memory: memory === null ? null : { ...memory },
      due,
      mastered: memory !== null && !due && previous !== undefined && previous.rating >= 3,
      duplicate: (review.cards.get(card.id)?.length ?? 0) > 1,
    }
    if (previous !== undefined) {
      item.lastRating = previous.rating
      item.lastReviewAt = previous.at
      if (lastStudiedAt === undefined || previous.at > lastStudiedAt) lastStudiedAt = previous.at
    }
    cardList.push(item)
  }
  const mastered = cardList.filter((card) => card.mastered).length
  const deck: IndexedDeck = {
    path,
    dir,
    folder: basename(dir),
    categories: deckCategories(dir),
    title: facts?.title ?? basename(dir),
    cards: cardList.length,
    broken: record?.cardIssues?.length ?? 0,
    due: cardList.filter((card) => card.due).length,
    fresh: cardList.filter((card) => card.memory === null).length,
    mastered,
    mastery: cardList.length === 0 ? 0 : mastered / cardList.length,
    mediaBytes,
    size: note?.size ?? 0,
    mtime: note?.mtime ?? 0,
    issues,
  }
  if (facts?.id !== undefined) deck.id = facts.id
  if (facts?.description !== undefined) deck.description = facts.description
  if (facts?.cover !== undefined) deck.cover = checkDeckMedia(dir, facts.cover, files)
  if (facts?.color !== undefined) deck.color = facts.color
  if (lastStudiedAt !== undefined) deck.lastStudiedAt = lastStudiedAt
  const brokenCards = (record?.cardIssues ?? []).map((issue) => ({ ...issue }))
  return { deck, cardList, brokenCards }
}

/**
 * flashcards/ and its folders that are not packs nor inside one, each with the packs right in it
 * and the totals of its whole subtree. A pack inside another pack is listed under the nearest
 * folder above both that is a category.
 */
function categoryTree(view: IndexView, decks: readonly IndexedDeck[]): DeckCategory {
  const packs = new Set(decks.map((deck) => pathKey(deck.dir)))
  const insidePack = (path: VaultPath) => {
    const parts = path.split('/')
    for (let depth = 2; depth <= parts.length; depth++) {
      if (packs.has(pathKey(parts.slice(0, depth).join('/')))) return true
    }
    return false
  }
  const root: DeckCategory = {
    name: '',
    path: DECKS_DIR,
    decks: [],
    children: [],
    totals: { decks: 0, cards: 0, due: 0, fresh: 0 },
  }
  const byKey = new Map<string, DeckCategory>([[DECKS_DIR, root]])
  const folders: VaultPath[] = []
  for (const entry of treeOf(view)) {
    const key = pathKey(entry.path)
    if (entry.kind === 'dir' && key === DECKS_DIR) root.path = entry.path
    if (entry.kind !== 'dir' || !key.startsWith(`${DECKS_DIR}/`) || insidePack(entry.path)) continue
    folders.push(entry.path)
  }
  // Parents before children.
  folders.sort((a, b) => a.split('/').length - b.split('/').length || byPath(a, b))
  for (const path of folders) {
    const parent = byKey.get(pathKey(dirname(path)))
    if (parent === undefined) continue
    const category: DeckCategory = {
      name: basename(path),
      path,
      decks: [],
      children: [],
      totals: { decks: 0, cards: 0, due: 0, fresh: 0 },
    }
    parent.children.push(category)
    byKey.set(pathKey(path), category)
  }
  for (const deck of decks) {
    let at = dirname(deck.dir)
    while (!byKey.has(pathKey(at)) && at.includes('/')) at = dirname(at)
    const home = byKey.get(pathKey(at)) ?? root
    home.decks.push(deck.dir)
    // Every category from the pack's up to the root counts it.
    for (let up: VaultPath | null = at; up !== null;) {
      const category = byKey.get(pathKey(up))
      if (category !== undefined) {
        category.totals.decks += 1
        category.totals.cards += deck.cards
        category.totals.due += deck.due
        category.totals.fresh += deck.fresh
      }
      up = up.includes('/') ? dirname(up) : null
    }
  }
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })
  const sortTree = (category: DeckCategory) => {
    category.children.sort((a, b) => collator.compare(a.name, b.name))
    category.children.forEach(sortTree)
  }
  sortTree(root)
  return root
}

async function library(view: IndexView, now: string, zone?: string): Promise<DeckLibrary> {
  const { time: at, today } = dayAt(now, zone)
  // The review state first: what the view reads after it is as of the same moment.
  const review = await view.review()
  const context: PackContext = {
    today,
    timeZone: zone,
    files: filesOf(view),
    last: lastReviewsOf(view),
    review,
  }
  const decks = deckPaths(view).map((path) => deckOf(view, path, context).deck)
  const misplaced = [...view.notes().keys()]
    .filter(isMisplacedDeckPath)
    .sort(byPath)
    .map((path) => ({
      path,
      message: 'a deck.md right in flashcards/ is not a pack: move it into a folder of its own',
    }))
  return { now: at.toISOString(), today, root: categoryTree(view, decks), decks, misplaced }
}

async function pack(
  view: IndexView,
  dir: VaultPath,
  now: string,
  zone?: string,
): Promise<DeckDetail | null> {
  const review = await view.review()
  const key = pathKey(dir.normalize('NFC'))
  const path = deckPaths(view).find((candidate) => pathKey(dirname(candidate)) === key)
  if (path === undefined) return null
  const { deck, cardList, brokenCards } = deckOf(view, path, {
    today: dayAt(now, zone).today,
    timeZone: zone,
    files: filesOf(view),
    last: lastReviewsOf(view),
    review,
  })
  return { ...deck, cardList, brokenCards }
}

export const decksContribution: DomainContribution = {
  id: 'decks',
  health: { ownsNote: { place: (path) => (isDeckPath(path) ? 'deck' : null) } },
  // Each pack's deck.md, by its folder's name when it has no title, with its categories.
  catalog: () => (path, note) => {
    const dir = dirname(path)
    return isDeckPath(path)
      ? {
          kind: 'deck',
          path,
          dir,
          title: note.record?.deck?.title ?? basename(dir),
          context: deckCategories(dir).join(' › ') || undefined,
        }
      : undefined
  },
  queries: [
    answer(DECKS_LIBRARY, z.tuple([time, timeZone.optional()]), library),
    answer(DECKS_PACK, z.tuple([folder, time, timeZone.optional()]), pack),
  ],
}
