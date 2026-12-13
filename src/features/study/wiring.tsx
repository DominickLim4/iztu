import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  focusTimerSlot,
  go,
  registerCommands,
  useFocusedPlace,
  useModuleHost,
  useModules,
  type FocusTimer,
  type LogChanges,
  type Place,
  type RunningFocus,
  type ScreenProps,
} from '@/kernel'
import { useIndexData, useOpenVault, useVaultIndex } from '@/session'
import { Spinner } from '@/ui'
import { pathKey, type FocusSubject, type VaultIndex } from '@/vault'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'
import { PROBLEMS_LIST, PROBLEMS_PATTERNS } from '@/vault/contrib/problems-queries'
import { TRACKS_LIST } from '@/vault/contrib/tracks-queries'
import { studyLabels } from './labels'
import { ensureStudy, useLoaded, type Loaded } from './loaded'
import { planStudy, type StudyStep } from './plan'
import { studyPlace, type StudyLocation } from './places'
import {
  activeStep,
  advance,
  endStudy,
  ownsFocus,
  startStudy,
  stepComplete,
  type StudyState,
} from './session'
import { showsStep, stepPlace, reviewService } from './steps'
import { minutesText, studyStrings } from './strings'
import { StudyScreen } from './StudyScreen'
import { StudyStrip } from './StudyStrip'

// Estudar agora's screen and its strip over the panes, loaded on demand: the study feature plans
// and follows the session, and each step is done in the screen that already exists for it
// (Revisão, a problem's workspace, the course screen). No other module is imported: this reads the
// index (the queries of Problemas, Cursos and Roadmaps), asks Revisão for today's queue by its
// service (`reviewSlot`), starts and ends the focus timer by its service (`focusTimerSlot`) and
// moves the focused pane by places. The session lives only on this device (see ./loaded).

export { parseStudyState } from './session'

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone
/** How often the strip looks at the clock (the reviews' time budget). */
const TICK_MS = 10_000

const NOTHING = () => undefined
const NO_CHANGES = () => NOTHING
const NO_VERSION = () => 0

/** The focus timer a module gives; null without one. */
function useFocusTimer(): FocusTimer | null {
  return useModules().slot(focusTimerSlot).get('timer')?.value ?? null
}

/** The session running now, followed as it changes; null when none runs or there is no timer. */
function useRunningFocus(): RunningFocus | null {
  const timer = useFocusTimer()
  return useSyncExternalStore(
    (listener) => timer?.subscribe(listener) ?? NOTHING,
    () => timer?.running() ?? null,
  )
}

/** Changes whenever this page wrote to the event log (see ModuleHost.logChanges). */
function useLogVersion(): number {
  const changes: LogChanges | undefined = useModuleHost().logChanges
  return useSyncExternalStore(changes?.subscribe ?? NO_CHANGES, changes?.version ?? NO_VERSION)
}

/** The focus subject of a session: its problem, else its lesson (a review has none). */
function subjectOf(steps: readonly StudyStep[]): FocusSubject | undefined {
  for (const step of steps) {
    if (step.kind === 'problem') {
      return step.id === undefined
        ? { kind: 'problem', path: step.path }
        : { kind: 'problem', id: step.id, path: step.path }
    }
  }
  for (const step of steps) {
    if (step.kind === 'lesson') {
      return step.id === undefined
        ? { kind: 'lesson', path: step.path }
        : { kind: 'lesson', id: step.id, path: step.path }
    }
  }
  return undefined
}

/** Reviews done today now, as the queue counts them. */
async function reviewsToday(index: VaultIndex | null): Promise<number | null> {
  const review = reviewService()
  if (index === null || review === null) return null
  try {
    return (await review.today(index)).doneToday
  } catch {
    return null
  }
}

function goTo(place: Place | null): void {
  if (place !== null) go(place)
}

interface StudyActions {
  start: (steps: StudyStep[]) => Promise<void>
  /** The current step is over: done when its work is, else skipped. */
  next: (complete: boolean) => Promise<void>
  end: () => Promise<void>
  goToStep: () => void
  dismiss: () => void
  again: () => void
}

