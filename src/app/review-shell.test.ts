import { Repeat } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getModules } from '@/kernel'
import { recentKeyOfRoute } from './commands/findables'
import { startingArea, tourIdFor, tourOf } from './guides/tours'
import { startModules } from './modules'
import { paneTitle } from './panes/Workspace'
import { parseHash, routeHref } from './router'
import {
  areaCommands,
  areaIcon,
  areaLabel,
  areaOf,
  areaRoute,
  countedName,
  defaultNavLayout,
  hiddenAreaOf,
  hiddenCommands,
  hideArea,
  navLayoutOf,
} from './shell/nav-model'
import { newMenuGroups } from './shell/new-items'
import { allFirstSteps } from './start/first-steps-model'

// Revisão as the rest of the app knows it, wherever its code lives: its addresses and what each
// opens, its area and its place in the navigation, its count, the title of its panes, its guide and
// its first step. Everything is said by address, so nothing here depends on how the app keeps
// Revisão's route.

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules()
})
afterEach(() => {
  stop()
})

/** The address the app writes for what `hash` opens. */
const written = (hash: string): string => routeHref(parseHash(hash))

describe('the addresses of Revisão', () => {
  it('writes the queue and the session started at once the way it reads them', () => {
    expect(written('#/review')).toBe('#/review')
    expect(written('#/review?comecar')).toBe('#/review?comecar')
    expect(written('#/review/')).toBe('#/review')
  })

  it('opens the queue from the navigation', () => {
    expect(routeHref(areaRoute('review'))).toBe('#/review')
  })
})

describe('the area of Revisão', () => {
  it('holds the queue and the session', () => {
    for (const address of ['#/review', '#/review?comecar']) {
      expect(areaOf(parseHash(address)), address).toBe('review')
    }
    expect(areaLabel('review')).toBe('Revisão')
    expect(areaIcon('review')).toBe(Repeat)
  })

  it('stands in Hoje, after Início and Tarefas', () => {
    const today = defaultNavLayout().groups.find((group) => group.id === 'today')
    expect(today?.items).toEqual(['home', 'tasks', 'review'])
  })

  it('takes its two commands with it when it is hidden, and marks its screens as hidden', () => {
    expect(areaCommands('review')).toEqual(['nav.review', 'review.start'])
    const layout = navLayoutOf(hideArea(defaultNavLayout(), 'review'))
    expect([...hiddenCommands(layout)].sort()).toEqual(['nav.review', 'review.start'])
    expect(hiddenAreaOf(layout, parseHash('#/review'))).toBe('review')
    expect(hiddenAreaOf(defaultNavLayout(), parseHash('#/review'))).toBeNull()
  })

  it('says its count after its name', () => {
    expect(countedName('review', 1)).toBe('Revisão, 1 revisão para hoje')
    expect(countedName('review', 4)).toBe('Revisão, 4 revisões para hoje')
  })

  it('offers nothing in "Novo"', () => {
    const commands = newMenuGroups()
      .flat()
      .map((item) => item.command)
    expect(commands.some((command) => command.startsWith('review.'))).toBe(false)
  })
})

describe('a pane on Revisão', () => {
  it('is titled by the area, and is not remembered among the recent entries', () => {
    for (const address of ['#/review', '#/review?comecar']) {
      expect(paneTitle(parseHash(address)), address).toBe('Revisão')
      expect(recentKeyOfRoute(parseHash(address)), address).toBeNull()
    }
  })
})

describe('the guide of Revisão', () => {
  it('is the area’s, and starts by itself on the queue, never on a session started at once', () => {
    expect(tourIdFor(parseHash('#/review'))).toBe('review')
    expect(startingArea(parseHash('#/review'))).toBe('review')
    expect(startingArea(parseHash('#/review?comecar'))).toBeNull()
  })

  it('points at the counts and the start, then says how a review goes and where cards come from', () => {
    const tour = tourOf('review')
    expect(tour.area).toBe('Revisão')
    expect(tour.steps.map(({ title, target, optional }) => [title, target, optional])).toEqual([
      ['O que revisar hoje', 'review-counts', undefined],
      ['Começar', 'review-start', undefined],
      ['Como é uma revisão', null, undefined],
      ['De onde vêm os cartões', null, undefined],
    ])
    expect(tour.steps.map((step) => step.text)).toEqual([
      'Vencidos são cartões que já está na hora de lembrar. Novos ainda não foram vistos. Feitos hoje conta o que você já revisou.',
      'Quando houver algo na fila, clique em Começar revisão ou aperte Enter. Quando não houver, aqui aparece o dia da próxima.',
      'Leia a pergunta, tente lembrar e aperte Espaço para ver a resposta. Depois diga como foi: De novo, Difícil, Bom ou Fácil (teclas 1 a 4).',
      'Dos seus pacotes de flashcards, dos cartões escritos dentro das notas (digite /Cartão numa nota) e dos problemas para refazer. O que você lembra bem volta mais tarde; o que esquece volta logo.',
    ])
  })
})

describe('the first steps', () => {
  it('ask for a review last, after the first note and the first pack, in Revisão’s area', () => {
    expect(allFirstSteps(getModules()).map(({ id, area, order }) => ({ id, area, order }))).toEqual(
      [
        { id: 'note', area: 'notes', order: 10 },
        { id: 'decks', area: 'decks', order: 20 },
        { id: 'review', area: 'review', order: 30 },
      ],
    )
  })
})
