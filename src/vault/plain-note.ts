import type { VaultPath } from '@/platform/types'
import { isInBlogDir } from './blog-path'
import { isCoursePath } from './course-format'
import { isDeckPath } from './deck-path'
import { frontmatterKeyRaw } from './frontmatter-edit'
import { noteOwnTitle } from './note-title'
import { isProblemPath } from './problem-format'
import { isQuestionTopicPath } from './question-format'
import { isTrackPath } from './track-path'

// A plain note is the person's own: not a file a module reads as its own (a problem, a course, a
// roadmap, a deck, a post, a topic of questions) and with no `type` (a lesson, a module's note).
// Only a plain note is named by its own `title` (see note-title.ts); a module's file is named by
// its module, which reads `title` as its own field. The index (analyzeNote) keeps the same rule.

/** Whether the file at `path` is none a module reads as its own. */
export function isPlainNotePath(path: VaultPath): boolean {
  return !(
    isProblemPath(path) ||
    isCoursePath(path) ||
    isTrackPath(path) ||
    isDeckPath(path) ||
    isInBlogDir(path) ||
    isQuestionTopicPath(path)
  )
}

/** Whether the note at `path`, whose text (or frontmatter block) is `text`, is a plain note. */
export function isPlainNote(path: VaultPath, text: string): boolean {
  return isPlainNotePath(path) && frontmatterKeyRaw(text, 'type') === null
}

/** A plain note's own title (`title:`); null for a module's file and for a note without one. */
export function plainNoteTitle(path: VaultPath, text: string): string | null {
  return isPlainNote(path, text) ? noteOwnTitle(text) : null
}
