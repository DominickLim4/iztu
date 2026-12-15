import type { Place } from '@/kernel'

// Where the training for interviews is shown, and how its addresses read below '#/treino': the
// first screen (choose and start, the history), or a round of the questions last missed
// ('#/treino/rever', where Revisão sends). A training under way is shown wherever the module is
// opened: it is kept on the device, not in the address. Light: the first load carries it.

export const INTERVIEW_MODULE_ID = 'interview'

/** The first segment of its addresses. */
export const INTERVIEW_SLUG = 'treino'

const REVIEW_SEGMENT = 'rever'

export interface InterviewLocation {
  view: 'start' | 'review'
}

export const START: InterviewLocation = { view: 'start' }

/** Never throws: anything but the review is the first screen. */
export function parseInterview(path: readonly string[]): InterviewLocation {
  return path[0] === REVIEW_SEGMENT ? { view: 'review' } : START
}

export function formatInterview(location: InterviewLocation): {
  path: readonly string[]
  query: string
} {
  return { path: location.view === 'review' ? [REVIEW_SEGMENT] : [], query: '' }
}

export function interviewPlace(view: InterviewLocation['view'] = 'start'): Place {
  return view === 'review'
    ? { name: 'module', module: INTERVIEW_MODULE_ID, path: [REVIEW_SEGMENT] }
    : { name: 'module', module: INTERVIEW_MODULE_ID }
}
