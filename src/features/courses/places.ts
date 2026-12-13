import { catalogEntry, type CoursePlace, type Place } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import {
  formatCourseCategory,
  normalizePath,
  parseCourseCategory,
  pathKey,
  type CatalogEntry,
} from '@/vault'

// Where Cursos is shown, and how its addresses read below '#/courses': the list ('?categoria=…'
// or '?sem-categoria') or a course's screen ('/<folder>', '/<folder>/<lesson>', with '?modulo=…'
// and '?escrever'). The addresses are the ones the app has always written, so links and history
// keep opening the same place. Light: the first load carries it.

export const COURSES_ID = 'courses'

/** Cursos' folder: one folder per course, its outline in '<folder>/course.md'. */
export const COURSES_FOLDER = 'courses'

const CATEGORY_PARAM = 'categoria'
const NO_CATEGORY_PARAM = 'sem-categoria'
const MODULE_PARAM = 'modulo'
const WRITE_PARAM = 'escrever'
const MAX_MODULE_LENGTH = 300
const MAX_LESSON_LENGTH = 300

/**
 * Where Cursos is shown. The list, with `category` ('Backend/Python') the courses of that category
 * and below it, '' the courses without one. A course's screen: `dir` is 'courses/<folder>'; with
 * `lesson` (the outline's link target, its file name without '.md'), that lesson, else the course's
 * presentation, at the section `module` (a '## ' heading of course.md) when given; with `write`,
 * in its write mode (reading is the default).
 */
export type CoursesLocation =
  | { screen: 'list'; category?: string }
  | { screen: 'course'; dir: VaultPath; lesson?: string; module?: string; write?: true }

const LIST: CoursesLocation = { screen: 'list' }

/** The list from the part after '?': no category, '' for the courses without one, or a category. */
function listOf(query: string): CoursesLocation {
  const params = new URLSearchParams(query)
  if (params.has(NO_CATEGORY_PARAM)) return { screen: 'list', category: '' }
  const names = parseCourseCategory(params.get(CATEGORY_PARAM) ?? '')
  return names === null ? LIST : { screen: 'list', category: formatCourseCategory(names) }
}

/** 'courses/<name>' for one folder's name; null unless it is exactly one folder of courses/. */
function courseDir(name: string): VaultPath | null {
  if (name === '' || name.includes('/')) return null
  try {
    const dir = normalizePath(`${COURSES_FOLDER}/${name}`)
    return dir.split('/').length === 2 ? dir : null
  } catch {
    return null
  }
}

/**
 * Never throws: a path that is not one folder of courses/ is the list (without a category); on a
 * course, a blank or huge lesson or module is left out. `path` comes decoded, one string per
 * segment; the lesson is everything after the folder (its own slashes, if any, kept).
 */
export function parseCourses(path: readonly string[], query: string): CoursesLocation {
  if (path.length === 0) return listOf(query)
  const [folder = '', ...rest] = path
  const dir = courseDir(folder)
  if (dir === null) return LIST
  const location: CoursesLocation = { screen: 'course', dir }
  const lesson = rest.join('/').trim()
  if (lesson !== '' && lesson.length <= MAX_LESSON_LENGTH) location.lesson = lesson
  const params = new URLSearchParams(query)
  const module = params.get(MODULE_PARAM) ?? ''
  if (module.trim() !== '' && module.length <= MAX_MODULE_LENGTH) location.module = module.trim()
  if (params.has(WRITE_PARAM)) location.write = true
  return location
}

export function formatCourses(location: CoursesLocation): { path: string[]; query: string } {
  if (location.screen === 'list') {
    if (location.category === undefined) return { path: [], query: '' }
    if (location.category === '') return { path: [], query: NO_CATEGORY_PARAM }
    return {
      path: [],
      query: new URLSearchParams({ [CATEGORY_PARAM]: location.category }).toString(),
    }
  }
  const folder = location.dir.slice(location.dir.indexOf('/') + 1)
  const path = location.lesson === undefined ? [folder] : [folder, location.lesson]
  const params = new URLSearchParams()
  if (location.module !== undefined) params.set(MODULE_PARAM, location.module)
  // A flag without a value: '?escrever', or '?modulo=…&escrever'.
  const query = [params.toString(), location.write === true ? WRITE_PARAM : '']
    .filter((part) => part !== '')
    .join('&')
  return { path, query }
}

