import { FileUp, GraduationCap } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { StudyStep } from '@/features/study'
import type { VaultPath } from '@/platform/types'
import {
  pathKey,
  type CatalogEntry,
  type IndexedCourse,
  type IndexedLesson,
  type VaultIndex,
} from '@/vault'
import { recentKeyOf, recentKeyOfRoute, routeOf } from './commands/findables'
import { topicOfRoute, type FocusCatalog } from './focus-subject'
import { startingArea, tourIdFor, tourOf } from './guides/tours'
import { startModules } from './modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { companionOf, companionShown, initialLayout, openBeside } from './panes/layout'
import { fallbackAfterRemoval } from './panes/removal'
import { paneTitle, screenOf } from './panes/Workspace'
import { historyPlace } from '@/features/profile/history-place'
import {
  appNavigation,
  parseHash,
  placeOfRoute,
  routeForFile,
  routeHref,
  routeOfPlace,
  type Route,
} from './router'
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
import { newMenuGroups } from './shell/new-items'
import { showsStep, stepPlace } from '@/features/study/steps'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'

// Cursos as the rest of the app knows it, wherever its code lives: its addresses and what each
// opens, its area, the title and the screen of its panes, its recent entries, its two guides, and
// where the other areas (the palette, Perfil, Estudar agora, the focus timer, the panes) send to a
// course or read one. Everything is said by address, so nothing here depends on how the app keeps
// a course's route.

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules(APP_MODULES)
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

describe('the addresses of Cursos', () => {
  it('writes each place the way it reads it', () => {
    for (const address of [
      '#/courses',
      '#/courses?categoria=Backend%2FPython',
      '#/courses?categoria=Ci%C3%AAncia+de+dados',
      '#/courses?sem-categoria',
      '#/courses/Grafos%20em%20Python',
      '#/courses/Grafos%20em%20Python/01-introdu%C3%A7%C3%A3o',
      '#/courses/py/aulas%2F02%20la%C3%A7os',
      '#/courses/py?modulo=Fun%C3%A7%C3%B5es+%26+mais',
      '#/courses/py?escrever',
      '#/courses/py/01-intro?escrever',
      '#/courses/py?modulo=Base&escrever',
    ]) {
      expect(written(address), address).toBe(address)
    }
  })

  it('reads an address written another way as the same place', () => {
    expect(written('#/courses/')).toBe('#/courses')
    expect(written('#/courses/py/')).toBe('#/courses/py')
    expect(written('#/courses/py/01-intro/')).toBe('#/courses/py/01-intro')
    expect(written('#/courses?categoria=Backend/Python')).toBe(
      '#/courses?categoria=Backend%2FPython',
    )
    expect(written('#/courses?categoria=%20Backend%20/%20Python%20')).toBe(
      '#/courses?categoria=Backend%2FPython',
    )
    expect(written('#/courses/py?modulo=%20Base%20')).toBe('#/courses/py?modulo=Base')
    expect(written('#/courses/py/?modulo=Base')).toBe('#/courses/py?modulo=Base')
    // The order of the two marks is the app's, whatever was typed; a value on the flag is ignored.
    expect(written('#/courses/py?escrever&modulo=Base')).toBe('#/courses/py?modulo=Base&escrever')
    expect(written('#/courses/py?escrever=0&modulo=Base')).toBe('#/courses/py?modulo=Base&escrever')
    expect(written('#/courses/py/01-intro?escrever=sim')).toBe('#/courses/py/01-intro?escrever')
  })

  it('leaves out what it does not understand, and falls back to the course or to the list', () => {
    // An unknown mark, an empty or a huge module: the course, as it is without them.
    expect(written('#/courses/py?outro=1')).toBe('#/courses/py')
    expect(written('#/courses/py?modulo=')).toBe('#/courses/py')
    expect(written(`#/courses/py?modulo=${'a'.repeat(301)}`)).toBe('#/courses/py')
    // A lesson that cannot be read, is blank or huge: the course's presentation.
    expect(written('#/courses/py/%E0%A4%A')).toBe('#/courses')
    expect(written('#/courses/py/%20')).toBe('#/courses/py')
    expect(written(`#/courses/py/${'a'.repeat(301)}`)).toBe('#/courses/py')
    // A folder that is not one folder of courses/: the list.
    expect(written('#/courses/a%2Fb')).toBe('#/courses')
    expect(written('#/courses/..')).toBe('#/courses')
    expect(written('#/courses/../x')).toBe('#/courses')
    // A category that is not one: the whole list.
    for (const wrong of ['?categoria=', '?categoria=a//b', '?categoria=a/b/c/d/e', '?outro=1']) {
      expect(written(`#/courses${wrong}`), wrong).toBe('#/courses')
    }
  })

  it('opens the list of courses from the navigation', () => {
    expect(routeHref(areaRoute('courses'))).toBe('#/courses')
  })
})

