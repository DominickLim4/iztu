import { GalleryVerticalEnd } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CatalogEntry } from '@/vault'
import { recentKeyOf, recentKeyOfRoute, routeOf } from './commands/findables'
import { startingArea, tourIdFor, tourOf } from './guides/tours'
import { startModules } from './modules'
import { openingBalloons } from './opening/Opening'
import { paneTitle } from './panes/Workspace'
import { historyPlace } from '@/features/profile/history-place'
import { parseHash, routeForFile, routeHref, routeOfPlace, type Route } from './router'
import {
  areaCommands,
  areaIcon,
  areaLabel,
  areaOf,
  areaRoute,
  defaultNavLayout,
  hiddenAreaOf,
  hiddenCommands,
  hideArea,
  navLayoutOf,
} from './shell/nav-model'
import { newMenuGroups, newThings } from './shell/new-items'

// Flashcards as the rest of the app knows it, wherever its code lives: its addresses and what each
// opens, its area and its place in the navigation, in "Novo" and in the opening, the title of its
// panes, its recent entries, its guide, and where the palette and Perfil send to a pack. Everything
// is said by address, so nothing here depends on how the app keeps a pack's route.

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules()
})
afterEach(() => {
  stop()
})

/** The address the app writes for what `hash` opens. */
const written = (hash: string): string => routeHref(parseHash(hash))

const hrefOf = (route: Route | null): string | null => (route === null ? null : routeHref(route))

/** Where an item of Perfil's history opens, as a route of the app. */
const routeOfHistory = (item: Parameters<typeof historyPlace>[0]): Route | null => {
  const place = historyPlace(item)
  return place === null ? null : routeOfPlace(place)
}

describe('the addresses of Flashcards', () => {
  it('writes each place the way it reads it', () => {
    for (const address of [
      '#/flashcards',
      '#/flashcards/c/Idiomas',
      '#/flashcards/c/Programa%C3%A7%C3%A3o/Python',
      '#/flashcards/p/Solto',
      '#/flashcards/p/Idiomas/Verbos%20irregulares',
      '#/flashcards/p/Programa%C3%A7%C3%A3o/Python/B%C3%A1sico',
    ]) {
      expect(written(address), address).toBe(address)
    }
  })

  it('reads an address written another way as the same place', () => {
    expect(written('#/flashcards/')).toBe('#/flashcards')
    expect(written('#/flashcards/c/Idiomas/')).toBe('#/flashcards/c/Idiomas')
    expect(written('#/flashcards/p/Idiomas/Verbos/')).toBe('#/flashcards/p/Idiomas/Verbos')
  })

  it('falls back to the top of the library for a category or a pack that is not one', () => {
    for (const wrong of [
      '#/flashcards/c/',
      '#/flashcards/c/..',
      '#/flashcards/c/%E0%A4%A',
      '#/flashcards/p/',
      '#/flashcards/p/..',
      '#/flashcards/p/../x',
      '#/flashcards/p/%E0%A4%A',
    ]) {
      expect(written(wrong), wrong).toBe('#/flashcards')
    }
  })

  it('opens the top of the library for anything else below its segment', () => {
    // Before it was a module, '#/flashcards/x' opened Início (an accepted difference, as with
    // every area that became one); and the part after '?' was read as part of the pack's name.
    expect(written('#/flashcards/x')).toBe('#/flashcards')
    expect(written('#/flashcards?x=1')).toBe('#/flashcards')
    expect(written('#/flashcards/p/Solto?x=1')).toBe('#/flashcards/p/Solto')
  })

  it('opens the top of the library from the navigation', () => {
    expect(routeHref(areaRoute('decks'))).toBe('#/flashcards')
  })
})

describe('the area of Flashcards', () => {
  const places = [
    '#/flashcards',
    '#/flashcards/c/Idiomas',
    '#/flashcards/p/Idiomas/Verbos',
    '#/flashcards/p/Solto',
  ]

  it('holds the library, a category, a pack and the files of flashcards/', () => {
    for (const address of places) expect(areaOf(parseHash(address)), address).toBe('decks')
    expect(areaOf(parseHash('#/notes/flashcards/Idiomas/Verbos/deck.md'))).toBe('decks')
    expect(areaOf(routeForFile('flashcards/Idiomas/Verbos/media/a.png'))).toBe('decks')
    expect(areaLabel('decks')).toBe('Flashcards')
    expect(areaIcon('decks')).toBe(GalleryVerticalEnd)
  })

  it('stands in the library, after Roadmaps and before Leituras', () => {
    const library = defaultNavLayout().groups.find((group) => group.id === 'library')
    expect(library?.items).toEqual([
      'notes',
      'courses',
      'tracks',
      'decks',
      'readings',
      'graph',
      'boards',
    ])
  })

  it('takes three commands with it when it is hidden, and marks its screens as hidden', () => {
    expect(areaCommands('decks')).toEqual(['nav.decks', 'decks.new', 'decks.newCategory'])
    const layout = navLayoutOf(hideArea(defaultNavLayout(), 'decks'))
    expect([...hiddenCommands(layout)].sort()).toEqual(
      ['decks.new', 'decks.newCategory', 'nav.decks'].sort(),
    )
    for (const address of [...places, '#/notes/flashcards/Idiomas/Verbos/deck.md']) {
      expect(hiddenAreaOf(layout, parseHash(address)), address).toBe('decks')
    }
    expect(hiddenAreaOf(defaultNavLayout(), parseHash('#/flashcards/p/Solto'))).toBeNull()
  })

  it('offers "Pacote de flashcards" in "Novo", after Roadmap and before the import', () => {
    const items = newMenuGroups().flat()
    expect(items.find((item) => item.command === 'decks.new')).toEqual({
      command: 'decks.new',
      label: 'Pacote de flashcards',
      icon: GalleryVerticalEnd,
    })
    const made = newMenuGroups()[1]?.map((item) => item.command) ?? []
    expect(made.indexOf('decks.new')).toBe(made.indexOf('tracks.new') + 1)
    expect(made.indexOf('decks.new')).toBe(made.indexOf('courses.import') - 1)
    // Início's guide names what it makes, in that order, and not once the area is hidden.
    expect(newThings(new Set())).toContain('um pacote de flashcards')
    expect(newThings(new Set(['decks.new']))).not.toContain('um pacote de flashcards')
  })

  it('has its balloon in the opening, after Roadmaps and before Problemas', () => {
    const balloons = openingBalloons()
    const at = balloons.findIndex((balloon) => balloon.area === 'decks')
    expect(balloons[at]).toEqual({
      area: 'decks',
      text: 'Memorize com cartões de pergunta e resposta.',
    })
    expect(balloons.map((balloon) => balloon.area)).toEqual([
      'notes',
      'courses',
      'tracks',
      'decks',
      'problems',
      'tasks',
      'blog',
    ])
  })
})