/**
 * The location whose screen this one shows: a course is one screen whatever lesson, section or
 * mode it shows (its scroll and its focus stay); the list is a screen for each category.
 */
export function coursesScreen(location: CoursesLocation): CoursesLocation {
  return location.screen === 'course' ? { screen: 'course', dir: location.dir } : location
}

/**
 * The key of the palette's recent entry: a course, or a lesson in its course, compared as the vault
 * compares names; the list is not one thing, and is not remembered.
 */
export function coursesRecentKey(location: CoursesLocation): string | null {
  if (location.screen === 'list') return null
  return location.lesson === undefined
    ? `course:${pathKey(location.dir)}`
    : `lesson:${pathKey(location.dir)}#${pathKey(location.lesson)}`
}

/** A guide may start by itself on the list (Cursos') and on a course (the course screen's own). */
export const coursesStartsTour: (location: CoursesLocation) => boolean = () => true

/** The list of courses, of a category when given ('' for the courses without one). */
export function coursesListPlace(category?: string): Place {
  return coursesPlace(category === undefined ? { screen: 'list' } : { screen: 'list', category })
}

/** The module's place at `location`'s address. */
export function coursesPlace(location: CoursesLocation): Place {
  const { path, query } = formatCourses(location)
  return { name: 'module', module: COURSES_ID, path, query }
}

/** `dir` as one folder of courses/ (its top folder named in any case); null for anything else. */
function ownCourse(dir: VaultPath): VaultPath | null {
  try {
    const normal = normalizePath(dir)
    const parts = normal.split('/')
    return parts.length === 2 && parts[0]?.toLowerCase() === COURSES_FOLDER ? normal : null
  } catch {
    return null
  }
}

/**
 * The course's screen for a lesson (in its course) or a course (at a section of its outline, when
 * given); null for a folder that is not one course of courses/.
 */
export function coursesOfPlace(place: CoursePlace): CoursesLocation | null {
  const dir = ownCourse(place.course)
  if (dir === null) return null
  if (place.name === 'lesson') return { screen: 'course', dir, lesson: place.lesson }
  return place.module === undefined
    ? { screen: 'course', dir }
    : { screen: 'course', dir, module: place.module }
}

/**
 * The place of a course or a lesson the catalog lists (Cursos' kinds 'course' and 'lesson'): its
 * course's folder, and a lesson's target in the outline.
 */
export function coursesFound(entry: CatalogEntry): CoursePlace {
  const dir = entry['dir']
  const target = entry['target']
  const course = typeof dir === 'string' ? dir : entry.path.slice(0, entry.path.lastIndexOf('/'))
  return typeof target === 'string'
    ? { name: 'lesson', course, lesson: target }
    : { name: 'course', course }
}

/**
 * The course's screen at the lesson whose note is at `path`, as the app's catalog lists it (a note
 * linked by two outlines, in the first course by path); null for any other file, and before the
 * catalog is read. A lesson's note asked for at its own address is read there.
 */
export function coursesOfPath(path: VaultPath): CoursesLocation | null {
  const lesson = catalogEntry(path, 'lesson')
  return lesson === null ? null : coursesOfPlace(coursesFound(lesson))
}

/** The lesson or the course a screen shows (whatever its mode); the list shows none. */
export function coursesPlaceOf(location: CoursesLocation): CoursePlace | null {
  if (location.screen === 'list') return null
  if (location.lesson !== undefined) {
    return { name: 'lesson', course: location.dir, lesson: location.lesson }
  }
  return location.module === undefined
    ? { name: 'course', course: location.dir }
    : { name: 'course', course: location.dir, module: location.module }
}
