import { useMemo } from 'react'
import { placeHref, useModuleHost, usePane, type ScreenProps } from '@/kernel'
import { LibraryScreen } from './LibraryScreen'
import { PackScreen } from './PackScreen'
import { libraryPlace, packPlace, type DecksLocation } from './places'
import { newCategory, newDeck } from './requests'
import type { DecksServices } from './services'

// Flashcards' screens in a pane, loaded on first use: the library at a category, or a pack's page
// and its study sessions. Their navigation stays in the pane (or goes beside it with the
// modifier); the dialogs that make a pack or a category are the provider's.

/** The last name of a folder: what the trash says it moved. */
const nameOf = (dir: string): string => dir.slice(dir.lastIndexOf('/') + 1)

function useDecksServices(): DecksServices {
  const pane = usePane()
  const host = useModuleHost()
  return useMemo<DecksServices>(
    () => ({
      categoryHref: (path) => placeHref(libraryPlace(path)),
      deckHref: (dir) => placeHref(packPlace(dir)),
      openCategory: (path, beside = false) => {
        pane.go(libraryPlace(path), { beside })
      },
      openDeck: (dir, beside = false, options) => {
        pane.go(packPlace(dir), beside ? { beside } : { replace: options?.replace === true })
      },
      openFile: (path, beside = false) => {
        pane.go({ name: 'note', path }, { beside })
      },
      recordReview: (input, at) =>
        host.record((log, device) => log.newReviewEvent(input, device, at)),
      trashDeck: async (dir) => (await host.trash(dir, nameOf(dir))).ok,
      announce: (message, tone = 'positive') => {
        host.announce(message, tone)
      },
      newDeck,
      newCategory,
    }),
    [host, pane],
  )
}

export function DecksRoute({ location, headingRef }: ScreenProps<DecksLocation>) {
  const services = useDecksServices()
  if (location.screen === 'library') {
    return (
      <LibraryScreen category={location.category} headingRef={headingRef} services={services} />
    )
  }
  return (
    <PackScreen key={location.dir} dir={location.dir} headingRef={headingRef} services={services} />
  )
}