describe('the area of Cursos', () => {
  const places = [
    '#/courses',
    '#/courses?categoria=Backend%2FPython',
    '#/courses/py',
    '#/courses/py/01-intro',
    '#/courses/py/01-intro?escrever',
  ]

  it('holds its list, a course, a lesson read or written, and the files of courses/', () => {
    for (const address of places) expect(areaOf(parseHash(address)), address).toBe('courses')
    expect(areaOf(parseHash('#/notes/courses/py/01-intro.md'))).toBe('courses')
    expect(areaOf(parseHash('#/arquivos/courses/py/assets/a.png'))).toBe('courses')
    expect(areaOf(routeForFile('Courses/py/esquema.excalidraw'))).toBe('courses')
    expect(areaLabel('courses')).toBe('Cursos')
    expect(areaIcon('courses')).toBe(GraduationCap)
  })

  it('takes three commands with it when it is hidden, and marks its screens as hidden', () => {
    expect(areaCommands('courses')).toEqual(['nav.courses', 'courses.new', 'courses.import'])
    const layout = navLayoutOf(hideArea(defaultNavLayout(), 'courses'))
    expect([...hiddenCommands(layout)].sort()).toEqual(
      ['courses.import', 'courses.new', 'nav.courses'].sort(),
    )
    for (const address of [...places, '#/notes/courses/py/01-intro.md']) {
      expect(hiddenAreaOf(layout, parseHash(address)), address).toBe('courses')
    }
    expect(hiddenAreaOf(defaultNavLayout(), parseHash('#/courses/py'))).toBeNull()
  })

  it('offers "Curso" and "Importar curso ou problema…" in "Novo", each with its icon', () => {
    const items = newMenuGroups().flat()
    expect(items.find((item) => item.command === 'courses.new')).toEqual({
      command: 'courses.new',
      label: 'Curso',
      icon: GraduationCap,
    })
    expect(items.find((item) => item.command === 'courses.import')).toEqual({
      command: 'courses.import',
      label: 'Importar curso ou problema…',
      icon: FileUp,
    })
    // The second section: the course among what is made there, the import last.
    const made = newMenuGroups()[1]?.map((item) => item.command) ?? []
    expect(made.indexOf('courses.new')).toBeGreaterThan(made.indexOf('problems.new'))
    expect(made.indexOf('courses.new')).toBeLessThan(made.indexOf('tracks.new'))
    expect(made.at(-1)).toBe('courses.import')
  })
})

