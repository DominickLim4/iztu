import { useCallback, useEffect, useMemo, useRef, type ReactNode, type Ref } from 'react'
import {
  placeHref,
  useModuleHost,
  usePane,
  type ReaderAnnotations,
  type ScreenProps,
} from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { CourseReader, CoursesScreen } from './index'
import { useCourses, useCoursesServices } from './context'
import { coursesPlace, type CoursesLocation } from './places'
import { importPackage, newCourse } from './requests'
import type { LessonImages, LessonWriterSlots } from './reader/CourseReader'
import { coursesStrings } from './strings'

// Cursos' screens as the shell loads them (on demand, from ./module): the list of courses and a
// course's screen (its topics beside a lesson to read or to write, or its presentation). Their
// links move the pane they are shown in, or open beside it with a modifier. The lesson's text is
// drawn by the notes' reader and writer the module host lends; the notes' code is asked for as
// soon as a course shows a text, so it comes with the course's and not after it.

type Course = Extract<CoursesLocation, { screen: 'course' }>

/** Gives `node` to a ref of either kind. */
function setRef<T>(ref: Ref<T>, node: T | null): void {
  if (typeof ref === 'function') ref(node)
  else if (ref !== null) ref.current = node
}

/** Sets a heading on the shell's ref, whatever its kind, and on the screen's own. */
function useHeading(headingRef: Ref<HTMLHeadingElement>) {
  const own = useRef<HTMLHeadingElement | null>(null)
  const set = useCallback(
    (element: HTMLHeadingElement | null) => {
      own.current = element
      setRef(headingRef, element)
    },
    [headingRef],
  )
  const get = useCallback(() => own.current, [])
  return { set, get }
}

export function CoursesRoute({ location, headingRef }: ScreenProps<CoursesLocation>) {
  const pane = usePane()
  const { registerPane } = useCourses()
  const heading = useHeading(headingRef)
  const { get } = heading
  // The pane this screen is in and its title, for the keyboard after a course goes to the trash;
  // told again when the pane lends something new.
  useEffect(() => registerPane({ pane, heading: get }), [get, pane, registerPane])
  if (location.screen === 'course') {
    return <CourseRoute location={location} heading={heading.set} />
  }
  return <ListRoute category={location.category} heading={heading.set} />
}

/** The list: "Novo curso" and "Importar curso…" from the provider's dialogs. */
function ListRoute({
  category,
  heading,
}: {
  category: string | undefined
  heading: (element: HTMLHeadingElement | null) => void
}) {
  const pane = usePane()
  const services = useCoursesServices()
  const { catalog, generate } = useCourses()
  const listOf = (next: string | null): CoursesLocation =>
    next === null ? { screen: 'list' } : { screen: 'list', category: next }
  return (
    <CoursesScreen
      headingRef={heading}
      courseHref={services.courseHref}
      noteHref={(path) => placeHref({ name: 'note', path })}
      onOpenCourse={services.openCourse}
      onWriteCourse={(dir) => {
        pane.go(coursesPlace({ screen: 'course', dir, write: true }))
      }}
      onOpenLesson={(path, beside) => {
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
      }}
      onGenerate={generate}
      onNew={newCourse}
      onImport={importPackage}
      onTrash={services.askTrashCourse}
      announce={services.announce}
      local={services.local}
      vaultId={services.vaultId}
      {...(category === undefined ? {} : { category })}
      coursesHref={placeHref(coursesPlace({ screen: 'list' }))}
      categoryHref={(next) => placeHref(coursesPlace(listOf(next)))}
      onOpenCategory={(next) => {
        pane.go(coursesPlace(listOf(next)))
      }}
    />
  )
}

/** The words of the lesson's text while the notes' code comes, or when it did not. */
const LESSON_TEXTS = {
  loading: coursesStrings.reader.lessonLoading,
  loadFailed: coursesStrings.reader.lessonLoadFailed,
}

/**
 * A course's screen: topics beside a lesson to read, or the course's presentation. The lesson's
 * text is drawn by the notes' reader, not editable; in write mode, by their writer.
 */
