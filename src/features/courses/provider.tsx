import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  focusedPlace,
  getModules,
  go,
  placeHref,
  registerModuleCommands,
  useModuleHost,
} from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { useOpenVault, useSession } from '@/session'
import { pathKey } from '@/vault'
import { createCoursesCatalog } from './catalog'
import { CoursesContext, type Courses, type CoursesPaneEntry } from './context'
import { createPretestStore, createReaderPrefs } from './device'
import { provideTopics } from './folds'
import { coursesLabels as text } from './labels'
import { COURSES_ID, coursesPlace, parseCourses, type CoursesLocation } from './places'
import { provideRequests } from './requests'
import type { CoursesServices, LessonMarksCommands, LessonMarksRegistry } from './services'

// Cursos' provider, mounted around the shell while a vault is open. The screens' code (the list, the
// course screen, the activities, the dialogs) loads on first use: it reads YAML, which stays out of
// the first load. What must work without it lives here: the services every part shares (the log's
// records, the status line, the highlighters of the lessons on screen, the trash of a course), the
// courses known from the index, what the device keeps (the course screen's preferences, "Antes de
// ler"), the dialogs asked for from anywhere ("Novo curso", the import, a lesson asked of an
// assistant, a course to the trash), and the ten commands of the palette that follow what the
// focused pane shows. Light: the first load carries it.

export type CoursesCode = typeof import('./index')

let loadingCode: Promise<CoursesCode> | null = null

/** The screens' code, kept once it arrived; a failed load is forgotten, so the next try loads. */
export function loadCoursesCode(): Promise<CoursesCode> {
  loadingCode ??= import('./index').catch((error: unknown) => {
    loadingCode = null
    throw error
  })
  return loadingCode
}

/** What the focused pane shows of Cursos; null when it shows something else. */
function focusedCourses(): CoursesLocation | null {
  const place = focusedPlace()
  if (place?.name !== 'module' || place.module !== COURSES_ID) return null
  return parseCourses(place.path ?? [], place.query ?? '')
}

