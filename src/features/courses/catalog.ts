import type { VaultPath } from '@/platform/types'
import {
  pathKey,
  trackIndexChanges,
  type IndexedCourse,
  type IndexedLesson,
  type VaultIndex,
} from '@/vault'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'

// What the provider knows of the courses in courses/, from the index: the lesson a note is, to
// conclude it from the palette. Read again when the index changes (changes come in runs). Light:
// the index answers from its worker, so no YAML is read here.

export interface FoundLesson {
  course: IndexedCourse
  lesson: IndexedLesson
}

export interface CoursesCatalog {
  /** The course and the place in its outline of the lesson note at `path`. */
  lessonAt: (path: VaultPath) => FoundLesson | null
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
  let generation = 0
  let index: VaultIndex | null = null
  let stopIndex: () => void = () => undefined
  let timer: ReturnType<typeof setTimeout> | null = null
  let running = false

  const read = async () => {
    const mine = ++generation
    const current = index
    if (current === null) return
    try {
      const all = await current.contribution(COURSES_LIST)
      if (mine !== generation || !running) return
      const nextLessons = new Map<string, FoundLesson>()
      for (const course of all) {
        for (const lesson of course.lessons) {
          if (lesson.path !== null) nextLessons.set(pathKey(lesson.path), { course, lesson })
        }
      }
      lessons = nextLessons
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
