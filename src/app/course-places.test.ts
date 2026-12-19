import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { StudyStep } from '@/features/study'
import type { IndexedCourse, IndexedLesson, VaultIndex } from '@/vault'
import { pathKey } from '@/vault'
import { recentKeyOfRoute } from './commands/findables'
import { topicOfRoute, type FocusCatalog } from './focus-subject'
import { startModules } from './modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { companionOf, initialLayout, openBeside, openCompanion } from './panes/layout'
import { afterRemoval, fallbackAfterRemoval } from './panes/removal'
import {
  appNavigation,
  appPlaceOf,
  parseHash,
  placeOfRoute,
  routeHref,
  routeOfPlace,
  type Route,
} from './router'
import { showsStep } from '@/features/study/steps'
import { createProbeModule } from './testing/probe-module'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'

// The places of a course (`lesson`, `course`) shown by a module: the module that keeps the folder
// says where they are and which of its screens show one, and the app's own rules about a course's
// screen (the notes beside it, where its pane goes when the folder is deleted, the focus subject,
// the step of Estudar agora, the recent entries) follow the place, whoever shows it. The probe
// keeps sonda/: the course in sonda/<nome> is its item <nome>, and the lesson 'detalhe' of that
// course is the item's tab of that name.

const hrefOf = (route: Route | null): string | null => (route === null ? null : routeHref(route))

describe('a module that shows the places of a course', () => {
  let stop: () => void = () => undefined
  beforeEach(() => {
    stop = startModules([...APP_MODULES, createProbeModule({ coursePlaces: true })])
  })
  afterEach(() => {
    stop()
  })

  it('says the address of a course and of a lesson in a folder it keeps', () => {
    expect(appNavigation.href({ name: 'course', course: 'sonda/Grafos' })).toBe(
      '#/sonda/item/Grafos',
    )
    expect(appNavigation.href({ name: 'course', course: 'Sonda/Grafos', module: 'Base' })).toBe(
      '#/sonda/item/Grafos',
    )
    expect(appNavigation.href({ name: 'lesson', course: 'sonda/Grafos', lesson: 'detalhe' })).toBe(
      '#/sonda/item/Grafos?aba=detalhe',
    )
  })

  it('leaves to Cursos its own folder, and a place no module shows to its file', () => {
    expect(appNavigation.href({ name: 'course', course: 'courses/Python' })).toBe(
      '#/courses/Python',
    )
    // A lesson the probe does not have: its `ofPlace` answers null, and the lesson is its note.
    expect(appNavigation.href({ name: 'lesson', course: 'sonda/Grafos', lesson: 'outra' })).toBe(
      '#/notes/sonda/Grafos/outra.md',
    )
    // A folder kept by a module that shows no course (Problemas keeps problems/): the course.md.
    expect(appNavigation.href({ name: 'course', course: 'problems/two-sum' })).toBe(
      '#/notes/problems/two-sum/course.md',
    )
  })

  it('says which place each of its screens shows, the way back from the address', () => {
    expect(appPlaceOf(parseHash('#/sonda/item/Grafos'))).toEqual({
      name: 'course',
      course: 'sonda/Grafos',
    })
    expect(appPlaceOf(parseHash('#/sonda/item/Grafos?aba=detalhe'))).toEqual({
      name: 'lesson',
      course: 'sonda/Grafos',
      lesson: 'detalhe',
    })
    expect(appPlaceOf(parseHash('#/sonda'))).toBeNull()
    for (const place of [
      { name: 'course', course: 'sonda/Grafos' },
      { name: 'lesson', course: 'sonda/Grafos', lesson: 'detalhe' },
    ] as const) {
      expect(appPlaceOf(routeOfPlace(place))).toEqual(place)
    }
  })

  it('still has its screens as places of its own for whoever asks what a pane shows', () => {
    // A module's commands find their module by this (`here`), whatever its screen is about.
    expect(placeOfRoute(parseHash('#/sonda/item/Grafos?aba=detalhe'))).toEqual({
      name: 'module',
      module: 'sonda',
      path: ['item', 'Grafos'],
      query: 'aba=detalhe',
    })
  })

  it('takes the notes beside its screens that show a course, and beside no other', () => {
    const notes: Route = { name: 'notes', resume: false }
    const pair = (address: string) => openBeside(initialLayout(parseHash(address)), notes)
    for (const address of ['#/sonda/item/Grafos', '#/sonda/item/Grafos?aba=detalhe']) {
      const layout = pair(address)
      expect(companionOf(layout)?.course.id, address).toBe(layout.panes[0]?.id)
      expect(companionOf(layout)?.notesSide, address).toBe('right')
    }
    expect(companionOf(pair('#/sonda'))).toBeNull()
    // "Notas ao lado" opens from such a screen as it does from a course.
    const alone = initialLayout(parseHash('#/sonda/item/Grafos'))
    const opened = openCompanion(alone, alone.focused, 'left', notes)
    expect(opened.panes.map((pane) => routeHref(pane.route))).toEqual([
      '#/notes?recentes',
      '#/sonda/item/Grafos',
    ])
    const list = initialLayout(parseHash('#/sonda'))
    expect(openCompanion(list, list.focused, 'left', notes)).toBe(list)
  })

  it('has its pane back on its first screen when the course’s folder goes to the trash', () => {
    const after = (address: string, removed: string) =>
      hrefOf(fallbackAfterRemoval(parseHash(address), removed))
    expect(after('#/sonda/item/Grafos', 'sonda/Grafos')).toBe('#/sonda')
    expect(after('#/sonda/item/grafos?aba=detalhe', 'sonda/Grafos')).toBe('#/sonda')
    expect(after('#/sonda/item/Grafos', 'sonda')).toBe('#/sonda')
    // Another folder, a file inside the course, and a screen that shows no course: it stays.
    expect(after('#/sonda/item/Grafos', 'sonda/Grafos 2')).toBeNull()
    expect(after('#/sonda/item/Grafos?aba=detalhe', 'sonda/Grafos/detalhe.md')).toBeNull()
    expect(after('#/sonda', 'sonda')).toBeNull()
    const layout = openBeside(
      initialLayout(parseHash('#/sonda/item/Grafos')),
      parseHash('#/sonda/item/Outro'),
    )
    expect(afterRemoval(layout, 'sonda/Grafos').panes.map((pane) => routeHref(pane.route))).toEqual(
      ['#/sonda', '#/sonda/item/Outro'],
    )
  })

  it('shows the lesson of a step of Estudar agora', () => {
    const step: StudyStep = {
      kind: 'lesson',
      dir: 'sonda/Grafos',
      course: 'Grafos',
      target: 'detalhe',
      path: 'sonda/Grafos/detalhe.md',
      title: 'Detalhe',
    }
    expect(showsStep(placeOfRoute(parseHash('#/sonda/item/Grafos?aba=detalhe')), step)).toBe(true)
    expect(showsStep(placeOfRoute(parseHash('#/sonda/item/grafos?aba=detalhe')), step)).toBe(true)
    expect(showsStep(placeOfRoute(parseHash('#/sonda/item/Grafos')), step)).toBe(false)
    expect(showsStep(placeOfRoute(parseHash('#/sonda/item/Outro?aba=detalhe')), step)).toBe(false)
  })

  it('keeps the recent key it gives its screens', () => {
    expect(recentKeyOfRoute(parseHash('#/sonda/item/Grafos?aba=detalhe'))).toBe('sonda:Grafos')
  })
})

