import { useCallback, useEffect, useRef, useState, type Ref } from 'react'
import { useIndexData, useOpenVault, useVaultIndex } from '@/session'
import { Spinner } from '@/ui'
import type { VaultIndex } from '@/vault'
import { INTERVIEW_HISTORY, INTERVIEW_MISSED } from '@/vault/contrib/interview-queries'
import { drawReview, drawTraining, seenKey, type Pools } from './engine/draw'
import { isPaused, pause, sessionData, startRun, type Run } from './engine/run'
import type { TrainingChoice } from './engine/types'
import type { InterviewLocation } from './places'
import { Result } from './Result'
import { RunView } from './RunView'
import type { InterviewServices } from './services'
import { Setup } from './Setup'
import {
  bankFallback,
  resolveChallenge,
  resolveQuestions,
  vaultProblemRefs,
  vaultQuestionRefs,
} from './sources'
import { DEFAULT_CHOICE, readChoice, readStoredRun, type StoredRun } from './stored'
import { interviewStrings } from './strings'
import './interview.css'

/** Trainings whose questions and challenge go after the others in the next draw. */
const RECENT_SESSIONS = 3
/** How often a training running is marked as seen on the device (time with the app closed is not counted past it). */
const BEAT_MS = 10_000
/** Writes of the training to the device wait this long for the next change (typing in the editor). */
const SAVE_DELAY_MS = 300

type State =
  | { kind: 'loading' }
  | { kind: 'setup'; preparing: boolean; failed: boolean }
  | { kind: 'run'; stored: StoredRun }

const readMisses = (index: VaultIndex) => index.contribution(INTERVIEW_MISSED)

/** What was asked in the last trainings, to draw something else first. */
async function recentlySeen(index: VaultIndex): Promise<Set<string>> {
  const history = await index.contribution(INTERVIEW_HISTORY)
  const seen = new Set<string>()
  for (const session of history.slice(0, RECENT_SESSIONS)) {
    for (const question of session.questions) seen.add(seenKey(question.source, question.id))
    if (session.challenge !== null) {
      seen.add(seenKey(session.challenge.source, session.challenge.id))
    }
  }
  return seen
}

export interface InterviewScreenProps {
  location: InterviewLocation
  services: InterviewServices
  headingRef?: Ref<HTMLHeadingElement> | undefined
}

/**
 * The training for interviews: the first screen, a training under way, its result. The training
 * under way is kept on the device after each change, so leaving the screen (or the app) and coming
 * back finds it where it was, paused. Once over it is written in the event log, once.
 */
