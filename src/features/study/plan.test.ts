import { describe, expect, it } from 'vitest'
import type { PatternReport, PatternStats, ReviewItem } from '@/vault'
import { planStudy, type PlanInput } from './plan'

// What "Estudar agora" puts together: the reviews due, then one problem.

function stats(label: string, practice: PatternStats['practice']): PatternStats {
  return {
    label,
    problems: 2,
    tried: 1,
    solved: 0,
    firstTry: { solved: 0, tried: 1 },
    medianSolveMs: null,
    lastPracticeAt: null,
    daysSincePractice: null,
    practice,
  }
}

const NO_PATTERNS: PatternReport = { patterns: [], tried: 0, ready: false }

function dueProblem(slug: string): ReviewItem {
  return {
    key: `problem:p-${slug}`,
    kind: 'problem',
    id: `p-${slug}`,
    memory: null,
    preview: [],
    problem: {
      path: `problems/${slug}/problem.md`,
      dir: `problems/${slug}`,
      title: `Problema ${slug}`,
      paths: [],
    },
  }
}

function input(extra: Partial<PlanInput> = {}): PlanInput {
  return {
    review: { ready: false, due: 0, fresh: 0 },
    dueItems: [],
    patterns: NO_PATTERNS,
    ...extra,
  }
}

describe('planStudy', () => {
  it('has the two steps in order, each empty with its reason when there is nothing', () => {
    expect(planStudy(input())).toEqual([
      { kind: 'empty', of: 'review', reason: 'nothing-due' },
      { kind: 'empty', of: 'problem', reason: 'no-problem' },
    ])
  })

  it('reviews what the queue has ready', () => {
    const [review] = planStudy(input({ review: { ready: true, due: 7, fresh: 3 } }))
    expect(review).toEqual({ kind: 'review', due: 7, fresh: 3 })
  })

  it('redoes a due problem before practising the weakest pattern', () => {
    const report: PatternReport = {
      patterns: [
        stats('Grafos', {
          path: 'problems/g/problem.md',
          dir: 'problems/g',
          title: 'G',
          reason: 'unsolved',
        }),
      ],
      tried: 3,
      ready: true,
    }
    const due = planStudy(
      input({ dueItems: [dueProblem('a'), dueProblem('b')], patterns: report }),
    )[1]
    expect(due).toEqual({
      kind: 'problem',
      dir: 'problems/a',
      path: 'problems/a/problem.md',
      title: 'Problema a',
      id: 'p-a',
      reason: 'due',
    })
    const practice = planStudy(input({ patterns: report }))[1]
    expect(practice).toEqual({
      kind: 'problem',
      dir: 'problems/g',
      path: 'problems/g/problem.md',
      title: 'G',
      reason: 'unsolved',
      pattern: 'Grafos',
    })
  })

  it('names the weakest pattern only once the report can compare', () => {
    const report: PatternReport = {
      patterns: [
        stats('Pilhas', null),
        stats('Grafos', {
          path: 'problems/g/problem.md',
          dir: 'problems/g',
          title: 'G',
          reason: 'untried',
        }),
      ],
      tried: 1,
      ready: false,
    }
    expect(planStudy(input({ patterns: report }))[1]).toEqual({
      kind: 'problem',
      dir: 'problems/g',
      path: 'problems/g/problem.md',
      title: 'G',
      reason: 'untried',
    })
  })
})
