import type { SubjectSpec } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { pathKey, type FocusSubject } from '@/vault'
import { coursesPlaceOf, type CoursesLocation } from './places'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'

// What a focus session is about on a course (peça 13): the lesson studied on a lesson's screen, read
// or written; the course on its presentation, or while the lesson is not known; and a lesson's note,
// or a course's course.md, shown in the notes. Read from the vault's index, as the timer asks.

function subject(kind: 'lesson' | 'course', path: VaultPath, id: string | undefined): FocusSubject {
  return id === undefined ? { kind, path } : { kind, id, path }
}

export const coursesSubjects: SubjectSpec<CoursesLocation> = {
  kinds: ['lesson', 'course'],
  async at(location, index) {
    const place = coursesPlaceOf(location)
    if (place === null) return null
    const courses = (await index?.contribution(COURSES_LIST).catch(() => [])) ?? []
    const course = courses.find((candidate) => pathKey(candidate.dir) === pathKey(place.course))
    if (place.name === 'lesson') {
      const key = place.lesson.normalize('NFC').toLowerCase()
      const lesson = course?.lessons.find(
        (candidate) => candidate.target.normalize('NFC').toLowerCase() === key,
      )
      // A lesson not written yet (no note) is studied on its course.
      if (lesson?.path != null) return subject('lesson', lesson.path, lesson.id)
    }
    return subject('course', course?.path ?? `${place.course}/course.md`, course?.id)
  },
  async note(path, index) {
    const courses = (await index?.contribution(COURSES_LIST).catch(() => [])) ?? []
    const key = pathKey(path)
    for (const course of courses) {
      if (pathKey(course.path) === key) {
        return subject('course', path, (await index?.note(path).catch(() => null))?.id)
      }
      const lesson = course.lessons.find(
        (candidate) => candidate.path !== null && pathKey(candidate.path) === key,
      )
      if (lesson !== undefined) return subject('lesson', path, lesson.id)
    }
    return null
  },
}