function CourseRoute({
  location,
  heading,
}: {
  location: Course
  heading: (element: HTMLHeadingElement | null) => void
}) {
  const { dir, lesson, module } = location
  const write = location.write === true
  const pane = usePane()
  const { notes } = useModuleHost()
  const services = useCoursesServices()
  const { catalog, generate, readerPrefs, pretest } = useCourses()
  const besideNotes = pane.notes
  // The notes' code comes with the course's, not after: the lesson's text is drawn by their views.
  const wantsText = lesson !== undefined || write
  useEffect(() => {
    if (wantsText) notes.prefetch()
  }, [notes, wantsText])

  const openFromText = useCallback(
    (path: VaultPath, options?: { beside?: boolean }) => {
      const found = catalog.lessonAt(path)
      pane.go(
        found === null
          ? { name: 'file', path }
          : coursesPlace({ screen: 'course', dir: found.course.dir, lesson: found.lesson.target }),
        { beside: options?.beside === true },
      )
    },
    [catalog, pane],
  )
  const { Reader, Writer } = notes
  const renderLesson = useCallback(
    (
      path: VaultPath,
      label: string,
      images?: LessonImages,
      annotations?: ReaderAnnotations,
    ): ReactNode => (
      <Reader
        path={path}
        label={label}
        open={openFromText}
        texts={LESSON_TEXTS}
        {...(images === undefined ? {} : { images })}
        {...(annotations === undefined ? {} : { annotations })}
      />
    ),
    [Reader, openFromText],
  )
  // A course image's link text in its lesson: relative to the lesson ('./assets/x.png').
  const imageRefs = useMemo(() => new Map<VaultPath, string>(), [])
  const renderWriter = useCallback(
    (path: VaultPath, slots: LessonWriterSlots): ReactNode => (
      <Writer
        path={path}
        title={slots.title}
        open={openFromText}
        texts={LESSON_TEXTS}
        head={slots.head}
        tools={slots.tools}
        attachments={{
          store: async (file, from) => {
            const stored = await slots.storeImage(file, from)
            if (stored.kind === 'refused') return { refused: stored.message }
            imageRefs.set(stored.path, stored.ref)
            return { path: stored.path }
          },
          linkText: (target, from) => {
            const known = imageRefs.get(target)
            if (known !== undefined) return known
            const folder = from.slice(0, from.lastIndexOf('/') + 1)
            return target.startsWith(folder) ? `./${target.slice(folder.length)}` : target
          },
          images: slots.images,
        }}
      />
    ),
    [Writer, imageRefs, openFromText],
  )
  /** The course's screen at a lesson (or its presentation), read or written. */
  const at = (target: string | null, writing: boolean): CoursesLocation => ({
    screen: 'course',
    dir,
    ...(target === null ? {} : { lesson: target }),
    ...(writing ? { write: true as const } : {}),
  })

  return (
    <CourseReader
      dir={dir}
      {...(lesson === undefined ? {} : { lesson })}
      {...(module === undefined ? {} : { module })}
      headingRef={heading}
      services={services}
      prefs={readerPrefs}
      pretest={pretest}
      renderLesson={renderLesson}
      write={write}
      renderWriter={renderWriter}
      onMode={(next) => {
        pane.go(coursesPlace(at(lesson ?? null, next)))
      }}
      coursesHref={placeHref(coursesPlace({ screen: 'list' }))}
      categoryHref={(category) => placeHref(coursesPlace({ screen: 'list', category }))}
      placeHref={(target) => placeHref(coursesPlace(at(target, write)))}
      onNavigate={(target, beside) => {
        pane.go(coursesPlace(at(target, write)), { beside })
      }}
      onBack={() => {
        pane.go(coursesPlace({ screen: 'list' }))
      }}
      onOpenCategory={(category) => {
        pane.go(coursesPlace({ screen: 'list', category }))
      }}
      onGenerate={(target) => {
        generate(dir, target)
      }}
      onOpenInNotes={(path, beside) => {
        pane.go({ name: 'note', path, edit: true }, { beside })
      }}
      announce={services.announce}
      topicsSide={besideNotes?.shown === true && besideNotes.side === 'left' ? 'end' : 'start'}
      {...(besideNotes === null
        ? {}
        : {
            notesBeside: {
              // Pressed while they are beside it; behind a maximized pane they are shown again.
              open: besideNotes.shown,
              phone: !pane.room,
              onToggle: () => {
                if (besideNotes.shown) besideNotes.close()
                else besideNotes.open()
              },
              onSwap: besideNotes.swap,
              topics: { open: besideNotes.list, onChange: besideNotes.setList },
            },
          })}
    />
  )
}
