import { z } from 'zod'
import { answer, type DomainContribution, type IndexView } from '@/vault/contrib'
import {
  INTERVIEW_ID,
  INTERVIEW_SESSION,
  interviewSessionSchema,
  type InterviewMiss,
  type InterviewSession,
  type InterviewSessionData,
} from './interview-format'
import { INTERVIEW_HISTORY, INTERVIEW_MISSED } from './interview-queries'

// The interview training's part of the index: its 'interview.session' events, read back as the
// history of trainings and as the questions to see again. It reads nothing of the vault's files:
// the trainings live only in the log.

/**
 * Every training, oldest first (the log's order), as its events hold it. A training is written
 * once, but a reload in the instant between writing it and the device noting so writes it again:
 * the same start is the same training, and only its first event counts.
 */
function sessions(view: IndexView): InterviewSession[] {
  return view.memo('sessions', () => {
    const seen = new Set<string>()
    const kept: InterviewSession[] = []
    for (const event of view.ext()) {
      const data = event.data as InterviewSessionData
      if (seen.has(data.startedAt)) continue
      seen.add(data.startedAt)
      kept.push({ ...data, event: event.id, at: event.at })
    }
    return kept
  })
}

function history(view: IndexView): InterviewSession[] {
  return [...sessions(view)].reverse()
}

/** The questions last answered wrong, by source and id, most recent first. */
function missed(view: IndexView): InterviewMiss[] {
  const last = new Map<string, InterviewMiss & { right: boolean }>()
  for (const session of sessions(view)) {
    for (const question of session.questions) {
      if (question.right === null) continue
      const key = `${question.source}\u0000${question.id}`
      // The log's order: a later answer replaces an earlier one, and the key moves to the end.
      last.delete(key)
      last.set(key, {
        id: question.id,
        source: question.source,
        at: session.at,
        right: question.right,
      })
    }
  }
  return [...last.values()]
    .filter((item) => !item.right)
    .reverse()
    .map(({ id, source, at }) => ({ id, source, at }))
}

export const interviewContribution: DomainContribution = {
  id: INTERVIEW_ID,
  ext: { [INTERVIEW_SESSION]: interviewSessionSchema },
  queries: [
    answer(INTERVIEW_HISTORY, z.tuple([]), history),
    answer(INTERVIEW_MISSED, z.tuple([]), missed),
  ],
}
