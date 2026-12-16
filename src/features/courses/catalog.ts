import type { VaultPath } from '@/platform/types'
import {
  pathKey,
  trackIndexChanges,
  type IndexedCourse,
  type IndexedLesson,
  type VaultIndex,
} from '@/vault'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'

// What Cursos' provider knows of the courses before its screens are loaded, from the index: the
// lesson a note is (to conclude it from the palette, to open a link to it on its course's screen)
// and a course's lesson by its outline target. Read again when the index changes (changes come in
// runs). Light: the index answers from its worker, so no YAML is read here.

export interface FoundLesson {
  course: IndexedCourse
  lesson: IndexedLesson
}

export interface CoursesCatalog {
  /** The course and the place in its outline of the lesson note at `path`. */
  lessonAt: (path: VaultPath) => FoundLesson | null
  /** The course in folder `dir` and its lesson with the outline target `target`. */
  lessonIn: (dir: VaultPath, target: string) => FoundLesson | null
  /** The course in folder `dir`, as the index knows it. */
  courseAt: (dir: VaultPath) => IndexedCourse | null
  /** Goes up each time the courses were read again. */
  version: () => number
  subscribe: (listener: () => void) => () => void
  /** Follows the index until the returned function is called; may be started again. */
  start: () => () => void
}

/** How long to wait after a change of the index before reading it again. */
const REFRESH_DELAY_MS = 120

export function createCoursesCatalog(source: {
  index: () => VaultIndex | null
  subscribeIndex: (listener: () => void) => () => void
}): CoursesCatalog {
  let lessons = new Map<string, FoundLesson>()
  let courses = new Map<string, IndexedCourse>()
  let version = 0
  let generation = 0
  let index: VaultIndex | null = null
  let stopIndex: () => void = () => undefined
  let timer: ReturnType<typeof setTimeout> | null = null
  let running = false
  const listeners = new Set<() => void>()

  const read = async () => {
    const mine = ++generation
    const current = index
    if (current === null) return
    try {
      const all = await current.contribution(COURSES_LIST)
      if (mine !== generation || !running) return
      const nextLessons = new Map<string, FoundLesson>()
      const nextCourses = new Map<string, IndexedCourse>()
      for (const course of all) {
        nextCourses.set(pathKey(course.dir), course)
        for (const lesson of course.lessons) {
          if (lesson.path !== null) nextLessons.set(pathKey(lesson.path), { course, lesson })
        }
      }
      lessons = nextLessons
      courses = nextCourses
      version++
      for (const listener of [...listeners]) listener()
    } catch {
      // The index failed or was replaced; the next index or change reads again.
    }
  }

  const schedule = () => {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void read()
    }, REFRESH_DELAY_MS)
  }

  const attach = () => {
    const next = source.index()
    if (next === index) return
    stopIndex()
    index = next
    const changes = trackIndexChanges()
    stopIndex =
      next === null
        ? () => undefined
        : next.subscribe((event) => {
            if (changes(event)) schedule()
          })
    void read()
  }

  return {
    lessonAt: (path) => lessons.get(pathKey(path)) ?? null,
    courseAt: (dir) => courses.get(pathKey(dir)) ?? null,
    lessonIn(dir, target) {
      const course = courses.get(pathKey(dir))
      const key = target.normalize('NFC').toLowerCase()
      const lesson = course?.lessons.find(
        (candidate) => candidate.target.normalize('NFC').toLowerCase() === key,
      )
      return course === undefined || lesson === undefined ? null : { course, lesson }
    },
    version: () => version,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start() {
      running = true
      const stopSource = source.subscribeIndex(attach)
      attach()
      return () => {
        running = false
        generation++
        if (timer !== null) clearTimeout(timer)
        timer = null
        stopSource()
        stopIndex()
        stopIndex = () => undefined
        index = null
      }
    },
  }
}