describe('a pane on Cursos', () => {
  it('is titled by the area, on the list and on a course alike', () => {
    for (const address of [
      '#/courses',
      '#/courses?sem-categoria',
      '#/courses/Grafos',
      '#/courses/Grafos/01',
      '#/courses/Grafos/01?escrever',
    ]) {
      expect(paneTitle(parseHash(address)), address).toBe('Cursos')
    }
  })

  it('keeps one screen for a course, whatever lesson, module or mode it shows', () => {
    const course = screenOf(parseHash('#/courses/py'))
    for (const address of [
      '#/courses/py/01-intro',
      '#/courses/py/02-lacos',
      '#/courses/py/01-intro?escrever',
      '#/courses/py?modulo=Base',
      '#/courses/py?escrever',
    ]) {
      expect(screenOf(parseHash(address)), address).toBe(course)
    }
    // Another course is another screen; so is the list, and each category of the list.
    expect(screenOf(parseHash('#/courses/go'))).not.toBe(course)
    expect(screenOf(parseHash('#/courses'))).not.toBe(course)
    expect(screenOf(parseHash('#/courses?categoria=Backend'))).not.toBe(
      screenOf(parseHash('#/courses')),
    )
    expect(screenOf(parseHash('#/courses?categoria=Backend'))).not.toBe(
      screenOf(parseHash('#/courses?sem-categoria')),
    )
  })

  it('goes back to the list when its course goes to the trash, and only then', () => {
    const after = (address: string, removed: VaultPath) =>
      hrefOf(fallbackAfterRemoval(parseHash(address), removed))
    for (const address of [
      '#/courses/Grafos',
      '#/courses/grafos/01',
      '#/courses/Grafos/01?escrever',
      '#/courses/Grafos?modulo=Base',
    ]) {
      expect(after(address, 'courses/Grafos'), address).toBe('#/courses')
      // The whole folder of courses, too.
      expect(after(address, 'courses'), address).toBe('#/courses')
    }
    // Another course, the list, and a lesson's file removed alone: the pane stays.
    expect(after('#/courses/Grafos%202', 'courses/Grafos')).toBeNull()
    expect(after('#/courses', 'courses/Grafos')).toBeNull()
    expect(after('#/courses/Grafos/01', 'courses/Grafos/01.md')).toBeNull()
  })

  it('takes the notes beside it on a course, read or written, never on the list', () => {
    const notes: Route = { name: 'notes', resume: false }
    const pair = (address: string, other: Route = notes) =>
      openBeside(initialLayout(parseHash(address)), other)
    for (const address of [
      '#/courses/py',
      '#/courses/py/01-intro',
      '#/courses/py/01-intro?escrever',
    ]) {
      const layout = pair(address)
      expect(companionOf(layout)?.notesSide, address).toBe('right')
      expect(companionOf(layout)?.course.id, address).toBe(layout.panes[0]?.id)
      expect(companionShown(layout, 2), address).toBe(true)
      expect(companionShown(layout, 1), address).toBe(false)
    }
    // A note, a file and the trash are the notes area; the course may be the second pane.
    expect(companionOf(pair('#/courses/py', parseHash('#/notes/notes/Grafos.md')))).not.toBeNull()
    expect(companionOf(pair('#/courses/py', parseHash('#/notes?lixeira')))).not.toBeNull()
    expect(
      companionOf(openBeside(initialLayout(notes), parseHash('#/courses/py')))?.notesSide,
    ).toBe('left')
    expect(companionOf(pair('#/courses'))).toBeNull()
    expect(companionOf(pair('#/courses?categoria=Backend'))).toBeNull()
    expect(companionOf(pair('#/courses/py', parseHash('#/courses/go')))).toBeNull()
    expect(companionOf(pair('#/courses/py', { name: 'home' }))).toBeNull()
  })
})

describe('what was opened last', () => {
  it('remembers a course and a lesson, each once, however they were shown', () => {
    expect(recentKeyOfRoute(parseHash('#/courses/Grafos'))).toBe('course:courses/grafos')
    expect(recentKeyOfRoute(parseHash('#/courses/Grafos?modulo=Base'))).toBe(
      'course:courses/grafos',
    )
    expect(recentKeyOfRoute(parseHash('#/courses/Grafos?escrever'))).toBe('course:courses/grafos')
    expect(recentKeyOfRoute(parseHash('#/courses/Grafos/01-Intro'))).toBe(
      'lesson:courses/grafos#01-intro',
    )
    expect(recentKeyOfRoute(parseHash('#/courses/grafos/01-intro?escrever'))).toBe(
      'lesson:courses/grafos#01-intro',
    )
  })

  it('does not remember the list', () => {
    expect(recentKeyOfRoute(parseHash('#/courses'))).toBeNull()
    expect(recentKeyOfRoute(parseHash('#/courses?categoria=Backend'))).toBeNull()
  })
})

describe('the palette', () => {
  const course: CatalogEntry = {
    kind: 'course',
    path: 'courses/Grafos em Python/course.md',
    dir: 'courses/Grafos em Python',
    title: 'Grafos',
  }
  const lesson: CatalogEntry = {
    kind: 'lesson',
    path: 'courses/Grafos em Python/01-Intro.md',
    dir: 'courses/Grafos em Python',
    target: '01-Intro',
    title: 'Introdução',
    context: 'Grafos',
  }

  it('opens a course on its screen and a lesson in its course', () => {
    expect(routeHref(routeOf(course))).toBe('#/courses/Grafos%20em%20Python')
    expect(routeHref(routeOf(lesson))).toBe('#/courses/Grafos%20em%20Python/01-Intro')
  })

  it('knows them as the entries opened at those addresses', () => {
    expect(recentKeyOf(course)).toBe('course:courses/grafos em python')
    expect(recentKeyOf(lesson)).toBe('lesson:courses/grafos em python#01-intro')
    expect(recentKeyOfRoute(parseHash('#/courses/Grafos%20em%20Python'))).toBe(recentKeyOf(course))
    expect(recentKeyOfRoute(parseHash('#/courses/Grafos%20em%20Python/01-Intro'))).toBe(
      recentKeyOf(lesson),
    )
  })
})

