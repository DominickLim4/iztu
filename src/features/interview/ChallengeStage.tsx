import { Check, Circle, Play, Send, X } from 'lucide-react'
import { Suspense, lazy, useCallback, useEffect, useId, useRef, useState } from 'react'
import type { CaseResult, Returned, RunResult } from '@/runner'
import { Button, Spinner } from '@/ui'
import type { ChallengeResult, ChallengeStage as Stage } from './engine/run'
import type { InterviewLang, TrainingChallenge } from './engine/types'
import { Prose } from './Prose'
import type { InterviewServices } from './services'
import { LANG_TEXT, interviewStrings } from './strings'
import { focusIsLost } from './focus'

const CodeEditor = lazy(() => import('./CodeEditor'))

const c = interviewStrings.challenge

/** The time one run of the cases may take, as the problems' workspace gives it. */
const RUN_TIMEOUT_MS = 5000

/** A value as JSON; `undefined` (which JSON has not) as itself. */
function show(value: unknown): string {
  return value === undefined ? 'undefined' : JSON.stringify(value)
}

function returnedText(returned: Returned | undefined): string {
  if (returned === undefined) return '—'
  return returned.kind === 'json' ? show(returned.value) : returned.text
}

/** `somaDosPares([1, 2, 3])`: a case as a call, with its arguments. */
function callText(challenge: TrainingChallenge, args: readonly unknown[]): string {
  return `${challenge.entry}(${args.map(show).join(', ')})`
}

type RunView =
  | { kind: 'idle' }
  | { kind: 'running'; python: boolean }
  | { kind: 'done'; result: RunResult; code: string }

export interface ChallengeStageProps {
  stage: Stage
  lang: InterviewLang
  services: Pick<InterviewServices, 'runCode' | 'prepare'>
  focusTitle: boolean
  onCode: (code: string) => void
  onResult: (result: ChallengeResult) => void
  /** Ends the training, once the code ran. */
  onSubmit: () => void
}

/**
 * The coding challenge at the end: the statement and its examples, the editor with the person's
 * code, the cases run in the app's isolated runner (a sandboxed frame and a worker, never the
 * page), what each case gave, and "Entregar", which runs the cases when the code changed since the
 * last run and ends the training.
 */