export function CoursesProvider({ children }: { children: ReactNode }) {
  const host = useModuleHost()
  const { local, apple } = host
  const session = useSession()
  const vault = useOpenVault()
  const vaultId = vault.info.vaultId

  // Read when a record is made, so a new host never makes new services for the parts on screen.
  const latest = useRef(host)
  useLayoutEffect(() => {
    latest.current = host
  })

  const catalog = useMemo(() => createCoursesCatalog(session), [session])
  useEffect(() => catalog.start(), [catalog])
  const readerPrefs = useMemo(() => createReaderPrefs(local), [local])
  // Tela enxuta folds the course's topics through the module's slot (./folds).
  useEffect(() => provideTopics(readerPrefs), [readerPrefs])
  const pretest = useMemo(() => createPretestStore(local, vaultId), [local, vaultId])

  // ---- the code of the screens and the dialogs ------------------------------------------------
  const [code, setCode] = useState<CoursesCode | null>(null)
  const whenLoaded = useCallback((open: () => void) => {
    loadCoursesCode().then(
      (loaded) => {
        setCode(loaded)
        open()
      },
      () => {
        latest.current.announce(text.loadFailed, 'negative')
      },
    )
  }, [])

  // ---- the panes Cursos' screens are shown in, and their titles (the keyboard after the trash) --
  const panes = useRef(new Map<string, CoursesPaneEntry>())
  const registerPane = useCallback((entry: CoursesPaneEntry) => {
    panes.current.set(entry.pane.id, entry)
    return () => {
      if (panes.current.get(entry.pane.id) === entry) panes.current.delete(entry.pane.id)
    }
  }, [])
  const focusedPane = useCallback(
    () => [...panes.current.values()].find(({ pane }) => pane.focused()),
    [],
  )

  // ---- "Mover curso para a lixeira": the course asked for, and where the keyboard goes after --
  const [trashAsked, setTrashAsked] = useState<VaultPath | null>(null)
  const trashFrom = useRef<{ opener: Element | null; pane: string | null }>({
    opener: null,
    pane: null,
  })
  const askTrash = useCallback(
    (dir: VaultPath, asked: Element | null) => {
      const opener = asked ?? document.activeElement
      trashFrom.current = { opener, pane: focusedPane()?.pane.id ?? null }
      whenLoaded(() => {
        setTrashAsked(dir)
      })
    },
    [focusedPane, whenLoaded],
  )

  const lessonMarks = useMemo<LessonMarksRegistry>(() => {
    const byPath = new Map<string, LessonMarksCommands>()
    return {
      set: (path, commands) => {
        if (commands === null) byPath.delete(pathKey(path))
        else byPath.set(pathKey(path), commands)
      },
      get: (path) => byPath.get(pathKey(path)) ?? null,
    }
  }, [])

  const resolveLink = useCallback<Courses['resolveLink']>(
    (target, from, found) => {
      const index = session.index()
      const resolved = index === null ? Promise.resolve(null) : index.resolveLink(target, from)
      resolved.then(
        (path) => {
          if (path === null) latest.current.announce(text.linkMissing(target), 'negative')
          else found(path)
        },
        () => {
          latest.current.announce(text.linkMissing(target), 'negative')
        },
      )
    },
    [session],
  )

  const services = useMemo<CoursesServices>(
    () => ({
      vaultId,
      local,
      lessonMarks,
      recordActivity: (input) =>
        latest.current.record((log, device) => log.newActivityEvent(input, device)),
      recordLessonDone: (input) =>
        latest.current.record((log, device) => log.newLessonDoneEvent(input, device)),
      recordMark: (input, made) =>
        latest.current.record((log, device) => {
          const event = log.newMarkEvent(input, device)
          made(event)
          return event
        }),
      recordMarkChange: (input, made) =>
        latest.current.record((log, device) => {
          const event = log.newMarkChangeEvent(input, device)
          made(event)
          return event
        }),
      announce: (message, tone = 'positive', options) => {
        latest.current.announce(message, tone, options ?? {})
      },
      // Here, without a pane, a move is the focused pane's: what a part drawn in a pane uses moves
      // that pane, or opens beside it (./context).
      // Course places of the app: Cursos' screen while its area is in the app, else the files.
      courseHref: (dir) => placeHref({ name: 'course', course: dir }),
      lessonHref: (dir, target) => placeHref({ name: 'lesson', course: dir, lesson: target }),
      openCourse: (dir) => {
        go({ name: 'course', course: dir })
      },
      readLesson: (dir, target) => {
        go({ name: 'lesson', course: dir, lesson: target })
      },
      editLesson: (path) => {
        go({ name: 'note', path, edit: true })
      },
      openLink: (target, from) => {
        resolveLink(target, from, (path) => {
          const found = catalog.lessonAt(path)
          go(
            found === null
              ? { name: 'file', path }
              : { name: 'lesson', course: found.course.dir, lesson: found.lesson.target },
          )
        })
      },
      runShortcut: apple
        ? { label: '⌘Enter', aria: 'Meta+Enter' }
        : { label: 'Ctrl+Enter', aria: 'Control+Enter' },
      askTrashCourse: (dir, opener) => {
        askTrash(dir, opener ?? null)
      },
      trashCourse: (dir, title) => latest.current.trash(dir, title),
    }),
    [apple, askTrash, catalog, lessonMarks, local, resolveLink, vaultId],
  )

  // ---- the dialogs asked for from anywhere ----------------------------------------------------
  const [newOpen, setNewOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [lessonAsked, setLessonAsked] = useState<{ dir: VaultPath; target: string } | null>(null)
  const openNew = useCallback(() => {
    whenLoaded(() => {
      setNewOpen(true)
    })
  }, [whenLoaded])
  const openImport = useCallback(() => {
    whenLoaded(() => {
      setImportOpen(true)
    })
  }, [whenLoaded])
  const generate = useCallback(
    (dir: VaultPath, target: string) => {
      whenLoaded(() => {
        setLessonAsked({ dir, target })
      })
    },
    [whenLoaded],
  )
  useEffect(
    () => provideRequests({ newCourse: openNew, importPackage: openImport, askTrash }),
    [askTrash, openImport, openNew],
  )

  // ---- the commands that follow the focused pane ----------------------------------------------
  // Written again only when one says something else: the topics fold or unfold, a course's notes
  // beside open or close. Whether each is offered is asked when the palette shows them.
  const collapsed = useSyncExternalStore(
    readerPrefs.subscribe,
    () => readerPrefs.getSnapshot()?.collapsed ?? false,
  )
  // A course's pane with its notes beside it, whoever shows the course: the panes lend it.
  const besideOpen = useSyncExternalStore(host.panes.subscribe, () =>
    host.panes.list().some((pane) => pane.notes?.paired === true),
  )
  useEffect(() => {
    const definition = getModules().byId(COURSES_ID)
    if (definition === undefined) return undefined
    const focusedLesson = () => {
      const place = focusedPlace()
      if (place?.name === 'note') return catalog.lessonAt(place.path)
      const location = focusedCourses()
      if (location?.screen !== 'course' || location.lesson === undefined) return null
      return catalog.lessonIn(location.dir, location.lesson)
    }
    const focusedCourse = () => {
      const location = focusedCourses()
      return location?.screen === 'course' ? location : null
    }
    /**
     * The focused course, when it is the person's own: a class's, shown read-only, is never written
     * or trashed (its screens offer neither; the commands are not available on it).
     */
    const ownCourse = () => {
      const location = focusedCourse()
      return catalog.courseAt(location?.dir ?? '')?.mount ? null : location
    }
    /** The highlighter of the lesson read in the focused pane (not in write mode). */
    const focusedMarks = () => {
      const location = focusedCourse()
      if (location === null || location.write === true) return null
      const path = focusedLesson()?.lesson.path
      return path == null ? null : lessonMarks.get(path)
    }
    const topicsCollapsed = () => readerPrefs.getSnapshot()?.collapsed ?? false
    // "Notas ao lado": the panes open now, each with the notes it lends a course's screen.
    const open = () => latest.current.panes.list()
    const paired = () => open().find((pane) => pane.notes?.paired === true)
    const besideFocused = () => open().find((pane) => pane.notes !== null && pane.focused())
    return registerModuleCommands(definition, [
      {
        id: 'courses.conclude',
        title: text.concludeLesson,
        keywords: text.keywords['courses.conclude'],
        run: async () => {
          const found = focusedLesson()
          const lesson = found?.lesson.id
          const course = found?.course.id
          if (found === null || lesson === undefined || course === undefined) return
          const say = latest.current.announce
          const result = await services.recordLessonDone({ lesson, course })
          if (result.status === 'failed') say(text.recordFailed, 'negative')
          else if (result.status === 'queued') say(text.lessonDoneQueued, 'positive')
          else say(text.lessonDone(found.lesson.title), 'positive')
        },
        when: () => {
          const found = focusedLesson()
          return (
            found !== null &&
            !found.lesson.done &&
            found.lesson.id !== undefined &&
            found.course.id !== undefined
          )
        },
      },
      {
        id: 'courses.write',
        title: text.writeCourse,
        keywords: text.keywords['courses.write'],
        run: () => {
          const location = focusedCourse()
          if (location !== null) go(coursesPlace({ ...location, write: true }))
        },
        when: () => {
          const location = ownCourse()
          return location !== null && location.write !== true
        },
      },
      {
        id: 'courses.read',
        title: text.readCourse,
        keywords: text.keywords['courses.read'],
        run: async () => {
          const location = focusedCourse()
          if (location === null) return
          // Text not saved yet is saved before the lesson is read from its file.
          const path = focusedLesson()?.lesson.path
          if (path != null) await session.flushPending(path)
          go(
            coursesPlace({
              screen: 'course',
              dir: location.dir,
              ...(location.lesson === undefined ? {} : { lesson: location.lesson }),
              ...(location.module === undefined ? {} : { module: location.module }),
            }),
          )
        },
        when: () => focusedCourse()?.write === true,
      },
      {
        id: 'courses.mark',
        title: text.markSelection,
        keywords: text.keywords['courses.mark'],
        run: () => {
          focusedMarks()?.markSelection()
        },
        when: () => focusedMarks()?.hasSelection() === true,
      },
      {
        id: 'courses.comment',
        title: text.commentSelection,
        keywords: text.keywords['courses.comment'],
        run: () => {
          focusedMarks()?.commentSelection()
        },
        when: () => focusedMarks()?.hasSelection() === true,
      },
      {
        id: 'courses.marks',
        title: text.showMarks,
        keywords: text.keywords['courses.marks'],
        run: () => {
          focusedMarks()?.showList()
        },
        when: () => focusedMarks() !== null,
      },
      {
        id: 'courses.notesBeside',
        title: besideOpen ? text.closeNotesBeside : text.notesBeside,
        keywords: text.keywords['courses.notesBeside'],
        run: () => {
          const pair = paired()
          // With room for both they close; on a narrow window the notes are shown.
          if (pair?.notes != null && pair.room) {
            pair.notes.close()
            return
          }
          ;(besideFocused() ?? pair)?.notes?.open()
        },
        when: () => besideFocused() !== undefined || paired() !== undefined,
      },
      {
        id: 'courses.swapBeside',
        title: text.swapNotesBeside,
        keywords: text.keywords['courses.swapBeside'],
        run: () => {
          open()
            .find((pane) => pane.notes?.shown === true)
            ?.notes?.swap()
        },
        when: () => open().some((pane) => pane.notes?.shown === true),
      },
      {
        id: 'courses.trash',
        title: text.trashCourse,
        keywords: text.keywords['courses.trash'],
        run: () => {
          const location = focusedCourse()
          if (location !== null) askTrash(location.dir, null)
        },
        when: () => ownCourse() !== null,
      },
      {
        id: 'courses.topics',
        title: collapsed ? text.showTopics : text.hideTopics,
        keywords: text.keywords['courses.topics'],
        run: () => {
          void readerPrefs.setCollapsed(!topicsCollapsed())
        },
        when: () => focusedCourse() !== null,
      },
    ])
  }, [
    askTrash,
    besideOpen,
    catalog,
    collapsed,
    focusedPane,
    lessonMarks,
    readerPrefs,
    services,
    session,
  ])

  const courses = useMemo<Courses>(
    () => ({ services, catalog, readerPrefs, pretest, generate, registerPane, resolveLink }),
    [catalog, generate, pretest, readerPrefs, registerPane, resolveLink, services],
  )
  // A course or a lesson as a place of the app: on Cursos' screen while the area is in the app,
  // else its file (course.md, the lesson's note), as the router leads any course place.
  const openCourse = (dir: VaultPath, place?: { lesson?: string; write?: boolean }) => {
    if (place?.write === true) {
      go(
        coursesPlace({
          screen: 'course',
          dir,
          ...(place.lesson === undefined ? {} : { lesson: place.lesson }),
          write: true,
        }),
      )
      return
    }
    go(
      place?.lesson === undefined
        ? { name: 'course', course: dir }
        : { name: 'lesson', course: dir, lesson: place.lesson },
    )
  }
  return (
    <CoursesContext value={courses}>
      {children}
      {code === null ? null : (
        <>
          <code.CourseGuide
            key={vaultId}
            open={newOpen}
            onOpenChange={setNewOpen}
            services={services}
            onOpenCourse={openCourse}
          />
          <code.ImportPackageDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            services={services}
            onOpenCourse={openCourse}
          />
          <code.TrashCourseDialog
            dir={trashAsked}
            onOpenChange={(open) => {
              if (!open) setTrashAsked(null)
            }}
            trash={services.trashCourse}
            onClosed={(moved) => {
              const { opener, pane } = trashFrom.current
              trashFrom.current = { opener: null, pane: null }
              // Back to what asked, while it is there; else the title of its pane, which now shows
              // the courses (or kept showing them).
              requestAnimationFrame(() => {
                if (!moved && opener instanceof HTMLElement && opener.isConnected) {
                  opener.focus()
                  return
                }
                const entry = (pane === null ? undefined : panes.current.get(pane)) ?? focusedPane()
                entry?.heading()?.focus()
              })
            }}
          />
          <code.LessonRequestDialog
            lesson={lessonAsked}
            onOpenChange={(open) => {
              if (!open) setLessonAsked(null)
            }}
            services={services}
            onOpenLesson={() => {
              // The lesson asked for, on its course's screen (its file is new to the index).
              if (lessonAsked !== null) {
                go({ name: 'lesson', course: lessonAsked.dir, lesson: lessonAsked.target })
              }
            }}
          />
        </>
      )}
    </CoursesContext>
  )
}
