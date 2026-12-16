import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { answer, type DomainContribution, type IndexView } from '@/vault/contrib'
import { isCoursePath, resolveOutline } from '@/vault/course-format'
import { courseImageProblem, type CourseMediaProblem } from '@/vault/course-media'
import { byPath } from '@/vault/indexer/picture'
import type { CatalogEntry, IndexedCourse, IndexedLesson, TreeEntry } from '@/vault/indexer/types'
import { lessonMarkEvents } from '@/vault/marks'
import { basename, dirname, pathKey } from '@/vault/paths'
import { COURSES_LIST, COURSES_MARKS } from './courses-queries'

// Cursos' part of the index: each course from its course.md (record.course) and the outline's
// links, each lesson of the outline from its note (record.lesson) and its progress in the log, the
// image embeds of a lesson that will not show or not travel with its course; and the highlighter
// marks of a lesson, which live in the log.

/** A lesson id, as a lesson's frontmatter and the log's mark events carry it. */
const lessonId = z.string().min(1).max(128)

/** The files of the vault by pathKey, to find the file a media path names. */
function filesByKey(view: IndexView): Map<string, TreeEntry> {
  const files = new Map<string, TreeEntry>()
  for (const entry of view.tree()) {
    if (entry.kind === 'file') files.set(pathKey(entry.path), entry)
  }
  return files
}

/** The image embeds of the lesson at `path` that will not show or not travel with its course. */
function lessonMediaProblems(
  view: IndexView,
  dir: VaultPath,
  path: VaultPath | null,
  files: () => ReadonlyMap<string, TreeEntry>,
): CourseMediaProblem[] {
  const links = path === null ? undefined : view.notes().get(path)?.record?.links
  if (path === null || links === undefined) return []
  const problems: CourseMediaProblem[] = []
  for (const link of links) {
    if (!link.embed) continue
    const resolved = view.resolve(link.target, path)
    const file = resolved === null ? undefined : files().get(pathKey(resolved))
    const problem = courseImageProblem(
      dir,
      link.target,
      file === undefined ? null : { path: file.path, size: file.size },
    )
    if (problem !== null) problems.push(problem)
  }
  return problems
}

/** One lesson of an outline, from its note (if written) and the log. */
function lessonOf(
  view: IndexView,
  entry: { target: string; title?: string; module: number; path: VaultPath | null },
  courseId: string | undefined,
): IndexedLesson {
  const note = entry.path === null ? undefined : view.notes().get(entry.path)
  const record = note?.record
  const facts = record?.lesson
  const issues = (facts?.issues ?? []).map((issue) => ({ ...issue }))
  if (note?.issue !== undefined) issues.unshift({ field: 'file', message: note.issue.message })
  if (entry.path !== null && note === undefined) {
    issues.push({ field: 'file', message: 'the outline links to a file that is not a note' })
  } else if (record !== undefined && facts === undefined) {
    issues.push({ field: 'type', message: 'the note has no "type: lesson"' })
  }
  if (facts?.course !== undefined && courseId !== undefined && facts.course !== courseId) {
    issues.push({
      field: 'course',
      message: `the lesson belongs to the course "${facts.course}"`,
    })
  }
  const id = facts?.id ?? record?.id
  const { lessonsDone, activities } = view.progress().courses
  const doneAt = id === undefined ? undefined : lessonsDone.get(id)
  const lesson: IndexedLesson = {
    target: entry.target,
    path: entry.path,
    title: facts?.title ?? entry.title ?? entry.target,
    module: entry.module,
    done: doneAt !== undefined,
    activities: (facts?.activities ?? []).map((activity) => {
      const progress = activities.get(activity.id)
      const result: IndexedLesson['activities'][number] = {
        id: activity.id,
        kind: activity.kind,
        attempts: progress?.attempts ?? 0,
        correct: progress?.correct ?? null,
        everCorrect: progress?.everCorrect ?? false,
      }
      if (progress !== undefined) result.lastAt = progress.lastAt
      return result
    }),
    brokenActivities: facts?.broken ?? 0,
    issues,
  }
  if (id !== undefined) lesson.id = id
  if (doneAt !== undefined) lesson.doneAt = doneAt
  return lesson
}

