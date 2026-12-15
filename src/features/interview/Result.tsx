import { Check, Circle, Code2, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, type Ref } from 'react'
import { Button, InlineMarkdown } from '@/ui'
import { isRight, summary, type Run } from './engine/run'
import { trackStages } from './marks'
import { StageTrack } from './StageTrack'
import { LANG_TEXT, interviewStrings, letter } from './strings'
import { durationText } from './time'
import { focusIsLost } from './focus'

const r = interviewStrings.result

export interface ResultProps {
  run: Run
  /** Questions last missed, counting this training's: offers "Rever erros" when there are any. */
  misses: number
  headingRef?: Ref<HTMLHeadingElement> | undefined
  onAgain: () => void
  onReview: () => void
}

/**
 * The training's result: the score and the challenge's cases, the time in all and per stage, the
 * reference solution of the challenge beside the person's code, and the questions to study again
 * with their right answer and explanation.
 */
export function Result({ run, misses, headingRef, onAgain, onReview }: ResultProps) {
  const sum = summary(run)
  const rootRef = useRef<HTMLDivElement>(null)
  // The control that ended it is gone: the keyboard goes to the title, so the result is read out.
  useEffect(() => {
    const title = rootRef.current?.querySelector<HTMLElement>('.iv-result-title') ?? null
    if (focusIsLost(title)) {
      title?.focus()
    }
  }, [])
  const title = run.ended === 'time' ? r.time : run.mode === 'review' ? r.reviewDone : r.done
  const challengeStage = run.stages.find((stage) => stage.kind === 'challenge')
  const missed = run.stages.flatMap((stage, index) =>
    stage.kind === 'question' && !(stage.answered && isRight(stage.question, stage.chosen))
      ? [{ stage, index }]
      : [],
  )
  // Each question's number among the questions (the challenge has none).
  const numbers = run.stages.reduce<number[]>(
    (list, stage) => [...list, (list.at(-1) ?? 0) + (stage.kind === 'question' ? 1 : 0)],
    [],
  )

  return (
    <div ref={rootRef} className="iv-result">
      <header className="iv-result-head" data-rise="">
        <h1 ref={headingRef} tabIndex={-1} className="iv-result-title">
          {title}
        </h1>
        <div className="iv-result-figures">
          <p className="iv-score">
            <span aria-hidden="true">
              {r.score(sum.right, sum.questions)}{' '}
              <span className="iv-score-unit">{r.scoreUnit}</span>
            </span>
            <span className="ui-visually-hidden">{r.scoreLabel(sum.right, sum.questions)}</span>
          </p>
          <dl className="iv-figures">
            {challengeStage === undefined ? null : (
              <div>
                <dt>{r.challenge}</dt>
                <dd>
                  {sum.challenge === null
                    ? r.challengeNone
                    : r.challengeCases(sum.challenge.passed, sum.challenge.total)}
                </dd>
              </div>
            )}
            <div>
              <dt>{r.total}</dt>
              <dd>{durationText(sum.spentMs)}</dd>
            </div>
          </dl>
        </div>
        <StageTrack className="iv-result-track" stages={trackStages(run)} at={null} />
      </header>

      <section className="iv-result-section" aria-labelledby="iv-stages-title" data-rise="">
        <h2 id="iv-stages-title" className="iv-section-title">
          {r.stages}
        </h2>
        <ol className="iv-stage-times">
          {run.stages.map((stage, index) => {
            const state =
              stage.kind === 'challenge'
                ? null
                : !stage.answered
                  ? 'open'
                  : isRight(stage.question, stage.chosen)
                    ? 'right'
                    : 'wrong'
            return (
              <li key={index} className="iv-stage-time" data-state={state ?? undefined}>
                <span className="iv-stage-icon" aria-hidden="true">
                  {state === null ? (
                    <Code2 />
                  ) : state === 'right' ? (
                    <Check />
                  ) : state === 'wrong' ? (
                    <X />
                  ) : (
                    <Circle />
                  )}
                </span>
                <span className="iv-stage-name">
                  {stage.kind === 'challenge'
                    ? stage.challenge.title
                    : r.stageQuestion(numbers[index] ?? 0)}
                  {state === null ? null : (
                    <span className="iv-quiet">
                      {' · '}
                      {state === 'right'
                        ? r.stateRight
                        : state === 'wrong'
                          ? r.stateWrong
                          : r.stateOpen}
                    </span>
                  )}
                </span>
                <span className="iv-num">
                  {stage.ms === null ? r.stageNotReached : durationText(stage.ms)}
                </span>
              </li>
            )
          })}
        </ol>
      </section>

      {challengeStage?.kind === 'challenge' ? (
        <section className="iv-result-section" aria-labelledby="iv-solution-title" data-rise="">
          <h2 id="iv-solution-title" className="iv-section-title">
            {r.solution}
          </h2>
          {challengeStage.challenge.solution === null ? (
            <p className="iv-quiet">{r.noSolution}</p>
          ) : (
            <figure className="iv-snippet">
              <figcaption className="iv-snippet-lang">
                {r.solutionIn(LANG_TEXT[run.choice.lang])}
              </figcaption>
              <pre className="iv-code" tabIndex={0}>
                <code>{challengeStage.challenge.solution}</code>
              </pre>
            </figure>
          )}
          {challengeStage.ms === null ? null : (
            <details className="iv-yours">
              <summary>{r.yourCode}</summary>
              <pre className="iv-code" tabIndex={0}>
                <code>{challengeStage.code}</code>
              </pre>
            </details>
          )}
        </section>
      ) : null}

      {missed.length === 0 ? null : (
        <section className="iv-result-section" aria-labelledby="iv-misses-title" data-rise="">
          <h2 id="iv-misses-title" className="iv-section-title">
            {r.misses}
          </h2>
          <ul className="iv-misses">
            {missed.map(({ stage, index }) => (
              <li key={index} className="iv-miss">
                <p className="iv-miss-prompt">
                  <InlineMarkdown text={stage.question.prompt} />
                </p>
                {stage.question.code === undefined ? null : (
                  <pre className="iv-code" tabIndex={0}>
                    <code>{stage.question.code.text}</code>
                  </pre>
                )}
                <p className="iv-miss-answer">
                  {r.missRight(
                    stage.question.answer
                      .map((at) =>
                        stage.question.shape === 'truefalse'
                          ? (stage.question.options[at] ?? '')
                          : `${letter(at)}) ${stage.question.options[at] ?? ''}`,
                      )
                      .join('; '),
                  )}
                </p>
                {stage.question.explanation === undefined ? null : (
                  <p className="iv-explanation">
                    <InlineMarkdown text={stage.question.explanation} />
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="iv-result-actions">
        <Button variant="primary" onClick={onAgain}>
          {r.again}
        </Button>
        {misses > 0 ? (
          <Button icon={<RotateCcw />} onClick={onReview}>
            {r.review}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