/** The session of the open vault and what can be done with it; null until its code is loaded. */
function useStudy(): { loaded: Loaded | null; state: StudyState | null; actions: StudyActions } {
  const vault = useOpenVault()
  const vaultId = vault.info.vaultId
  const loaded = useLoaded(vaultId)
  const store = loaded?.store ?? null
  const state = useSyncExternalStore(
    (listener) => store?.subscribe(listener) ?? NOTHING,
    () => store?.getSnapshot() ?? null,
  )
  const index = useVaultIndex()
  const focus = useFocusTimer()
  const { announce } = useModuleHost()

  const actions = useMemo<StudyActions>(() => {
    const current = () => store?.getSnapshot() ?? null
    /** Reviews done while the session's reviews step was the current one. */
    const reviewsDetail = async (state: StudyState) => {
      const step = activeStep(state)
      if (step?.step.kind !== 'review') return {}
      const today = await reviewsToday(index)
      return today === null ? {} : { reviews: Math.max(0, today - state.reviewsBefore) }
    }
    /** Stops the focus session this session started, if it still runs; never another one. */
    const finishFocus = async (state: StudyState) => {
      if (focus === null) return
      if (ownsFocus(state, focus.running()?.id ?? null)) await focus.stop().catch(() => undefined)
    }
    const afterChange = async (next: StudyState) => {
      await store?.set(next)
      if (next.endedAt !== null) {
        await finishFocus(next)
        announce(studyStrings.strip.ended, 'positive')
        go(studyPlace)
        return
      }
      const step = activeStep(next)
      goTo(step === null ? null : stepPlace(step.step))
    }
    return {
      async start(steps) {
        if (store === null) return
        const now = Date.now()
        const before = (await reviewsToday(index)) ?? 0
        // The id of the focus session started here: the end stops that one only.
        const focusId = (await focus?.startCountingUp(subjectOf(steps))) ?? null
        await afterChange(startStudy(steps, now, { reviewsBefore: before, focusId }))
      },
      async next(complete) {
        const state = current()
        if (state === null) return
        const detail = await reviewsDetail(state)
        await afterChange(advance(state, Date.now(), complete ? 'done' : 'skipped', detail))
      },
      async end() {
        const state = current()
        if (state === null) return
        const detail = await reviewsDetail(state)
        await afterChange(endStudy(state, Date.now(), detail))
      },
      goToStep() {
        const state = current()
        const step = state === null ? null : activeStep(state)
        goTo(step === null ? null : stepPlace(step.step))
      },
      dismiss() {
        void store?.set(null)
        go({ name: 'home' })
      },
      again() {
        void store?.set(null)
      },
    }
  }, [announce, focus, index, store])

  return { loaded, state, actions }
}

// ---- the screen -----------------------------------------------------------------------------

/** What a new session would hold, read from the index (the review queue, patterns, courses). */
async function readPlan(index: VaultIndex): Promise<StudyStep[]> {
  const now = new Date()
  const review = reviewService()
  const [today, patterns, courses, tracks] = await Promise.all([
    review?.today(index) ?? null,
    index.contribution(PROBLEMS_PATTERNS, now.toISOString(), TIME_ZONE),
    index.contribution(COURSES_LIST),
    index.contribution(TRACKS_LIST),
  ])
  return planStudy({
    // Without Revisão, a session never has a reviews step.
    review: {
      ready: today?.ready ?? false,
      due: today?.due.length ?? 0,
      fresh: today?.fresh ?? 0,
    },
    dueItems: today?.due ?? [],
    patterns,
    courses,
    tracks,
  })
}

/** Estudar agora: plans a session, follows the one going on, or sums up the last. */
export function StudyRoute({ headingRef }: ScreenProps<StudyLocation>) {
  const { local } = useModuleHost()
  const vault = useOpenVault()
  const vaultId = vault.info.vaultId
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [starting, setStarting] = useState(false)
  const { loaded, state, actions } = useStudy()
  const focus = useRunningFocus()
  const logVersion = useLogVersion()

  useEffect(() => {
    let alive = true
    ensureStudy(local, vaultId).then(
      () => undefined,
      () => {
        if (alive) setFailed(true)
      },
    )
    return () => {
      alive = false
    }
  }, [attempt, local, vaultId])

  const read = useMemo(
    () => (index: VaultIndex) => readPlan(index),
    // Read again when this page wrote to the log, or on "Tentar de novo".
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logVersion, attempt],
  )
  const plan = useIndexData(read)

  // The session kept on the device is read a moment after the code arrives: the same waiting
  // screen as the pane's until then.
  if (loaded === null) {
    return (
      <div className="notes-loading" aria-busy={!failed}>
        <div className="notes-loading-body">
          <h1 ref={headingRef} tabIndex={-1}>
            {studyLabels.name}
          </h1>
          {failed ? (
            <div className="notes-loading-status" role="alert">
              <p>{studyLabels.loadFailed}</p>
              <button
                type="button"
                className="ui-button"
                data-variant="secondary"
                data-size="sm"
                onClick={() => {
                  setFailed(false)
                  setAttempt((value) => value + 1)
                }}
              >
                <span className="ui-button-label">{studyLabels.retry}</span>
              </button>
            </div>
          ) : (
            <p className="notes-loading-status" role="status">
              <Spinner size={14} label={null} />
              {studyLabels.loading}
            </p>
          )}
        </div>
      </div>
    )
  }
  return (
    <StudyScreen
      headingRef={headingRef}
      state={state}
      plan={
        plan.status === 'ready'
          ? { status: 'ready', steps: plan.value }
          : plan.status === 'error'
            ? { status: 'error' }
            : { status: 'loading' }
      }
      focusRunning={focus !== null}
      starting={starting}
      onStart={() => {
        if (plan.status !== 'ready') return
        setStarting(true)
        void actions.start(plan.value).finally(() => {
          setStarting(false)
        })
      }}
      onRetry={() => {
        setAttempt((value) => value + 1)
      }}
      onGoToStep={actions.goToStep}
      onEnd={() => {
        void actions.end()
      }}
      onDismiss={actions.dismiss}
      onAgain={actions.again}
    />
  )
}

