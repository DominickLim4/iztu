import { Check } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { LocalStore, VaultPath } from '@/platform/types'
import { useIndexData } from '@/session'
import type { VaultIndex } from '@/vault'
import { Button } from '@/ui'
import { runCommand, useModules, type ModuleFirstStep } from '@/kernel'
import { useLogVersion } from '@/app/events-host'
import { navigate } from '@/app/router'
import { strings } from '@/app/strings'
import { useNavLayout } from '@/app/shell/nav-layout'
import {
  allFirstSteps,
  firstStepsShown,
  visibleSteps,
  type FirstStepEntry,
  type FirstStepsDone,
} from './first-steps-model'
import './first-steps.css'

/** After the greeting, the date and the backup line (HomeScreen's entrance), before the retention line. */
const RISE = { '--i': 5 } as CSSProperties

/**
 * Set on this device when a vault is created here; Início shows the first steps while it says
 * 'pending', and never again once they are dismissed.
 */
export const FIRST_STEPS_KEY = 'first-steps'

type AppStep = keyof typeof strings.firstSteps.items
type Done = FirstStepsDone

/** Each of the app's own steps: its one action. */
const ACTIONS: Record<AppStep, () => void> = {
  note: () => {
    runCommand('notes.new')
  },
  review: () => {
    navigate({ name: 'review', start: false })
  },
}

function isAppStep(id: string): id is AppStep {
  return Object.hasOwn(ACTIONS, id)
}

/** A step as the list draws it: its words and its one action. */
interface ShownStep {
  id: string
  label: string
  run: () => void
}

/** The words and the action of each step, the app's from its own table, a module's as declared. */
function shownSteps(
  steps: readonly FirstStepEntry[],
  declared: readonly ModuleFirstStep[],
): ShownStep[] {
  return steps.flatMap((entry): ShownStep[] => {
    if (entry.app) {
      if (!isAppStep(entry.id)) return []
      return [{ id: entry.id, label: strings.firstSteps.items[entry.id], run: ACTIONS[entry.id] }]
    }
    const own = declared.find(({ step }) => step.id === entry.id)?.step
    if (own === undefined) return []
    return [
      {
        id: own.id,
        label: own.label,
        run: () => {
          runCommand(own.command)
        },
      },
    ]
  })
}

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

/** What this device keeps for the first steps, read once for Início. */
export interface FirstStepsStored {
  /** The device store answered (a read that failed counts: the steps are then not shown). */
  read: boolean
  /** What it keeps under FIRST_STEPS_KEY; undefined while it is read or when it failed. */
  value: unknown
  /** What the screen shows from now on, once it was saved (the dismissal). */
  set: (value: unknown) => void
}

/**
 * Reads what this device keeps for the first steps. Início holds its blocks until it answered, so
 * the first steps come in with them instead of pushing them down a moment later.
 */
export function useFirstStepsStored(local: LocalStore): FirstStepsStored {
  const [state, setState] = useState<{ read: boolean; value: unknown }>({
    read: false,
    value: undefined,
  })
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    let alive = true
    local.get<unknown>(FIRST_STEPS_KEY).then(
      (value) => {
        if (alive) setState({ read: true, value })
      },
      () => {
        if (alive) setState({ read: true, value: undefined })
      },
    )
    return () => {
      alive = false
      mounted.current = false
    }
  }, [local])

  const set = useCallback((value: unknown) => {
    if (mounted.current) setState({ read: true, value })
  }, [])
  return { read: state.read, value: state.value, set }
}

export interface FirstStepsProps {
  local: LocalStore
  /** What the device keeps for them (useFirstStepsStored, read by the host). */
  stored: FirstStepsStored
  /** Whether a note is one the person wrote (not a lesson, a statement or a track). */
  isMine: (path: VaultPath) => boolean
}

/**
 * The first steps after a vault is created: a short checklist under the greeting, each step
 * ticked once it has happened, never over the work. "Dispensar" remembers it on the device, and
 * so does the last step happening: once all three are done, they go for good.
 */
