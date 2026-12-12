import { afterEach, describe, expect, it } from 'vitest'
import { forgetNoteEdit, forgetNoteEdits, noteEditRequested } from './note-edit'
import { installNoteLineFocus, showPlace } from './note-line'

// A note asked for in the notes' editor (`{ name: 'note', path, edit: true }`): the request is
// known by the time the note shows, so an area that would show the note its own way (a lesson, on
// its course's screen) leaves it in the editor.

let undo: () => void = () => undefined
afterEach(() => {
  undo()
  forgetNoteEdits()
})

describe('a note asked for in the editor', () => {
  it('is known as asked by the time it shows, as the vault compares paths', () => {
    const seen: boolean[] = []
    showPlace({ name: 'note', path: 'courses/Py/01-a.md', edit: true }, () => {
      seen.push(noteEditRequested('courses/Py/01-a.md'))
    })
    expect(seen).toEqual([true])
    expect(noteEditRequested('Courses/py/01-A.md')).toBe(true)
    expect(noteEditRequested('courses/Py/02-b.md')).toBe(false)
  })

  it('is not asked by a note shown without it, nor by any other place', () => {
    showPlace({ name: 'note', path: 'courses/Py/01-a.md' }, () => undefined)
    showPlace({ name: 'note', path: 'courses/Py/01-a.md', line: 2 }, () => undefined)
    showPlace({ name: 'file', path: 'courses/Py/01-a.md' }, () => undefined)
    showPlace({ name: 'item', path: 'courses/Py/01-a.md' }, () => undefined)
    expect(noteEditRequested('courses/Py/01-a.md')).toBe(false)
  })

  it('is asked before the notes are asked for the caret on a line', async () => {
    const seen: boolean[] = []
    undo = installNoteLineFocus((path) => {
      seen.push(noteEditRequested(path))
      return Promise.resolve()
    })
    await new Promise<void>((done) => {
      showPlace({ name: 'note', path: 'notes/a.md', line: 3, edit: true }, done)
    })
    expect(seen).toEqual([true])
  })

  it('is forgotten one by one (the note got its tab) and all at once (the vault closed)', () => {
    showPlace({ name: 'note', path: 'courses/Py/01-a.md', edit: true }, () => undefined)
    showPlace({ name: 'note', path: 'courses/Py/02-b.md', edit: true }, () => undefined)
    forgetNoteEdit('COURSES/py/01-a.md')
    expect(noteEditRequested('courses/Py/01-a.md')).toBe(false)
    expect(noteEditRequested('courses/Py/02-b.md')).toBe(true)
    forgetNoteEdits()
    expect(noteEditRequested('courses/Py/02-b.md')).toBe(false)
  })
})
