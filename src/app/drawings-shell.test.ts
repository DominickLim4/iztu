import { PenTool } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { recentKeyOfRoute } from './commands/findables'
import { topicOfRoute, type FocusCatalog } from './focus-subject'
import { APP_MODULES, startModules } from './modules'
import { companionOf, initialLayout, isNotesArea, openBeside } from './panes/layout'
import { fallbackAfterRemoval } from './panes/removal'
import { paneTitle } from './panes/Workspace'
import { appNavigation, parseHash, routeForFile, routeHref, routeOfPlace } from './router'
import {
  areaOf,
  defaultNavLayout,
  hiddenAreaOf,
  hiddenCommands,
  hideArea,
  navLayoutOf,
} from './shell/nav-model'
import { newMenuGroups, newThings } from './shell/new-items'
import { createProbeModule } from './testing/probe-module'

// Desenhos as the rest of the app knows it, wherever its code lives: the addresses of a drawing and
// what each opens, the area it belongs to, the title of its pane, its place among the notes beside
// a course, what a pane on it does when it goes to the trash, its item in "Novo", the focus
// subject, and that it is no recent entry. Everything is said by address, so nothing here depends
// on how the app keeps a drawing's route.

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules(APP_MODULES)
})
afterEach(() => {
  stop()
})

/** The address the app writes for what `hash` opens. */
const written = (hash: string): string => routeHref(parseHash(hash))

const NO_CATALOG: FocusCatalog = { get: () => null }

describe('the addresses of a drawing', () => {
  it('writes a drawing’s address the way it reads it', () => {
    for (const address of [
      '#/desenhos/drawings/Fluxo%20BFS.excalidraw',
      '#/desenhos/notes/Aula/Quadro.excalidraw',
      '#/desenhos/Solto.excalidraw',
      '#/desenhos/notes/%C3%A1rvore%20%2B%20fila.excalidraw',
    ]) {
      expect(written(address), address).toBe(address)
    }
  })

  it('opens a drawing from the address of any file, from a place and from the navigation', () => {
    expect(written('#/arquivos/drawings/Fila.excalidraw')).toBe(
      '#/desenhos/drawings/Fila.excalidraw',
    )
    expect(written('#/arquivos/drawings/Fila.EXCALIDRAW')).toBe(
      '#/desenhos/drawings/Fila.EXCALIDRAW',
    )
    expect(routeHref(routeForFile('notes/Mapa.excalidraw'))).toBe(
      '#/desenhos/notes/Mapa.excalidraw',
    )
    expect(routeHref(routeOfPlace({ name: 'file', path: 'drawings/Fila.excalidraw' }))).toBe(
      '#/desenhos/drawings/Fila.excalidraw',
    )
    expect(routeHref(routeOfPlace({ name: 'item', path: 'Desenho.excalidraw' }))).toBe(
      '#/desenhos/Desenho.excalidraw',
    )
    expect(appNavigation.href({ name: 'file', path: 'drawings/Fila.excalidraw' })).toBe(
      '#/desenhos/drawings/Fila.excalidraw',
    )
  })

  it('reads a path that is not a drawing’s as the file it is', () => {
    expect(written('#/arquivos/notes/a.png')).toBe('#/arquivos/notes/a.png')
    expect(written('#/arquivos/notes/a.md')).toBe('#/notes/notes/a.md')
  })

  it('is no recent entry of the palette', () => {
    expect(recentKeyOfRoute(parseHash('#/desenhos/drawings/Fila.excalidraw'))).toBeNull()
  })
})

describe('a drawing among the areas', () => {
  it('belongs to Notas, or to the area that keeps its top folder', () => {
    expect(areaOf(parseHash('#/desenhos/drawings/Fila.excalidraw'))).toBe('notes')
    expect(areaOf(parseHash('#/desenhos/Solto.excalidraw'))).toBe('notes')
    expect(areaOf(parseHash('#/desenhos/problems/py/esquema.excalidraw'))).toBe('problems')
    // courses/ is a folder of notes since Cursos' area went (2026-12-19).
    expect(areaOf(parseHash('#/desenhos/courses/py/esquema.excalidraw'))).toBe('notes')
  })

  it('goes with Notas when Notas is hidden: its command, its screen and its item in "Novo"', () => {
    const layout = navLayoutOf(hideArea(defaultNavLayout(), 'notes'))
    const hidden = hiddenCommands(layout)
    expect(hidden.has('drawings.new')).toBe(true)
    expect(hiddenAreaOf(layout, parseHash('#/desenhos/drawings/Fila.excalidraw'))).toBe('notes')
    expect(newThings(hidden)).not.toContain('um desenho')
    expect(newThings(new Set())).toContain('um desenho')
  })

  it('has its item in the first section of "Novo", after the daily note, with its icon', () => {
    const first = newMenuGroups()[0] ?? []
    const at = first.findIndex((item) => item.command === 'drawings.new')
    expect(at).toBeGreaterThan(first.findIndex((item) => item.command === 'notes.daily'))
    expect(first[at]).toMatchObject({ command: 'drawings.new', label: 'Desenho', icon: PenTool })
  })
})

describe('a drawing in a pane', () => {
  it('is titled by its name, without the extension', () => {
    expect(paneTitle(parseHash('#/desenhos/drawings/Fluxo%20BFS.excalidraw'))).toBe('Fluxo BFS')
  })

  it('may stand beside a course, as the notes do', () => {
    stop()
    // A module that shows the places of a course (the probe, for sonda/).
    stop = startModules([...APP_MODULES, createProbeModule({ coursePlaces: true })])
    const drawing = parseHash('#/desenhos/drawings/Fila.excalidraw')
    expect(isNotesArea(drawing)).toBe(true)
    const course = routeOfPlace({ name: 'course', course: 'sonda/py' })
    expect(companionOf(openBeside(initialLayout(course), drawing))).not.toBeNull()
  })

  it('goes back to the notes when it, or its folder, goes to the trash', () => {
    const drawing = parseHash('#/desenhos/notes/Aula/Quadro.excalidraw')
    const back = { name: 'notes', resume: false } as const
    expect(fallbackAfterRemoval(drawing, 'notes/Aula/Quadro.excalidraw')).toEqual(back)
    expect(fallbackAfterRemoval(drawing, 'notes/Aula')).toEqual(back)
    expect(fallbackAfterRemoval(drawing, 'notes/Outra')).toBeNull()
  })
})

describe('a drawing and the focus timer', () => {
  it('is a drawing subject, named by its file', async () => {
    const topic = await topicOfRoute(
      parseHash('#/desenhos/drawings/Fila.excalidraw'),
      NO_CATALOG,
      null,
    )
    expect(topic).toEqual({
      subject: { kind: 'drawing', path: 'drawings/Fila.excalidraw' },
      label: 'Fila',
    })
  })
})