describe('the guides of Cursos', () => {
  it('are two: the list’s, and the course screen’s own', () => {
    expect(tourIdFor(parseHash('#/courses'))).toBe('courses')
    expect(tourIdFor(parseHash('#/courses?sem-categoria'))).toBe('courses')
    // A lesson opened as a note is in the area, without the course screen.
    expect(tourIdFor(parseHash('#/notes/courses/py/01-intro.md'))).toBe('courses')
    for (const address of ['#/courses/py', '#/courses/py/01-intro', '#/courses/py?escrever']) {
      expect(tourIdFor(parseHash(address)), address).toBe('course')
    }
  })

  it('start by themselves on the list and on a course, never over a lesson’s note', () => {
    expect(startingArea(parseHash('#/courses'))).toBe('courses')
    expect(startingArea(parseHash('#/courses?categoria=Backend'))).toBe('courses')
    for (const address of ['#/courses/py', '#/courses/py/01-intro', '#/courses/py/01?escrever']) {
      expect(startingArea(parseHash(address)), address).toBe('course')
    }
    expect(startingArea(parseHash('#/notes/courses/py/01-intro.md'))).toBeNull()
  })

  it('point the list’s guide at the list, "Novo curso" and the menu, then say how to study', () => {
    const tour = tourOf('courses')
    expect(tour.area).toBe('Cursos')
    expect(tour.steps.map(({ title, target, optional }) => [title, target, optional])).toEqual([
      ['Seus cursos', 'courses-list', undefined],
      ['Montar um curso', 'courses-new', undefined],
      ['Já tem um curso pronto?', 'courses-more', undefined],
      ['Estudar um curso', null, undefined],
    ])
  })

  it('point the course screen’s guide at the topics, their toggle, the mode and the steps', () => {
    const tour = tourOf('course')
    expect(tour.area).toBe('Curso')
    expect(tour.steps.map(({ target, optional }) => [target, optional])).toEqual([
      ['course-topics', undefined],
      ['course-topics-toggle', undefined],
      ['course-mode', true],
      ['course-steps', true],
    ])
    expect(tour.steps[0]?.title).toBe('As aulas do curso')
    expect(tour.steps.every((step) => step.title !== '' && step.text !== '')).toBe(true)
  })
})

describe('the places of a course for the other areas', () => {
  it('are addresses of Cursos: a lesson in its course, a course at a section', () => {
    expect(appNavigation.href({ name: 'lesson', course: 'courses/py', lesson: 'aulas/02' })).toBe(
      '#/courses/py/aulas%2F02',
    )
    expect(appNavigation.href({ name: 'course', course: 'courses/Py 3' })).toBe('#/courses/Py%203')
    expect(appNavigation.href({ name: 'course', course: 'courses/py', module: 'Base' })).toBe(
      '#/courses/py?modulo=Base',
    )
  })

  it('send Perfil’s history to the course, from its folder or from its course.md', () => {
    const open = (path: VaultPath) => hrefOf(routeOfHistory({ kind: 'course', path, title: 'Py' }))
    expect(open('courses/Py 3')).toBe('#/courses/Py%203')
    expect(open('courses/Py 3/course.md')).toBe('#/courses/Py%203')
    // A lesson of the history is a note (which leads to its course once it is known as one).
    expect(
      hrefOf(routeOfHistory({ kind: 'lesson', path: 'courses/Py 3/01-a.md', title: 'Variáveis' })),
    ).toBe('#/notes/courses/Py%203/01-a.md')
  })
})

describe('a lesson’s step of Estudar agora', () => {
  const step: StudyStep = {
    kind: 'lesson',
    dir: 'courses/Py 3',
    course: 'Python',
    target: '01-a',
    path: 'courses/Py 3/01-a.md',
    title: 'Variáveis',
  }

  it('is done on the lesson, in its course', () => {
    const place = stepPlace(step)
    expect(hrefOf(place === null ? null : routeOfPlace(place))).toBe('#/courses/Py%203/01-a')
  })

  it('is shown by that lesson, read or written, and by nothing else', () => {
    expect(showsStep(placeOfRoute(parseHash('#/courses/Py%203/01-a')), step)).toBe(true)
    expect(showsStep(placeOfRoute(parseHash('#/courses/py%203/01-a')), step)).toBe(true)
    expect(showsStep(placeOfRoute(parseHash('#/courses/Py%203/01-a?escrever')), step)).toBe(true)
    expect(showsStep(placeOfRoute(parseHash('#/courses/Py%203/02-b')), step)).toBe(false)
    expect(showsStep(placeOfRoute(parseHash('#/courses/Py%203')), step)).toBe(false)
    expect(showsStep(placeOfRoute(parseHash('#/courses/Outro/01-a')), step)).toBe(false)
    expect(showsStep(placeOfRoute(parseHash('#/courses')), step)).toBe(false)
    expect(showsStep(placeOfRoute(parseHash('#/notes/courses/Py%203/01-a.md')), step)).toBe(false)
  })
})