export function ChallengeStage({
  stage,
  lang,
  services,
  focusTitle,
  onCode,
  onResult,
  onSubmit,
}: ChallengeStageProps) {
  const id = useId()
  const { challenge } = stage
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [view, setView] = useState<RunView>({ kind: 'idle' })
  const code = useRef(stage.code)
  const running = useRef<Promise<RunResult> | null>(null)
  const { prepare, runCode } = services

  useEffect(() => {
    prepare(lang)
    if (focusTitle || focusIsLost(titleRef.current)) titleRef.current?.focus()
    // Only as it shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const execute = useCallback(async (): Promise<RunResult> => {
    if (running.current !== null) return running.current
    const text = code.current
    setView({ kind: 'running', python: false })
    const pending = runCode(
      {
        lang,
        code: text,
        entry: challenge.entry,
        cases: challenge.cases.map((item) => ({ ...item })),
        timeoutMs: RUN_TIMEOUT_MS,
      },
      {
        onProgress: (event) => {
          if (event.type === 'loading-python') setView({ kind: 'running', python: true })
          else if (event.type === 'started') setView({ kind: 'running', python: false })
        },
      },
    ).catch((error: unknown): RunResult => ({
      outcome: 'crashed',
      cases: [],
      passed: 0,
      total: challenge.cases.length,
      durationMs: 0,
      error: { name: 'Error', message: error instanceof Error ? error.message : String(error) },
    }))
    running.current = pending
    const result = await pending
    running.current = null
    setView({ kind: 'done', result, code: text })
    onResult({ passed: result.passed, total: challenge.cases.length })
    return result
  }, [challenge, lang, onResult, runCode])

  const submit = async () => {
    if (view.kind !== 'done' || view.code !== code.current) await execute()
    onSubmit()
  }

  const busy = view.kind === 'running'
  const result = view.kind === 'done' ? view.result : null
  const examples = challenge.cases.slice(0, challenge.examples)

  return (
    <section className="iv-challenge" data-panel-in="side" aria-labelledby={`${id}-title`}>
      <div className="iv-challenge-brief">
        <p className="iv-kind">
          <span className="iv-kind-shape">{interviewStrings.run.challengeStage}</span>
          {challenge.source === 'vault' ? <span className="iv-kind-topic">{c.vault}</span> : null}
        </p>
        <h2 ref={titleRef} id={`${id}-title`} className="iv-challenge-title" tabIndex={-1}>
          {challenge.title}
        </h2>
        <Prose text={challenge.statement} className="iv-statement" />
        {examples.length === 0 ? null : (
          <div className="iv-examples">
            <h3 className="iv-small-heading">{c.examples}</h3>
            <ul>
              {examples.map((item) => (
                <li key={item.id}>
                  <code>{callText(challenge, item.args)}</code>
                  <span className="iv-quiet"> {c.returns} </span>
                  <code>{show(item.expected)}</code>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="iv-workbench">
        <div className="iv-editor-frame">
          <Suspense
            fallback={
              <p className="iv-state" role="status">
                <Spinner size={14} label={null} />
              </p>
            }
          >
            <CodeEditor
              value={stage.code}
              revision={0}
              lang={lang}
              label={c.editor(LANG_TEXT[lang])}
              onChange={(text) => {
                code.current = text
                onCode(text)
              }}
              onRun={() => {
                void execute()
              }}
            />
          </Suspense>
        </div>
        <div className="iv-challenge-actions">
          <Button
            icon={<Play />}
            onClick={() => {
              void execute()
            }}
            busy={busy}
          >
            {busy ? c.running : c.run}
          </Button>
          <Button
            variant="primary"
            icon={<Send />}
            disabled={busy}
            onClick={() => {
              void submit()
            }}
          >
            {c.submit}
          </Button>
          <span className="iv-quiet">{c.submitHint}</span>
        </div>
        <div className="iv-run-live" aria-live="polite">
          {view.kind === 'running' ? (
            <p className="iv-state" role="status">
              <Spinner size={14} label={null} />
              {view.python ? c.loadingPython : c.running}
            </p>
          ) : null}
          {result === null ? null : <RunReport challenge={challenge} result={result} />}
        </div>
      </div>
    </section>
  )
}

function outcomeText(result: RunResult, entry: string): string | null {
  switch (result.outcome) {
    case 'completed':
      return null
    case 'entry-not-found':
      return c.outcome['entry-not-found'](entry)
    default: {
      const line = result.error?.line
      const base = c.outcome[result.outcome]
      return line === undefined ? base : `${base} (${c.line(line)})`
    }
  }
}

/** What the last run gave: the count, why it stopped early, and each case. */
function RunReport({ challenge, result }: { challenge: TrainingChallenge; result: RunResult }) {
  const total = challenge.cases.length
  const problem = outcomeText(result, challenge.entry)
  const byId = new Map(result.cases.map((item) => [item.id, item]))
  return (
    <div className="iv-report" data-rise="">
      <p className="iv-report-count" data-tone={result.passed === total ? 'positive' : 'negative'}>
        {result.passed === total ? c.allPassed(total) : c.passed(result.passed, total)}
      </p>
      {problem === null ? null : (
        <p className="iv-report-problem">
          {problem}
          {result.error?.message === undefined ? null : (
            <code className="iv-report-message">{result.error.message}</code>
          )}
        </p>
      )}
      <ol className="iv-cases">
        {challenge.cases.map((item, index) => (
          <CaseLine
            key={item.id}
            index={index}
            call={callText(challenge, item.args)}
            expected={item.expected}
            result={byId.get(item.id)}
          />
        ))}
      </ol>
    </div>
  )
}

function CaseLine({
  index,
  call,
  expected,
  result,
}: {
  index: number
  call: string
  expected: unknown
  result: CaseResult | undefined
}) {
  const status = result?.status ?? 'not-run'
  return (
    <li className="iv-case" data-status={status}>
      <span className="iv-case-icon" aria-hidden="true">
        {status === 'passed' ? <Check /> : status === 'not-run' ? <Circle /> : <X />}
      </span>
      <span className="iv-case-body">
        <span className="iv-case-name">
          {c.caseName(index + 1)}
          <span className="ui-visually-hidden">
            {': '}
            {status === 'passed'
              ? interviewStrings.run.right
              : status === 'not-run'
                ? c.notRun
                : interviewStrings.run.wrong}
          </span>
        </span>
        <code className="iv-case-call">{call}</code>
        {status === 'failed' ? (
          <span className="iv-case-detail">
            {c.expected} <code>{show(expected)}</code>, {c.got}{' '}
            <code>{returnedText(result?.returned)}</code>
          </span>
        ) : status === 'error' ? (
          <span className="iv-case-detail">
            {c.error}: <code>{result?.error?.message ?? ''}</code>
          </span>
        ) : null}
      </span>
    </li>
  )
}
