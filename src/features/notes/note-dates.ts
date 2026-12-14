import type { VaultPath } from '@/platform/types'
import {
  dailyNoteDate,
  formatInstant,
  frontmatterKeyValue,
  isCalendarDate,
  localDayOf,
  longLocalDate,
} from '@/vault'
import { notesStrings } from '@/features/notes/strings'

// The dates of a note as the line under its title says them, in the device's zone as it is now
// (see local-time.ts in the vault). Nothing is written to know them:
// - last edited: the time of the file as last read or written (its stat), which moves with every
//   save, here or elsewhere; a vault restored from a copy has the time it was restored at;
// - created: the note's `created` (written by the app when it creates a note: an instant; or a
//   calendar date, as other apps write it), else the day in a daily note's name. A note that says
//   neither has no creation date: the line then says only when it was edited.

const text = notesStrings.dates

const CLOCK: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
const DAY_YEAR: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

/** When a note was created: an instant (`time`), or a day without a time. */
export interface NoteCreated {
  at: Date
  time: boolean
}

/** The local day before `now`, 'AAAA-MM-DD' (by the calendar, not 24 hours back). */
function yesterdayOf(now: Date): string {
  return localDayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12))
}

/**
 * 'Editada hoje às 14:32', 'Editada ontem às 9:05', 'Editada em 12 de dez.' (this year) or
 * 'Editada em 12 de dez. de 2025'; null for a time it cannot read (0: a file without one).
 */
export function editedLine(mtime: number, now: Date = new Date()): string | null {
  if (!Number.isFinite(mtime) || mtime <= 0) return null
  const day = localDayOf(mtime)
  const clock = formatInstant(mtime, CLOCK)
  if (day === localDayOf(now)) return text.editedToday(clock)
  if (day === yesterdayOf(now)) return text.editedYesterday(clock)
  const sameYear = day.slice(0, 4) === localDayOf(now).slice(0, 4)
  return text.editedOn(formatInstant(mtime, sameYear ? DAY : DAY_YEAR))
}

/** A calendar date 'AAAA-MM-DD' as the local noon of that day (no zone moves it to another). */
function calendarDay(date: string): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

/**
 * When the note at `path` was created, from its frontmatter's `created` (an ISO instant or a
 * calendar date), else the day in a daily note's name; null when neither says it.
 */
export function noteCreated(frontmatter: string | null, path: VaultPath): NoteCreated | null {
  const written = frontmatter === null ? null : frontmatterKeyValue(frontmatter, 'created')
  if (written !== null) {
    const value = written.trim()
    if (isCalendarDate(value)) return { at: calendarDay(value), time: false }
    if (/^\d{4}-\d{2}-\d{2}T/u.test(value)) {
      const at = new Date(value)
      if (!Number.isNaN(at.getTime())) return { at, time: true }
    }
  }
  const daily = dailyNoteDate(path)
  return daily === null ? null : { at: calendarDay(daily), time: false }
}

/** 'Criada em 3 de dezembro de 2026 às 10:15', or without the time for a day. */
export function createdLine(created: NoteCreated): string {
  const day = longLocalDate(created.at)
  return created.time ? text.createdAt(day, formatInstant(created.at, CLOCK)) : text.createdOn(day)
}