describe('a pane on Flashcards', () => {
  it('is titled by the area, on the library and on a pack alike', () => {
    for (const address of ['#/flashcards', '#/flashcards/c/Idiomas', '#/flashcards/p/Solto']) {
      expect(paneTitle(parseHash(address)), address).toBe('Flashcards')
    }
  })
})

describe('what was opened last', () => {
  it('remembers a pack, never the library nor a category', () => {
    expect(recentKeyOfRoute(parseHash('#/flashcards/p/Idiomas/Verbos'))).toBe(
      'deck:flashcards/idiomas/verbos',
    )
    expect(recentKeyOfRoute(parseHash('#/flashcards'))).toBeNull()
    expect(recentKeyOfRoute(parseHash('#/flashcards/c/Idiomas'))).toBeNull()
  })
})

describe('the palette and Perfil', () => {
  const deck: CatalogEntry = {
    kind: 'deck',
    path: 'flashcards/Idiomas/Verbos irregulares/deck.md',
    dir: 'flashcards/Idiomas/Verbos irregulares',
    title: 'Verbos',
  }

  it('open a pack on its page, known as the entry opened at that address', () => {
    expect(routeHref(routeOf(deck))).toBe('#/flashcards/p/Idiomas/Verbos%20irregulares')
    expect(recentKeyOf(deck)).toBe('deck:flashcards/idiomas/verbos irregulares')
    expect(recentKeyOfRoute(parseHash('#/flashcards/p/Idiomas/Verbos%20irregulares'))).toBe(
      recentKeyOf(deck),
    )
  })

  it('send Perfil’s history to a pack, from its folder or from a card of its deck.md', () => {
    expect(
      hrefOf(routeOfHistory({ kind: 'deck', path: 'flashcards/Idiomas/Verbos', title: 'Verbos' })),
    ).toBe('#/flashcards/p/Idiomas/Verbos')
    expect(
      hrefOf(
        routeOfHistory({ kind: 'card', path: 'flashcards/Idiomas/Verbos/deck.md', title: 'go' }),
      ),
    ).toBe('#/flashcards/p/Idiomas/Verbos')
    // A card written in a note opens the note.
    expect(hrefOf(routeOfHistory({ kind: 'card', path: 'notes/Inglês.md', title: 'go' }))).toBe(
      '#/notes/notes/Ingl%C3%AAs.md',
    )
  })
})

describe('the guide of Flashcards', () => {
  it('is the area’s, on the library, a category and a pack', () => {
    for (const address of ['#/flashcards', '#/flashcards/c/Idiomas', '#/flashcards/p/Solto']) {
      expect(tourIdFor(parseHash(address)), address).toBe('decks')
    }
  })

  it('starts by itself on the library and its categories, never on a pack', () => {
    expect(startingArea(parseHash('#/flashcards'))).toBe('decks')
    expect(startingArea(parseHash('#/flashcards/c/Idiomas'))).toBe('decks')
    expect(startingArea(parseHash('#/flashcards/p/Solto'))).toBeNull()
  })

  it('points at the library, "Novo pacote", the search and the menu, then says how to study', () => {
    const tour = tourOf('decks')
    expect(tour.area).toBe('Flashcards')
    expect(tour.steps.map(({ title, target, optional }) => [title, target, optional])).toEqual([
      ['Pacotes de cartões', 'decks-library', undefined],
      ['Novo pacote', 'decks-new', undefined],
      ['Buscar', 'decks-search', undefined],
      ['Categorias', 'decks-more', undefined],
      ['Estudar', null, undefined],
    ])
    expect(tour.steps.map((step) => step.text)).toEqual([
      'Cada pacote junta cartões de um assunto: a pergunta na frente, a resposta no verso. Os pacotes moram em categorias, como Programação › Python.',
      'Dê um nome, escolha uma cor e comece a escrever os cartões.',
      'Quando os pacotes forem muitos, busque pelo título aqui.',
      'No menu ⋯, Nova categoria cria um lugar para agrupar pacotes do mesmo assunto.',
      'Abra um pacote e clique em Estudar. Espaço vira o cartão; depois diga se acertou ou errou (teclas 1 e 2). Os cartões também entram na Revisão do dia.',
    ])
  })
})