// ---- the strip ------------------------------------------------------------------------------

/** What the log says about the current step, read again as the log and the clock move. */
function useStepFacts(state: StudyState) {
  const logVersion = useLogVersion()
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((value) => value + 1)
    }, TICK_MS)
    return () => {
      clearInterval(timer)
    }
  }, [])
  const step = activeStep(state)?.step ?? null
  const read = useMemo(
    () => async (index: VaultIndex) => {
      const now = new Date()
      const facts = { reviewReady: true, attemptAt: null, lessonDoneAt: null } as {
        reviewReady: boolean
        attemptAt: string | null
        lessonDoneAt: string | null
      }
      let reviews = 0
      const review = reviewService()
      if (step?.kind === 'review' && review !== null) {
        const today = await review.today(index)
        facts.reviewReady = today.ready
        reviews = Math.max(0, today.doneToday - state.reviewsBefore)
      } else if (step?.kind === 'problem') {
        const problem = (await index.contribution(PROBLEMS_LIST)).find(
          (item) => pathKey(item.dir) === pathKey(step.dir),
        )
        facts.attemptAt = problem?.lastAttemptAt ?? null
      } else if (step?.kind === 'lesson') {
        const course = (await index.contribution(COURSES_LIST)).find(
          (item) => pathKey(item.dir) === pathKey(step.dir),
        )
        const lesson = course?.lessons.find((item) => item.target === step.target)
        facts.lessonDoneAt = lesson?.done === true ? (lesson.doneAt ?? null) : null
      }
      return { facts, reviews, at: now.getTime() }
    },
    // A new reading when the step changes, the log was written, or the clock moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step, logVersion, tick, state.reviewsBefore],
  )
  const measured = useIndexData(read)
  return measured.status === 'ready' ? measured.value : null
}

/** The strip over the panes once the session's code is loaded: shown while a session goes on. */
export function StudyStripWiring() {
  const { state, actions } = useStudy()
  const place = useFocusedPlace()
  if (state?.endedAt !== null) return null
  return <ActiveStrip state={state} actions={actions} place={place} />
}

function ActiveStrip({
  state,
  actions,
  place,
}: {
  state: StudyState
  actions: StudyActions
  place: Place | null
}) {
  const text = studyStrings.strip
  const reading = useStepFacts(state)
  const current = activeStep(state)
  // The time of the last reading (it is read again every few seconds), never the clock in render.
  const now = reading?.at ?? state.startedAt
  const complete = reading !== null && stepComplete(state, reading.facts, now)
  const away = current === null ? false : !showsStep(place, current.step)

  let status = ''
  let completeMessage: string | null = null
  if (current !== null) {
    switch (current.step.kind) {
      case 'review': {
        const spent = minutesText(now - (current.startedAt ?? now))
        status = text.reviewTime(spent)
        if (complete) {
          completeMessage = reading.facts.reviewReady ? text.reviewTimeUp : text.reviewQueueDone
          status = completeMessage
        }
        break
      }
      case 'problem':
        status = complete ? text.problemDone : text.problemHint
        completeMessage = complete ? text.problemDone : null
        break
      case 'lesson':
        status = complete ? text.lessonDone : text.lessonHint
        completeMessage = complete ? text.lessonDone : null
        break
      case 'empty':
        break
    }
  }

  // The palette can do what the strip does, under Estudar agora's name, while a session goes on.
  useEffect(
    () =>
      registerCommands([
        {
          id: 'study.next',
          title: complete ? studyLabels.next : studyLabels.skip,
          group: studyLabels.name,
          keywords: studyLabels.keywords['study.next'],
          run: () => actions.next(complete),
        },
        {
          id: 'study.back',
          title: studyLabels.back,
          group: studyLabels.name,
          keywords: studyLabels.keywords['study.back'],
          run: actions.goToStep,
          when: () => away,
        },
        {
          id: 'study.end',
          title: studyLabels.end,
          group: studyLabels.name,
          keywords: studyLabels.keywords['study.end'],
          run: actions.end,
        },
      ]),
    [actions, away, complete],
  )

  return (
    <StudyStrip
      state={state}
      complete={complete}
      status={status}
      completeMessage={completeMessage}
      away={away}
      onNext={() => {
        void actions.next(complete)
      }}
      onBack={actions.goToStep}
      onEnd={() => {
        void actions.end()
      }}
    />
  )
}
