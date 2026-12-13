import type { Place } from '@/kernel'

// Where Revisão is shown, and how its addresses read below '#/review': the queue, or a session
// started at once ('?comecar', the "Começar revisão" command's). The addresses are the ones the app
// has always written, so links and history keep opening the same place. Light: the first load
// carries it.

export const REVIEW_ID = 'review'

/** The part after '?' that starts a session at once. */
const START_QUERY = 'comecar'

/** Revisão's queue; `start`: a session begins there at once. */
export interface ReviewLocation {
  start: boolean
}

/** Never throws: anything below '#/review' but the start is the queue. */
export function parseReview(_path: readonly string[], query: string): ReviewLocation {
  return { start: query === START_QUERY }
}

export function formatReview(location: ReviewLocation): { path: readonly string[]; query: string } {
  return { path: [], query: location.start ? START_QUERY : '' }
}

/** The guide starts by itself on the queue, never on a session started at once. */
export function reviewStartsTour(location: ReviewLocation): boolean {
  return !location.start
}

/** Revisão's place; with `start`, a session begins there at once. */
export function reviewPlace(start: boolean): Place {
  return start
    ? { name: 'module', module: REVIEW_ID, query: START_QUERY }
    : { name: 'module', module: REVIEW_ID }
}

/** Whether `place` is Revisão's (the queue or a session). */
export function isReviewPlace(place: Place): boolean {
  return place.name === 'module' && place.module === REVIEW_ID
}
