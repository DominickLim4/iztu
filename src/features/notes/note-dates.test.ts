import { afterEach, describe, expect, it } from 'vitest'
import { createdLine, editedLine, noteCreated } from './note-dates'

// The line under a note's title: when it was last edited (the file's time), in the device's zone
// now, and when it was created (its `created`, else the date of a daily note) for the detail.

const original = process.env['TZ']

afterEach(() => {
  if (original === undefined) delete process.env['TZ']
  else process.env['TZ'] = original
})

describe('editedLine', () => {
  // 2026-12-14 15:00 in Brasília (UTC−3).
  const now = new Date('2026-12-14T18:00:00.000Z')

  it('says today and yesterday with the local time, and other days by their date', () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    expect(editedLine(Date.parse('2026-12-14T17:32:00.000Z'), now)).toBe('Editada hoje às 14:32')
    expect(editedLine(Date.parse('2026-12-13T12:05:00.000Z'), now)).toBe('Editada ontem às 9:05')
    expect(editedLine(Date.parse('2026-12-12T12:05:00.000Z'), now)).toBe('Editada em 12 de dez.')
    expect(editedLine(Date.parse('2025-12-12T12:05:00.000Z'), now)).toBe(
      'Editada em 12 de dez. de 2025',
    )
  })

  it('counts the day in the device’s zone: 01:30 UTC is still yesterday evening in Brasília', () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    expect(editedLine(Date.parse('2026-12-14T01:30:00.000Z'), now)).toBe('Editada ontem às 22:30')
    process.env['TZ'] = 'Asia/Tokyo'
    // The same instants seen from Tokyo (UTC+9): now is 03:00 on the 15th.
    expect(editedLine(Date.parse('2026-12-14T01:30:00.000Z'), now)).toBe('Editada ontem às 10:30')
  })

  it('says nothing for a time it cannot read', () => {
    expect(editedLine(0, now)).toBeNull()
    expect(editedLine(Number.NaN, now)).toBeNull()
  })
})

describe('noteCreated and createdLine', () => {
  it('reads the `created` time of the frontmatter, said in the device’s zone', () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    const created = noteCreated(
      '---\nid: x\ncreated: 2026-12-03T13:15:00.000Z\n---\n',
      'notes/a.md',
    )
    expect(created).toEqual({ at: new Date('2026-12-03T13:15:00.000Z'), time: true })
    expect(created === null ? null : createdLine(created)).toBe(
      'Criada em 3 de dezembro de 2026 às 10:15',
    )
  })

  it('takes a calendar date as a day, without moving it across zones', () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    const created = noteCreated('---\ncreated: 2026-12-01\n---\n', 'notes/a.md')
    expect(created?.time).toBe(false)
    expect(created === null ? null : createdLine(created)).toBe('Criada em 1 de dezembro de 2026')
  })

  it('takes a daily note’s day from its name when it says no `created`', () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    const created = noteCreated(null, 'daily/2026-12-07.md')
    expect(created === null ? null : createdLine(created)).toBe('Criada em 7 de dezembro de 2026')
  })

  it('knows no creation for a note that says none, or says it wrongly', () => {
    expect(noteCreated(null, 'notes/a.md')).toBeNull()
    expect(noteCreated('---\ncreated: ontem\n---\n', 'notes/a.md')).toBeNull()
    expect(noteCreated('---\ncreated: 2026-13-40\n---\n', 'notes/a.md')).toBeNull()
  })
})