export function FirstSteps({ local, stored: kept, isMine }: FirstStepsProps) {
  const text = strings.firstSteps
  const { value: stored, set: setStored } = kept
  const titleId = useId()
  const registry = useModules()
  const declared = registry.firstSteps
  const done = useStepsDone(isMine, stored === 'pending', declared)
  // A step of an area hidden from the navigation is left out; the others do not wait for it.
  const { hidden } = useNavLayout()
  const all = useMemo(() => allFirstSteps(registry), [registry])
  const steps = visibleSteps(all, hidden)
  const shown = firstStepsShown(stored, steps, done)

  // Every step happened: remembered on the device, so they do not come back. (Every area hidden
  // is not that: shown again, they come back.)
  const finished = stored === 'pending' && done !== null && steps.length > 0 && !shown
  useEffect(() => {
    if (finished) void local.set(FIRST_STEPS_KEY, 'done').catch(() => undefined)
  }, [finished, local])

  if (!shown) return null
  return (
    <section className="first-steps" aria-labelledby={titleId} data-rise="" style={RISE}>
      <h2 id={titleId} className="first-steps-title">
        {text.title}
      </h2>
      <Steps steps={shownSteps(steps, declared)} done={done} />
      <Button
        size="sm"
        variant="ghost"
        className="first-steps-dismiss"
        onClick={() => {
          // Saved, then hidden: what the screen shows is what a reload brings back. A failed
          // save still hides it, for this session.
          void local
            .set(FIRST_STEPS_KEY, 'dismissed')
            .catch(() => undefined)
            .then(() => {
              setStored('dismissed')
            })
        }}
      >
        {text.dismiss}
      </Button>
    </section>
  )
}

/**
 * What the index already knows of each step, by id; null until it has answered (or while not
 * shown). A module's step that fails to read is not done yet; the others still answer.
 */
function useStepsDone(
  isMine: (path: VaultPath) => boolean,
  wanted: boolean,
  declared: readonly ModuleFirstStep[],
): Done | null {
  // Read again whenever the app wrote to the log: a review is only in the log.
  const logVersion = useLogVersion()
  const read = useMemo(
    () =>
      async (index: VaultIndex): Promise<Done | null> => {
        if (!wanted) return null
        const now = new Date().toISOString()
        const [notes, activity, modules] = await Promise.all([
          index.noteList(),
          index.activity(now, TIME_ZONE),
          Promise.all(
            // A read that throws instead of rejecting fails like any other.
            declared.map(({ step }) =>
              Promise.resolve()
                .then(() => step.done(index))
                .then(
                  (happened) => [step.id, happened] as const,
                  () => [step.id, false] as const,
                ),
            ),
          ),
        ])
        return new Map<string, boolean>([
          ['note', notes.some((note) => isMine(note.path))],
          ['review', activity.totals.all.reviews > 0],
          ...modules,
        ])
      },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMine, logVersion, wanted, declared],
  )
  const progress = useIndexData(read)
  return progress.status === 'ready' ? progress.value : null
}

/** The steps; none is ticked until the index has answered. */
function Steps({ steps, done }: { steps: readonly ShownStep[]; done: Done | null }) {
  const text = strings.firstSteps

  return (
    <ol className="first-steps-list">
      {steps.map((step) => {
        const finished = done?.get(step.id) === true
        return (
          <li key={step.id} className="first-steps-item" data-done={finished ? '' : undefined}>
            <span className="first-steps-mark" aria-hidden="true">
              {/* A step done pops its tick in (motion.css), once, when it shows. */}
              {finished ? <Check data-pop="" /> : null}
            </span>
            {finished ? (
              <span className="first-steps-name">
                {step.label}
                <span className="ui-visually-hidden"> {text.done}</span>
              </span>
            ) : (
              <button type="button" className="first-steps-action" onClick={step.run}>
                {step.label}
              </button>
            )}
          </li>
        )
      })}
    </ol>
  )
}
