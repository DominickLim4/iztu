import { GalleryVerticalEnd } from 'lucide-react'
import { defineModule, go, type AnyModule } from '@/kernel'
import { DECKS_LIBRARY } from '@/vault/contrib/decks-queries'
import { decksLabels as text, decksTour } from './labels'
import {
  DECKS_FOLDER,
  DECKS_ID,
  categoryOf,
  decksOfPath,
  decksRecentKey,
  decksStartsTour,
  formatDecks,
  libraryPlace,
  parseDecks,
  type DecksLocation,
} from './places'
import { DecksProvider } from './provider'
import { newCategory, newDeck } from './requests'
import { currentTimeZone } from '@/vault/local-time'

// Flashcards (one folder of flashcards/ per pack, in categories) as the app sees it before its
// screens are loaded: where it lives in the address bar, its commands, its place in the
// navigation, in "Novo", in the opening, among the first steps and in the menu bar, its guide, and
// the provider that opens "Novo pacote" and "Nova categoria" from anywhere. The screens come on
// demand from ./route. This file stays light: it never imports ./index, the screens, ./strings,
// the dialogs nor the menu.
//
// A pane on Flashcards is titled by the area, as before: no `title`. Each category and each pack
// is its own screen: no `screen`.

export { DECKS_ID, type DecksLocation } from './places'

export const decksModule: AnyModule = defineModule<DecksLocation>({
  id: DECKS_ID,
  label: text.name,
  route: {
    location: {
      slug: DECKS_FOLDER,
      parse: parseDecks,
      format: formatDecks,
      recentKey: decksRecentKey,
      startsTour: decksStartsTour,
      ofPath: decksOfPath,
    },
    load: () => import('./route').then((loaded) => ({ Screen: loaded.DecksRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  provider: { Provider: DecksProvider },
  nav: {
    group: 'library',
    order: 40,
    icon: GalleryVerticalEnd,
    opening: { order: 40, text: text.opening },
  },
  catalog: {
    // A pack found by name opens on its page: what this area shows of its deck.md.
    deck: {
      label: text.found,
      icon: GalleryVerticalEnd,
      place: (entry) => ({ name: 'item', path: entry.path }),
    },
  },
  menu: () => import('./menu'),
  commands: [
    {
      id: 'nav.decks',
      title: text.goDecks,
      group: 'navigation',
      area: true,
      keywords: text.keywords['nav.decks'],
      run: () => {
        go(libraryPlace())
      },
    },
    {
      // In the category the focused pane shows (its library's, or its pack's); the top elsewhere.
      id: 'decks.new',
      title: text.newDeck,
      area: true,
      keywords: text.keywords['decks.new'],
      run: (context) => {
        newDeck(categoryOf(context.here()))
      },
    },
    {
      id: 'decks.newCategory',
      title: text.newCategory,
      area: true,
      keywords: text.keywords['decks.newCategory'],
      run: (context) => {
        newCategory(categoryOf(context.here()))
      },
    },
  ],
  create: [
    {
      command: 'decks.new',
      label: text.newItem,
      section: 1,
      order: 60,
      thing: text.thing,
    },
  ],
  // The id stays 'decks', the area's: the guide a device has seen stays seen.
  tour: { steps: decksTour },
  // Between the first note (10) and the first review (30): a pack exists in the library.
  firstSteps: [
    {
      id: DECKS_ID,
      label: text.firstStep,
      order: 20,
      command: 'decks.new',
      done: async (index) => {
        const library = await index.contribution(
          DECKS_LIBRARY,
          new Date().toISOString(),
          currentTimeZone(),
        )
        return library.decks.length > 0
      },
    },
  ],
  folders: [DECKS_FOLDER],
})