export function InterviewScreen({ location, services, headingRef }: InterviewScreenProps) {
  const { fs } = useOpenVault()
  const index = useVaultIndex()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [choice, setChoice] = useState<TrainingChoice>(DEFAULT_CHOICE)
  const misses = useIndexData(readMisses)

  // ---- the device --------------------------------------------------------------------------

  const stored = state.kind === 'run' ? state.stored : null
  const latest = useRef<StoredRun | null>(null)
  useEffect(() => {
    latest.current = stored
  })
  const save = useCallback(
    (value: StoredRun) => {
      void services.run.save(value).catch(() => undefined)
    },
    [services],
  )

  useEffect(() => {
    let live = true
    void Promise.all([
      services.run.load().catch(() => null),
      services.choice.load().catch(() => null),
    ]).then(([run, kept]) => {
      if (!live) return
      setChoice(readChoice(kept))
      const read = readStoredRun(run, services.now())
      setState(
        read === null
          ? { kind: 'setup', preparing: false, failed: false }
          : { kind: 'run', stored: read },
      )
    })
    return () => {
      live = false
    }
  }, [services])

  // Each change is written a moment later, and the end at once (a reload right after finishing
  // finds the result); a training running is marked as seen now and then.
  useEffect(() => {
    if (stored === null) return
    const timer = setTimeout(
      () => {
        save({ ...stored, beat: services.now() })
      },
      stored.run.ended === null ? SAVE_DELAY_MS : 0,
    )
    return () => {
      clearTimeout(timer)
    }
  }, [save, services, stored])

  const running = stored !== null && stored.run.ended === null && !isPaused(stored.run)
  useEffect(() => {
    if (!running) return
    const beat = () => {
      const current = latest.current
      if (current !== null) save({ ...current, beat: services.now() })
    }
    const timer = setInterval(beat, BEAT_MS)
    window.addEventListener('pagehide', beat)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pagehide', beat)
    }
  }, [running, save, services])

  // Leaving the screen pauses the training.
  useEffect(
    () => () => {
      const current = latest.current
      if (current?.run.ended !== null || isPaused(current.run)) return
      const now = services.now()
      save({ ...current, run: pause(current.run, now), beat: now })
    },
    [save, services],
  )

  // ---- the event log ------------------------------------------------------------------------

  const recording = useRef<string | null>(null)
  useEffect(() => {
    if (stored?.run.ended == null || stored.recorded) return
    const key = stored.run.startedAt
    if (recording.current === key) return
    recording.current = key
    const done = () => {
      setState((current) =>
        current.kind === 'run' && current.stored.run.startedAt === key
          ? { kind: 'run', stored: { ...current.stored, recorded: true } }
          : current,
      )
    }
    services.record(sessionData(stored.run)).then(
      (result) => {
        if (result.status === 'failed')
          services.announce(interviewStrings.result.notSaved, 'negative')
        else done()
      },
      () => {
        services.announce(interviewStrings.result.notSaved, 'negative')
      },
    )
  }, [services, stored])

  // ---- starting ----------------------------------------------------------------------------

  const begin = useCallback(
    async (mode: Run['mode']) => {
      setState({ kind: 'setup', preparing: true, failed: false })
      try {
        if (index === null) throw new Error('the index is not open')
        const { BANK } = await import('./bank')
        const now = services.now()
        let run: Run | null
        if (mode === 'review') {
          const missed = await index.contribution(INTERVIEW_MISSED)
          const vaultQuestions = missed.some((miss) => miss.source === 'vault')
            ? await vaultQuestionRefs(index)
            : []
          const questions = await resolveQuestions(
            fs,
            drawReview(missed, { bank: BANK, vaultQuestions }),
          )
          run =
            questions.length === 0
              ? null
              : startRun({ mode, choice, questions, challenge: null, now })
        } else {
          const pools: Pools = {
            bank: BANK,
            vaultQuestions: choice.vaultQuestions ? await vaultQuestionRefs(index) : [],
            vaultProblems: choice.vaultProblems ? await vaultProblemRefs(index) : [],
          }
          const draw = drawTraining(pools, choice, services.random(), await recentlySeen(index))
          const [questions, challenge] = await Promise.all([
            resolveQuestions(fs, draw.questions),
            resolveChallenge(fs, draw.challenge, choice.lang, () =>
              bankFallback(BANK, choice.difficulty, choice.lang),
            ),
          ])
          run = startRun({ mode, choice, questions, challenge, now })
          // The challenge's language starts loading now (Python takes a while the first time).
          services.prepare(choice.lang)
        }
        if (run === null) {
          services.announce(interviewStrings.revisit.nothing, 'positive')
          setState({ kind: 'setup', preparing: false, failed: false })
          services.goStart()
          return
        }
        setState({ kind: 'run', stored: { v: 1, run, beat: now, recorded: false } })
      } catch {
        setState({ kind: 'setup', preparing: false, failed: true })
      }
    },
    [choice, fs, index, services],
  )

  // Revisão sends to '#/treino/rever': a round of the misses starts there, unless one is under way.
  const reviewAsked = useRef(false)
  useEffect(() => {
    if (location.view !== 'review') {
      reviewAsked.current = false
      return
    }
    if (reviewAsked.current || state.kind !== 'setup' || state.preparing || index === null) return
    reviewAsked.current = true
    void begin('review')
  }, [begin, index, location.view, state])

  const onChoice = (next: TrainingChoice) => {
    setChoice(next)
    void services.choice.save(next).catch(() => undefined)
  }

  const again = () => {
    void services.run.clear().catch(() => undefined)
    setState({ kind: 'setup', preparing: false, failed: false })
    if (location.view === 'review') services.goStart()
  }

  // ---- what is shown -----------------------------------------------------------------------

  if (state.kind === 'loading') {
    return (
      <div className="iv-screen">
        <p className="iv-state" role="status">
          <Spinner size={14} label={null} />
          {interviewStrings.setup.preparing}
        </p>
      </div>
    )
  }
  if (state.kind === 'setup') {
    return (
      <div className="iv-screen" data-view="setup">
        <Setup
          choice={choice}
          onChoice={onChoice}
          preparing={state.preparing}
          failed={state.failed}
          onStart={() => {
            void begin('training')
          }}
          onReview={() => {
            void begin('review')
          }}
          headingRef={headingRef}
        />
      </div>
    )
  }
  const { run } = state.stored
  if (run.ended !== null) {
    return (
      <div className="iv-screen" data-view="result">
        <Result
          run={run}
          misses={misses.status === 'ready' ? misses.value.length : 0}
          headingRef={headingRef}
          onAgain={again}
          onReview={() => {
            void services.run.clear().catch(() => undefined)
            void begin('review')
          }}
        />
      </div>
    )
  }
  return (
    <div className="iv-screen" data-view="run">
      <RunView
        run={run}
        services={services}
        headingRef={headingRef}
        onChange={(next) => {
          setState((current) =>
            current.kind === 'run'
              ? { kind: 'run', stored: { ...current.stored, run: next } }
              : current,
          )
        }}
      />
    </div>
  )
}
