import { Check, Circle, CircleDot, X } from 'lucide-react'
import type { ProgressMark, PracticeProgress } from './session'
import { questionsStrings } from './strings'
import { stateShares } from './tree'

const s = questionsStrings.session

/** Up to this many questions the track has one tick each; past it, runs of a state join up. */
const TICKS = 60

interface Run {
  mark: ProgressMark
  length: number
  current: boolean
}

/** The marks as runs of the same state; the question shown is a run of its own. */
function runs(marks: readonly ProgressMark[], at: number | null): Run[] {
  const out: Run[] = []
  marks.forEach((mark, index) => {
    const current = index === at
    const last = out[out.length - 1]
    if (last?.mark === mark && !last.current && !current) last.length++
    else out.push({ mark, length: 1, current })
  })
  return out
}

/**
 * The practice as a track, one tick per question in order: right, wrong, answered (correcting at
 * the end), not yet; the question shown stands taller. Decoration for the eye: the numbers beside
 * it, and the progressbar's name, say the same in words.
 */
export function ProgressTrack({
  marks,
  at,
  className,
}: {
  marks: readonly ProgressMark[]
  /** The question shown, or null (the result). */
  at: number | null
  className?: string
}) {
  const ticks = marks.length <= TICKS
  const parts: Run[] = ticks
    ? marks.map((mark, index) => ({ mark, length: 1, current: index === at }))
    : runs(marks, at)
  return (
    <span
      className={['qz-track', className].filter(Boolean).join(' ')}
      data-ticks={ticks || undefined}
      aria-hidden="true"
    >
      {parts.map((part, index) => (
        <span
          key={index}
          className="qz-track-part"
          data-mark={part.mark}
          data-current={part.current || undefined}
          style={{ flexGrow: part.length }}
        />
      ))}
    </span>
  )
}

/** The hits so far, the misses and what is left; answered and left when correcting at the end. */
export function ProgressTally({ progress }: { progress: PracticeProgress }) {
  return (
    <ul className="qz-tally">
      {progress.right === null || progress.wrong === null ? (
        <li className="qz-tally-item" data-tone="answered">
          <CircleDot aria-hidden="true" />
          {s.tallyAnswered(progress.answered)}
        </li>
      ) : (
        <>
          <li className="qz-tally-item" data-tone="right">
            <Check aria-hidden="true" />
            {s.tallyRight(progress.right)}
          </li>
          <li className="qz-tally-item" data-tone="wrong">
            <X aria-hidden="true" />
            {s.tallyWrong(progress.wrong)}
          </li>
        </>
      )}
      <li className="qz-tally-item" data-tone="left">
        <Circle aria-hidden="true" />
        {s.tallyLeft(progress.left)}
      </li>
    </ul>
  )
}

/**
 * A topic's bar: its questions last answered right, wrong, and not answered, as shares of all of
 * them. Decoration for the eye; the numbers under it say the same in words.
 */
export function TopicBar({ counts }: { counts: { total: number; right: number; wrong: number } }) {
  const shares = stateShares(counts)
  const parts = (['right', 'wrong', 'open'] as const).filter((mark) => shares[mark] > 0)
  return (
    <span className="qz-topic-bar" aria-hidden="true">
      {parts.length === 0 ? (
        <span className="qz-topic-bar-part" data-mark="open" style={{ flexGrow: 1 }} />
      ) : (
        parts.map((mark) => (
          <span
            key={mark}
            className="qz-topic-bar-part"
            data-mark={mark}
            style={{ flexGrow: shares[mark] }}
          />
        ))
      )}
    </span>
  )
}
