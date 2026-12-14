import type { ModuleMenu, ModuleMenuContext } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import {
  quiet,
  separator,
  withMeta,
  type MenuBarEntry,
  type MenuBarItem,
} from '@/ui/menu-bar-entries'
import { pathKey, type DeckCategory } from '@/vault'
import { DECKS_LIBRARY } from '@/vault/contrib/decks-queries'
import type { DecksLocation } from './places'
import { currentTimeZone } from '@/vault/local-time'

// Flashcards' menu in the menu bar: the library's categories (submenus, each a place), then the
// packs of the category, each with what is due today. Read in the background from the vault's
// index, again after a card is answered (the event log), so this file loads when the bar is
// shown, never with the module's definition.

const number = (n: number) => n.toLocaleString('pt-BR')

const text = {
  reading: 'Lendo…',
  none: 'Nenhum pacote ainda',
  /** "Python básico, 3 cartões para hoje": a pack and what is due, as said. */
  dueSpoken: (label: string, n: number) =>
    `${label}, ${number(n)} ${n === 1 ? 'cartão para hoje' : 'cartões para hoje'}`,
  /** "Python, 2": a category and how many packs are in it, as said. */
  countSpoken: (label: string, n: number) => `${label}, ${number(n)}`,
}

/** A category of the library as the menu lists it: its categories with packs, then its packs. */
export interface DeckFolderSummary {
  name: string
  /** 'flashcards' or 'flashcards/<folders>'. */
  path: VaultPath
  children: DeckFolderSummary[]
  packs: { dir: VaultPath; title: string; due: number }[]
  /** The packs in it and below it. */
  decks: number
}

export function decksSummary(
  root: DeckCategory,
  decks: readonly { dir: VaultPath; title: string; due: number }[],
): DeckFolderSummary {
  const byDir = new Map(decks.map((deck) => [pathKey(deck.dir), deck]))
  const walk = (category: DeckCategory): DeckFolderSummary => ({
    name: category.name,
    path: category.path,
    children: category.children.map(walk),
    packs: category.decks
      .map((dir) => byDir.get(pathKey(dir)))
      .filter((deck) => deck !== undefined)
      .map(({ dir, title, due }) => ({ dir, title, due })),
    decks: category.totals.decks,
  })
  return walk(root)
}

type Context = ModuleMenuContext<DecksLocation>

function folderEntries(context: Context, folder: DeckFolderSummary): readonly MenuBarEntry[] {
  const folders = folder.children
    .filter((child) => child.decks > 0)
    .map((child) => folderItem(context, child))
  const packs = folder.packs.map((pack) => {
    const item = context.item(`deck:${pack.dir}`, pack.title, { screen: 'pack', dir: pack.dir })
    return pack.due === 0
      ? item
      : withMeta(item, number(pack.due), text.dueSpoken(pack.title, pack.due))
  })
  return context.capped(
    `decks:${folder.path}`,
    [
      ...folders,
      ...(folders.length > 0 && packs.length > 0 ? [separator(`decks:${folder.path}-sep`)] : []),
      ...packs,
    ],
    { screen: 'library', category: folder.path },
  )
}

function folderItem(context: Context, folder: DeckFolderSummary): MenuBarItem {
  const item = context.item(`decks:${folder.path}`, folder.name, {
    screen: 'library',
    category: folder.path,
  })
  return withMeta(
    { ...item, children: () => folderEntries(context, folder) },
    number(folder.decks),
    text.countSpoken(folder.name, folder.decks),
  )
}

export const menu: ModuleMenu<DecksLocation, DeckFolderSummary> = {
  read: async ({ index }) => {
    const library = await index.contribution(
      DECKS_LIBRARY,
      new Date().toISOString(),
      currentTimeZone(),
    )
    return decksSummary(library.root, library.decks)
  },
  // An answer changes what is due.
  log: true,
  entries: (context, library) => {
    if (library === null) return [quiet('decks-loading', text.reading)]
    if (library.decks === 0) return [quiet('decks-none', text.none)]
    return folderEntries(context, library)
  },
}
