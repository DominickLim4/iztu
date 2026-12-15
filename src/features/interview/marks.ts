import { isRight, type Run } from './engine/run'
import type { TrackStage } from './StageTrack'

// How each stage of a training stands, for its track and its tally: a question right, wrong or
// still open; the challenge passed, partly passed, failed or not yet run.

export function trackStages(run: Run): TrackStage[] {
  return run.stages.map((stage) => {
    if (stage.kind === 'question') {
      return {
        challenge: false,
        mark: !stage.answered ? 'open' : isRight(stage.question, stage.chosen) ? 'right' : 'wrong',
      }
    }
    const result = stage.result
    return {
      challenge: true,
      mark:
        result === null
          ? 'open'
          : result.passed === result.total
            ? 'right'
            : result.passed > 0
              ? 'partial'
              : 'wrong',
    }
  })
}

/** The questions right and wrong so far, and the stages still to do. */
export function tally(run: Run): { right: number; wrong: number; left: number; done: number } {
  let right = 0
  let wrong = 0
  let left = 0
  run.stages.forEach((stage, index) => {
    if (stage.kind === 'question') {
      if (!stage.answered) left++
      else if (isRight(stage.question, stage.chosen)) right++
      else wrong++
    } else if (index >= run.at) left++
  })
  return { right, wrong, left, done: run.stages.length - left }
}