function courseList(view: IndexView): IndexedCourse[] {
  const notes = view.notes()
  const courses: IndexedCourse[] = []
  let filesOnce: Map<string, TreeEntry> | undefined
  const files = () => (filesOnce ??= filesByKey(view))
  for (const path of [...notes.keys()].sort(byPath)) {
    const note = notes.get(path)
    if (note === undefined || !isCoursePath(path)) continue
    const facts = note.record?.course
    const dir = dirname(path)
    const issues = (facts?.issues ?? []).map((issue) => ({ ...issue }))
    if (note.issue !== undefined) issues.unshift({ field: 'file', message: note.issue.message })
    const resolved = resolveOutline(path, facts?.lessons ?? [], view.resolve)
    issues.push(...resolved.issues)
    const lessons = resolved.lessons.map((entry) => {
      const lesson = lessonOf(view, entry, facts?.id)
      const moduleName = facts?.modules[entry.module]
      if (moduleName !== undefined) lesson.moduleName = moduleName
      const media = lessonMediaProblems(view, dir, entry.path, files)
      if (media.length > 0) lesson.mediaProblems = media
      return lesson
    })
    const next = lessons.find((lesson) => !lesson.done)
    const course: IndexedCourse = {
      path,
      dir,
      title: facts?.title ?? basename(dir),
      modules: [...(facts?.modules ?? [])],
      lessons,
      done: lessons.filter((lesson) => lesson.done).length,
      total: lessons.length,
      next: next === undefined ? null : { target: next.target, path: next.path },
      size: note.size,
      mtime: note.mtime,
      issues,
    }
    if (facts?.id !== undefined) course.id = facts.id
    if (facts?.level !== undefined) course.level = facts.level
    if (facts?.language !== undefined) course.language = facts.language
    if (facts?.origin !== undefined) course.origin = { ...facts.origin }
    if (facts?.category !== undefined) course.category = [...facts.category]
    if (facts?.description !== undefined) course.description = facts.description
    const mount = view.mountOf(dir)
    if (mount !== null) course.mount = { ...mount }
    courses.push(course)
  }
  return courses
}

export const coursesContribution: DomainContribution = {
  id: 'courses',
  // A course's course.md and its lessons live on the course's screen, which also says which
  // lessons of the outline are still to write: the outline's links are not listed as broken.
  health: {
    ownsNote: {
      place: (path) => (isCoursePath(path) ? 'course' : null),
      record: (record) => (record.lesson === undefined ? null : 'lesson'),
    },
    ownLinks: ['course'],
  },
  // Each course, then its written lessons in its outline's order, each with the course and its
  // section; a lesson of two outlines is listed once, with the first course by path.
  catalog: (view) => {
    const listed = new Set<string>()
    return (path, note) => {
      if (!isCoursePath(path)) return undefined
      const facts = note.record?.course
      const dir = dirname(path)
      const title = facts?.title ?? basename(dir)
      const entries: CatalogEntry[] = [{ kind: 'course', path, dir, title }]
      for (const entry of resolveOutline(path, facts?.lessons ?? [], view.resolve).lessons) {
        if (entry.path === null || listed.has(pathKey(entry.path))) continue
        listed.add(pathKey(entry.path))
        const module = facts?.modules[entry.module]
        entries.push({
          kind: 'lesson',
          path: entry.path,
          dir,
          target: entry.target,
          title: view.notes().get(entry.path)?.record?.lesson?.title ?? entry.title ?? entry.target,
          context: module === undefined ? title : `${title} › ${module}`,
        })
      }
      return entries
    }
  },
  queries: [
    answer(COURSES_LIST, z.tuple([]), courseList),
    answer(COURSES_MARKS, z.tuple([lessonId]), (view, lesson) =>
      lessonMarkEvents(view.events(), lesson),
    ),
  ],
}
