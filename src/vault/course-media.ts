import type { VaultPath } from '@/platform/types'
import { COURSES_DIR, COURSE_ASSETS_DIR } from './course-format'
import { pathKey } from './paths'

// The images of a course's lessons live in the course's own assets/ folder, embedded relative to
// the lesson (`![[./assets/name.png]]`). Storing and checking them went with the Cursos area
// (2026-12-19); what stays is telling such a path apart, so a lesson opened as a note resolves its
// own course's images first.

/** True for 'courses/<folder>/assets/…/<name>', compared as the vault compares names. */
export function isCourseImagePath(path: VaultPath): boolean {
  const parts = path.split('/')
  return (
    parts.length >= 4 &&
    pathKey(parts[0] ?? '') === COURSES_DIR &&
    pathKey(parts[2] ?? '') === COURSE_ASSETS_DIR
  )
}
