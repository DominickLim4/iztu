import { describe, expect, it } from 'vitest'
import { notesStrings } from './strings'

describe('why a note was not saved', () => {
  it('says a read-only place apart from an unexpected failure', () => {
    const readOnly = notesStrings.errors.body('read-only')
    expect(readOnly).not.toBe(notesStrings.errors.body('surpresa'))
    expect(readOnly).not.toBe(notesStrings.errors.body('unavailable'))
  })
})
