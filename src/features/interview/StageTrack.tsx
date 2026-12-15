import { Code2 } from 'lucide-react'

// The training as a track, one tick per stage, the challenge a wider one at the end with its own
// mark: the stage shown stands taller. The design of Questões' practice track (M4), copied into
// this module. Decoration for the eye: the progressbar's name and the tally say the same in words.

export type StageMark = 'right' | 'wrong' | 'open' | 'partial'

export interface TrackStage {
  mark: StageMark
  challenge: boolean
}

export function StageTrack({
  stages,
  at,
  className,
}: {
  stages: readonly TrackStage[]
  /** The stage shown, or null (the result). */
  at: number | null
  className?: string
}) {
  return (
    <span className={['iv-track', className].filter(Boolean).join(' ')} aria-hidden="true">
      {stages.map((stage, index) => (
        <span
          key={index}
          className="iv-track-part"
          data-mark={stage.mark}
          data-challenge={stage.challenge || undefined}
          data-current={index === at || undefined}
        >
          {stage.challenge ? <Code2 /> : null}
        </span>
      ))}
    </span>
  )
}
