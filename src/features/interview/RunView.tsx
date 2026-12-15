import { Check, Circle, Pause, Play, Square, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type Ref } from 'react'
import { Button, ConfirmDialog } from '@/ui'
import { ChallengeStage } from './ChallengeStage'
import {
  advance,
  answer,
  choose,
  currentStage,
  finish,
  isPaused,
  pause,
  recordResult,
  remaining,
  resume,
  setCode,
  settle,
  type ChallengeResult,
  type Run,
} from './engine/run'
import { tally, trackStages } from './marks'
import { QuestionStage } from './QuestionStage'
import type { InterviewServices } from './services'
import { StageTrack } from './StageTrack'
import { interviewStrings } from './strings'
import { clockText, spokenClock } from './time'
import { useNow } from './useNow'

const s = interviewStrings.run

/**
 * What the polite line says of the clock: five minutes left, then one, each only in a training
 * longer than that. It changes twice at most, so it is said twice at most; never each second.
 */
function clockWarning(left: number, limit: number): string {
  if (left <= 0) return ''
  if (left <= 60_000 && limit > 60_000) return s.oneLeft
  if (left <= 5 * 60_000 && limit > 5 * 60_000) return s.fiveLeft
  return ''
}

export interface RunViewProps {
  run: Run
  services: InterviewServices
  onChange: (run: Run) => void
  headingRef?: Ref<HTMLHeadingElement> | undefined
}

/**
 * A training under way: the clock with its pause, the track of the stages and the tally, and the
 * stage shown. The clock is shown, never read out each second: a polite line says only when five
 * minutes and one minute are left and when the time is over. Paused, the stage stays mounted (its
 * run of the cases, its editor) but hidden and inert, so the clock cannot be beaten by pausing.
 */
export function RunView({ run, services, onChange, headingRef }: RunViewProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const paused = isPaused(run)
  const now = useNow(!paused, services.now)
  const left = remaining(run, now)
  const [ending, setEnding] = useState(false)
  const resumeRef = useRef<HTMLButtonElement>(null)
  // The stage shown when the view came: its statement does not take the keyboard from the title.
  const [firstAt] = useState(run.at)

  // The latest run, for the callbacks the stages keep.
  const latest = useRef(run)
  useEffect(() => {
    latest.current = run
  })
  const update = useCallback(
    (change: (run: Run, now: number) => Run) => {
      onChange(change(latest.current, services.now()))
    },
    [onChange, services],
  )

  // The time is over: the training ends with what was done.
  useEffect(() => {
    if (!paused && left <= 0) update(settle)
  }, [left, paused, update])

  useEffect(() => {
    if (paused) resumeRef.current?.focus()
  }, [paused])

  const stage = currentStage(run)
  const stages = trackStages(run)
  const counts = tally(run)
  const total = run.stages.length
  const nextKind = run.stages[run.at + 1]?.kind

  return (
    <div ref={rootRef} className="iv-run" data-paused={paused || undefined}>
      <header className="iv-run-head">
        <h1 ref={headingRef} tabIndex={-1} className="ui-visually-hidden">
          {s.label}
        </h1>
        <div className="iv-run-meta">
          <span className="iv-run-count" aria-hidden="true">
            {s.count(Math.min(run.at + 1, total), total)}
          </span>
          <span
            className="iv-clock"
            role="timer"
            aria-label={s.clockLabel(spokenClock(left))}
            data-low={left <= 60_000 || undefined}
          >
            {clockText(left)}
          </span>
          <span className="iv-run-tools">
            {paused ? (
              <Button
                ref={resumeRef}
                size="sm"
                variant="primary"
                icon={<Play />}
                onClick={() => {
                  update(resume)
                }}
              >
                {s.resume}
              </Button>
            ) : (
              <Button
                size="sm"
                icon={<Pause />}
                onClick={() => {
                  update(pause)
                }}
              >
                {s.pause}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={<Square />}
              onClick={() => {
                setEnding(true)
              }}
            >
              {s.end}
            </Button>
          </span>
        </div>
        <div
          className="iv-progress"
          role="progressbar"
          aria-label={s.progress(counts.done, total)}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={counts.done}
        >
          <StageTrack stages={stages} at={run.at} />
        </div>
        <ul className="iv-tally">
          <li className="iv-tally-item" data-tone="right">
            <Check aria-hidden="true" />
            {s.tallyRight(counts.right)}
          </li>
          <li className="iv-tally-item" data-tone="wrong">
            <X aria-hidden="true" />
            {s.tallyWrong(counts.wrong)}
          </li>
          <li className="iv-tally-item" data-tone="left">
            <Circle aria-hidden="true" />
            {s.tallyLeft(counts.left)}
          </li>
        </ul>
        <p className="ui-visually-hidden" aria-live="polite">
          {clockWarning(left, run.clock.limitMs)}
        </p>
      </header>

      {paused ? (
        <div className="iv-paused" data-rise="" role="status">
          <p className="iv-paused-title">{s.paused}</p>
          <p className="iv-quiet">{s.pausedHint}</p>
        </div>
      ) : null}

      <div className="iv-stage" hidden={paused} inert={paused}>
        {stage === null ? null : stage.kind === 'question' ? (
          <QuestionStage
            key={run.at}
            stage={stage}
            then={
              nextKind === 'challenge' ? 'challenge' : nextKind === undefined ? 'finish' : 'next'
            }
            focusStatement={run.at !== firstAt}
            rootRef={rootRef}
            onChoose={(index) => {
              update((current) => choose(current, index))
            }}
            onAnswer={() => {
              update((current) => answer(current))
            }}
            onNext={() => {
              update(advance)
            }}
          />
        ) : (
          <ChallengeStage
            key={run.at}
            stage={stage}
            lang={run.choice.lang}
            services={services}
            focusTitle={run.at !== firstAt}
            onCode={(code) => {
              update((current) => setCode(current, code))
            }}
            onResult={(result: ChallengeResult) => {
              update((current) => recordResult(current, result))
            }}
            onSubmit={() => {
              update(advance)
            }}
          />
        )}
      </div>

      <ConfirmDialog
        open={ending}
        onOpenChange={setEnding}
        title={s.endTitle}
        description={s.endText}
        confirmLabel={s.endConfirm}
        cancelLabel={s.endCancel}
        onConfirm={() => {
          setEnding(false)
          update((current, time) => finish(current, time))
        }}
      />
    </div>
  )
}
