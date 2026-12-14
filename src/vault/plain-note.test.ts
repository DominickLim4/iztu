import { describe, expect, it } from 'vitest'
import { analyzeNote } from './indexer/record'
import { isPlainNote, isPlainNotePath, plainNoteTitle } from './plain-note'
import { isInBlogDir } from './blog'
import { isCoursePath } from './course-format'
import { isDeckPath } from './deck-format'
import { isProblemPath } from './problem-format'
import { isQuestionTopicPath } from './question-format'
import { isTrackPath } from './tracks'

const STAT = { size: 1, mtime: 1 }

const MODULE_FILES = [
  'problems/two-sum/problem.md',
  'courses/Python/course.md',
  'tracks/Front-end.md',
  'flashcards/Inglês/deck.md',
  'blog/2026-12-02.md',
  'questions/Redes/TCP.md',
]

describe('a plain note', () => {
  it('is any note outside the files a module reads as its own', () => {
    expect(isPlainNotePath('notes/Aula 1.md')).toBe(true)
    expect(isPlainNotePath('daily/2026-12-01.md')).toBe(true)
    expect(isPlainNotePath('Solta.md')).toBe(true)
    for (const path of MODULE_FILES) expect(isPlainNotePath(path)).toBe(false)
  })

  it('has no `type` of its own', () => {
    expect(isPlainNote('notes/A.md', '---\ntitle: "A #1"\n---\nx\n')).toBe(true)
    expect(isPlainNote('notes/A.md', 'x\n')).toBe(true)
    expect(isPlainNote('notes/A.md', '---\ntype: sonda\ntitle: B\n---\nx\n')).toBe(false)
    expect(isPlainNote('notes/A.md', '---\ntype: lesson\n---\nx\n')).toBe(false)
  })

  it('is named by its own title only when it is plain', () => {
    expect(plainNoteTitle('notes/A.md', '---\ntitle: "A #1"\n---\nx\n')).toBe('A #1')
    expect(plainNoteTitle('notes/A.md', '---\ntype: sonda\ntitle: B\n---\nx\n')).toBeNull()
    expect(plainNoteTitle('tracks/A.md', '---\ntitle: Roteiro\n---\nx\n')).toBeNull()
    expect(plainNoteTitle('notes/A.md', 'x\n')).toBeNull()
  })

  it('is what the index names by its own title, by the same rule', () => {
    const text = '---\ntitle: "Aula #1"\n---\nx\n'
    for (const path of ['notes/Aula 1.md', ...MODULE_FILES]) {
      const record = analyzeNote(text, STAT, {
        problem: isProblemPath(path),
        course: isCoursePath(path),
        track: isTrackPath(path),
        deck: isDeckPath(path),
        post: isInBlogDir(path),
        questions: isQuestionTopicPath(path),
      })
      expect(record.title !== undefined, path).toBe(isPlainNotePath(path))
    }
    const typed = analyzeNote('---\ntype: sonda\ntitle: B\n---\nx\n', STAT)
    expect(typed.title).toBeUndefined()
  })
})
