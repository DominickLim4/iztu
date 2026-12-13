import type { Place } from '@/kernel'
import { STUDY_ID } from './labels'

// Where Estudar agora is: one screen, at '#/estudar' (the plan, the session going on, the summary).
// Anything below its address is that screen. Light: the first load carries it.

/** Estudar agora has one place: its location says nothing. */
export type StudyLocation = null

export function parseStudy(): StudyLocation {
  return null
}

export function formatStudy(): { path: readonly string[]; query: string } {
  return { path: [], query: '' }
}

export const studyPlace: Place = { name: 'module', module: STUDY_ID }
