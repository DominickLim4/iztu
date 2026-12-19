import type { VaultPath } from '@/platform/types'
import { practiceProblem, type PatternReport, type PracticePick, type ReviewItem } from '@/vault'

// "Estudar agora": what the session puts together from what the vault already has, in this order:
// the reviews due, then one problem. Pure: the app reads the index and hands the facts in. A step
// with nothing to do stays in the plan, empty, with its reason. (Until 2026-12-19 a third step was
// the next lesson of a course; Cursos left the app, and a session stored with it is read without
// it: ./session.)

export type StepKind = 'review' | 'problem'

export type StudyStep =
  | {
      kind: 'review'
      /** Due items and new cards in the queue, as Revisão counts them. */
      due: number
      fresh: number
    }
  | {
      kind: 'problem'
      dir: VaultPath
      path: VaultPath
      title: string
      id?: string
      /** due: a problem the review queue has due; else why the weakest pattern's was picked. */
      reason: 'due' | PracticePick['reason']
      /** The weakest pattern it practises, once the report can compare patterns. */
      pattern?: string
    }
  | {
      kind: 'empty'
      of: StepKind
      reason: 'nothing-due' | 'no-problem'
    }

export interface PlanInput {
  /** The review queue now: whether something is ready to review, and its counts. */
  review: { ready: boolean; due: number; fresh: number }
  /** The queue's due items, most overdue first (problems among them). */
  dueItems: readonly ReviewItem[]
  patterns: PatternReport
}

export function planStudy(input: PlanInput): StudyStep[] {
  const { review } = input
  return [
    review.ready
      ? { kind: 'review', due: review.due, fresh: review.fresh }
      : { kind: 'empty', of: 'review', reason: 'nothing-due' },
    problemStep(input) ?? { kind: 'empty', of: 'problem', reason: 'no-problem' },
  ]
}

/** A due problem from the queue to redo; else the problem to practise of the weakest pattern. */
function problemStep(input: PlanInput): StudyStep | null {
  const due = input.dueItems.find((item) => item.problem !== undefined)
  if (due?.problem !== undefined) {
    return {
      kind: 'problem',
      dir: due.problem.dir,
      path: due.problem.path,
      title: due.problem.title,
      id: due.id,
      reason: 'due',
    }
  }
  const pick = practiceProblem(input.patterns)
  if (pick === null) return null
  const pattern = input.patterns.patterns.find((stats) => stats.practice === pick)?.label
  return {
    kind: 'problem',
    dir: pick.dir,
    path: pick.path,
    title: pick.title,
    reason: pick.reason,
    ...(input.patterns.ready && pattern !== undefined ? { pattern } : {}),
  }
}
