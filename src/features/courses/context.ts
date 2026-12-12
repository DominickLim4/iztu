import { createContext, useContext, useMemo } from 'react'
import { placeHref, usePane, type ModulePane } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import type { PretestControls } from './reader/pretest'
import type { ReaderPrefsControls } from './reader/prefs'
import type { CoursesCatalog } from './catalog'
import { coursesPlace } from './places'
import type { CoursesServices } from './services'

// What Cursos' provider (./provider) gives its screens (./route) and what it draws in the notes
// (./accessories): the services every part shares, the courses it knows before the screens load,
// what the device keeps, and the panes its screens are shown in. Apart from the provider so that the
// screens' code, loaded on demand, does not carry the provider's.

/** A pane that shows one of Cursos' screens, and the title the keyboard goes to in it. */
export interface CoursesPaneEntry {
  pane: ModulePane
  heading: () => HTMLElement | null
}

export interface Courses {
  /** The services, with links and moves for the focused pane (the dialogs' and the palette's). */
  services: CoursesServices
  catalog: CoursesCatalog
  readerPrefs: ReaderPrefsControls
  pretest: PretestControls
  /** "Gerar esta aula" for the pending lesson `target` of the course in `dir`. */
  generate: (dir: VaultPath, target: string) => void
  /** A screen says the pane it is shown in, until the returned function is called. */
  registerPane: (entry: CoursesPaneEntry) => () => void
  /**
   * The note a link between notes in an activity's text points to, from note `from`, given to
   * `found`; when there is none, the status line says so.
   */
  resolveLink: (target: string, from: VaultPath, found: (path: VaultPath) => void) => void
}

export const CoursesContext = createContext<Courses | null>(null)

export function useCourses(): Courses {
  const courses = useContext(CoursesContext)
  if (courses === null) throw new Error('useCourses needs the CoursesProvider above it')
  return courses
}

/**
 * The services as a part drawn in a pane uses them: a course, a lesson or a note opens in that
 * pane, or beside it; a link between notes leads to its lesson on its course's screen.
 */
export function useCoursesServices(): CoursesServices {
  const pane = usePane()
  const { services, catalog, resolveLink } = useCourses()
  return useMemo<CoursesServices>(
    () => ({
      ...services,
      courseHref: (dir) => placeHref(coursesPlace({ screen: 'course', dir })),
      lessonHref: (dir, target) =>
        placeHref(coursesPlace({ screen: 'course', dir, lesson: target })),
      openCourse: (dir, beside = false) => {
        pane.go(coursesPlace({ screen: 'course', dir }), { beside })
      },
      readLesson: (dir, target, beside = false) => {
        pane.go(coursesPlace({ screen: 'course', dir, lesson: target }), { beside })
      },
      editLesson: (path, beside = false) => {
        pane.go({ name: 'note', path, edit: true }, { beside })
      },
      openLink: (target, from, beside) => {
        resolveLink(target, from, (path) => {
          const found = catalog.lessonAt(path)
          pane.go(
            found === null
              ? { name: 'file', path }
              : coursesPlace({
                  screen: 'course',
                  dir: found.course.dir,
                  lesson: found.lesson.target,
                }),
            { beside },
          )
        })
      },
    }),
    [catalog, pane, resolveLink, services],
  )
}