describe('the focus subject of a module’s screen that shows a course', () => {
  const LESSON = 'sonda/Grafos/detalhe.md'
  const COURSE = 'sonda/Grafos/course.md'
  const lesson = { target: 'detalhe', path: LESSON, id: 'l-d', title: 'Detalhe' } as IndexedLesson
  const course = {
    dir: 'sonda/Grafos',
    path: COURSE,
    id: 'c-g',
    title: 'Grafos',
    lessons: [lesson],
  } as IndexedCourse
  const catalog: FocusCatalog = {
    get: (path) =>
      pathKey(path) === pathKey(LESSON)
        ? { type: 'lesson', title: 'Detalhe' }
        : pathKey(path) === pathKey(COURSE)
          ? { type: 'course', title: 'Grafos' }
          : null,
  }
  const index = {
    contribution: (query: unknown) => Promise.resolve(query === COURSES_LIST ? [course] : []),
    note: () => Promise.resolve(null),
  } as unknown as VaultIndex

  let stop: () => void = () => undefined
  beforeEach(() => {
    // Without `pathOf` nor `subjects`: the screen is about no note and says no subject.
    stop = startModules([
      ...APP_MODULES,
      createProbeModule({ coursePlaces: true, noteOfItem: false }),
    ])
  })
  afterEach(() => {
    stop()
  })

  // Since the focus timer became a module (T38), what a session is about at a module's place is
  // that module's to say (its `subjects`, as Cursos says it of its lessons and courses): showing the
  // place of a lesson or of a course no longer makes one a subject by itself.
  it('is none unless the module says one, whatever place of a course the screen shows', async () => {
    expect(await topicOfRoute(parseHash('#/sonda/item/Grafos?aba=detalhe'), catalog, index)).toBe(
      null,
    )
    expect(await topicOfRoute(parseHash('#/sonda/item/Grafos'), catalog, index)).toBeNull()
    expect(await topicOfRoute(parseHash('#/sonda'), catalog, index)).toBeNull()
  })
})