describe('the focus subject of a course', () => {
  const LESSON = 'courses/Py 3/01-a.md'
  const COURSE = 'courses/Py 3/course.md'
  const lesson = { target: '01-a', path: LESSON, id: 'l-a', title: 'Variáveis' } as IndexedLesson
  const course = {
    dir: 'courses/Py 3',
    path: COURSE,
    id: 'c-py',
    title: 'Python',
    lessons: [lesson],
  } as IndexedCourse

  /** The typed notes once they are read: the titles of the course and of its lesson. */
  const known: FocusCatalog = {
    get: (path) =>
      pathKey(path) === pathKey(LESSON)
        ? { type: 'lesson', title: 'Variáveis' }
        : pathKey(path) === pathKey(COURSE)
          ? { type: 'course', title: 'Python' }
          : null,
  }
  const unread: FocusCatalog = { get: () => null }
  /** An index that knows the course (and, unless `lessons` says otherwise, its lesson). */
  const indexOf = (lessons: IndexedLesson[] = [lesson]) =>
    ({
      contribution: (query: unknown) =>
        Promise.resolve(query === COURSES_LIST ? [{ ...course, lessons }] : []),
      note: (path: VaultPath) =>
        Promise.resolve(pathKey(path) === pathKey(COURSE) ? { id: 'c-py' } : null),
    }) as unknown as VaultIndex
  const index = indexOf()

  it('is the lesson, by its note and its id, on its course’s screen, read or written', async () => {
    for (const address of ['#/courses/Py%203/01-a', '#/courses/Py%203/01-a?escrever']) {
      expect(await topicOfRoute(parseHash(address), known, index), address).toEqual({
        subject: { kind: 'lesson', id: 'l-a', path: LESSON },
        label: 'Variáveis',
      })
    }
  })

  it('is the course, by its course.md and its id, on its presentation', async () => {
    for (const address of ['#/courses/Py%203', '#/courses/Py%203?modulo=Base']) {
      expect(await topicOfRoute(parseHash(address), known, index), address).toEqual({
        subject: { kind: 'course', id: 'c-py', path: COURSE },
        label: 'Python',
      })
    }
  })

  it('is the course while the lesson is not known, named by its file until its title is', async () => {
    expect(await topicOfRoute(parseHash('#/courses/Py%203/01-a'), unread, indexOf([]))).toEqual({
      subject: { kind: 'course', id: 'c-py', path: COURSE },
      label: 'course',
    })
    // A lesson the outline does not have: the course.
    expect(await topicOfRoute(parseHash('#/courses/Py%203/99-z'), known, index)).toEqual({
      subject: { kind: 'course', id: 'c-py', path: COURSE },
      label: 'Python',
    })
  })

  it('is a course without an id when the index does not know the folder', async () => {
    expect(await topicOfRoute(parseHash('#/courses/Outro'), known, index)).toEqual({
      subject: { kind: 'course', path: 'courses/Outro/course.md' },
      label: 'course',
    })
  })

  it('is the lesson from its note, and the course from its course.md, opened as notes', async () => {
    expect(await topicOfRoute(parseHash('#/notes/courses/Py%203/01-a.md'), known, index)).toEqual({
      subject: { kind: 'lesson', id: 'l-a', path: LESSON },
      label: 'Variáveis',
    })
    expect(await topicOfRoute(parseHash('#/notes/courses/Py%203/course.md'), known, index)).toEqual(
      { subject: { kind: 'course', id: 'c-py', path: COURSE }, label: 'Python' },
    )
  })

  it('is nothing on the list', async () => {
    expect(await topicOfRoute(parseHash('#/courses'), known, index)).toBeNull()
    expect(await topicOfRoute(parseHash('#/courses?categoria=Backend'), known, index)).toBeNull()
  })
})
