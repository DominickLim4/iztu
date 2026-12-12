import { CircleAlert, CircleCheck, CircleDashed, Copy, Gauge, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import {
  DIAGNOSTIC_IDS,
  type DeviceDiagnostics as Diagnostics,
  type DiagnosticId,
  type DiagnosticResult,
} from '@/platform/types'
import { Button, ConfirmDialog, Notice, Spinner } from '@/ui'
import { diagnosticsReport } from './diagnostics-report'
import { diagnosticsStrings as text } from './diagnostics-strings'
import { diagnosticLabels, readable } from './diagnostics-view'
import { formatDateTime } from './format'
import './diagnostics.css'

// Configurações › Sobre › Diagnóstico do aparelho: "Medir" runs every measure in turn and lists
// what each found, in words; "Copiar resultado" puts the fixed text form on the clipboard (or,
// when the browser refuses, shows it selected); "Apagar dados do diagnóstico" removes the test
// key and folder. Loaded on demand with the measures (src/app/diagnostics-host.tsx).

type Run =
  | { phase: 'idle' }
  | { phase: 'measuring'; results: DiagnosticResult[] }
  | { phase: 'done'; results: DiagnosticResult[]; measuredAt: Date }

type Outcome = { tone: 'positive' | 'negative'; message: string } | null

export function DeviceDiagnostics({ diagnostics }: { diagnostics: Diagnostics }) {
  const [run, setRun] = useState<Run>({ phase: 'idle' })
  const [copyFallback, setCopyFallback] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome>(null)
  const [confirming, setConfirming] = useState(false)
  const [clearing, setClearing] = useState(false)
  const mounted = useRef(true)
  const measureButton = useRef<HTMLButtonElement>(null)
  const reportArea = useRef<HTMLTextAreaElement>(null)
  const reportId = useId()

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The text to copy by hand arrives selected, so the browser's own Copy takes all of it.
  useEffect(() => {
    if (copyFallback === null) return
    reportArea.current?.focus()
    reportArea.current?.select()
  }, [copyFallback])

  const measuring = run.phase === 'measuring'

  async function measure() {
    setOutcome(null)
    setCopyFallback(null)
    const results: DiagnosticResult[] = []
    setRun({ phase: 'measuring', results })
    for (const id of DIAGNOSTIC_IDS) {
      const result = await diagnostics.run(id)
      if (!mounted.current) return
      results.push(result)
      setRun({ phase: 'measuring', results: [...results] })
    }
    setRun({ phase: 'done', results, measuredAt: new Date() })
    // The button was blocked while measuring; a browser that dropped its focus gets it back.
    if (document.activeElement === null || document.activeElement === document.body) {
      measureButton.current?.focus()
    }
  }

  function copy() {
    if (run.phase !== 'done') return
    const report = diagnosticsReport({
      version: __APP_VERSION__,
      measuredAt: run.measuredAt,
      results: run.results,
    })
    setOutcome(null)
    const refused = () => {
      if (!mounted.current) return
      setCopyFallback(report)
      setOutcome({ tone: 'negative', message: text.copyFailed })
    }
    // Only ever in answer to the person's tap: nothing reaches the clipboard otherwise.
    // Absent where the page is not secure (http) and in some webviews, whatever the types say.
    if (typeof navigator.clipboard === 'undefined') {
      refused()
      return
    }
    navigator.clipboard.writeText(report).then(() => {
      if (!mounted.current) return
      setCopyFallback(null)
      setOutcome({ tone: 'positive', message: text.copied })
    }, refused)
  }

  async function clear() {
    setClearing(true)
    const result = await diagnostics.clear()
    if (!mounted.current) return
    setClearing(false)
    setConfirming(false)
    setCopyFallback(null)
    if (result.ok) {
      // What was listed described a key that is gone.
      setRun({ phase: 'idle' })
      setOutcome({ tone: 'positive', message: text.cleared })
    } else {
      setOutcome({ tone: 'negative', message: text.clearFailed(result.error) })
    }
  }

  const results = run.phase === 'idle' ? [] : run.results
  const byId = new Map(results.map((result) => [result.id, result]))
  const failed = results.filter((result) => !result.ok).length

  return (
    <div className="diag">
      <div className="settings-actions">
        <Button
          ref={measureButton}
          variant="secondary"
          icon={<Gauge aria-hidden="true" />}
          busy={measuring}
          onClick={() => {
            void measure()
          }}
        >
          {run.phase === 'idle' ? text.measure : text.measureAgain}
        </Button>
        {run.phase === 'done' ? (
          <Button variant="secondary" icon={<Copy aria-hidden="true" />} onClick={copy}>
            {text.copy}
          </Button>
        ) : null}
      </div>

      {/* Always in the page, so a screen reader hears when measuring starts and ends. */}
      <p className="diag-status" role="status">
        {run.phase === 'measuring'
          ? text.measuring
          : run.phase === 'done'
            ? text.measured(formatDateTime(run.measuredAt), failed)
            : text.intro}
      </p>

      {run.phase === 'idle' ? null : (
        <div
          className="diag-results-group"
          role="group"
          aria-label={text.resultsLabel}
          aria-busy={measuring}
        >
          <dl className="diag-results">
            {DIAGNOSTIC_IDS.map((id) => (
              <ResultRow
                key={id}
                id={id}
                result={byId.get(id)}
                running={measuring && results.length === DIAGNOSTIC_IDS.indexOf(id)}
              />
            ))}
          </dl>
        </div>
      )}

      {outcome === null ? null : (
        <Notice tone={outcome.tone} role={outcome.tone === 'negative' ? 'alert' : 'status'}>
          {outcome.message}
        </Notice>
      )}

      {copyFallback === null ? null : (
        <div className="diag-report">
          <label htmlFor={reportId}>{text.reportLabel}</label>
          <textarea
            id={reportId}
            ref={reportArea}
            className="diag-report-text"
            readOnly
            rows={8}
            spellCheck={false}
            value={copyFallback}
          />
        </div>
      )}

      <div className="diag-kept">
        <p>
          <span className="diag-kept-title">{text.keptTitle}.</span> {text.keptText}
        </p>
        <Button
          variant="danger"
          size="sm"
          icon={<Trash2 aria-hidden="true" />}
          disabled={measuring}
          onClick={() => {
            setConfirming(true)
          }}
        >
          {text.clear}
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={text.clearTitle}
        description={text.clearText}
        confirmLabel={text.clear}
        busy={clearing}
        onConfirm={() => {
          void clear()
        }}
      />
    </div>
  )
}

function ResultRow({
  id,
  result,
  running,
}: {
  id: DiagnosticId
  result: DiagnosticResult | undefined
  running: boolean
}) {
  const shown = result === undefined ? null : readable(result)
  const state = shown === null ? (running ? 'running' : 'waiting') : shown.failed ? 'failed' : 'ok'
  return (
    <div className="diag-row" data-state={state}>
      <dt className="diag-label">
        <span className="diag-mark" aria-hidden="true">
          {state === 'ok' ? <CircleCheck /> : null}
          {state === 'failed' ? <CircleAlert /> : null}
          {state === 'running' ? <Spinner size={16} label={null} /> : null}
          {state === 'waiting' ? <CircleDashed /> : null}
        </span>
        {diagnosticLabels[id]}
      </dt>
      <dd className="diag-value">
        {shown === null ? (
          <span className="diag-line diag-pending">{running ? text.running : text.waiting}</span>
        ) : (
          <>
            {shown.lines.map((line) => (
              <span key={line} className="diag-line">
                {line}
              </span>
            ))}
            {shown.detail === undefined ? null : (
              <code className="diag-detail" translate="no">
                {shown.detail}
              </code>
            )}
          </>
        )}
      </dd>
      {result === undefined ? null : (
        <dd className="diag-ms ui-num">{`${new Intl.NumberFormat('pt-BR').format(result.ms)} ms`}</dd>
      )}
    </div>
  )
}
