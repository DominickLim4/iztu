import { Download } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useModuleHost } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { useDeviceDraft, useOpenVault } from '@/session'
import { useMountedFs } from '@/session/mounted'
import { Button, Dialog, DialogContent, Notice, SegmentedControl, Spinner } from '@/ui'
import type { ImportedGroup, PackageInput } from '@/vault/lazy'
import { packageProblemText, problemsStrings } from '@/features/problems/strings'
import {
  createImportFlow,
  fileCounts,
  problemOf,
  textInput,
  type ImportFlow,
  type ImportFlowState,
} from './flow'

// "Importar problemas…": a package of problems, pasted as text or picked as a .zip, checked as it
// comes, imported without overwriting anything, and reported. The pasted text is kept on the
// device while it is being worked on (never in the vault) and cleared once it is imported.

const text = problemsStrings.importing
const CHECK_DELAY_MS = 250

/** Where the pasted text waits on the device, per vault. */
export function packageTextKey(vaultId: string): string {
  return `package-text:${vaultId}`
}

const readText = (stored: unknown): string | null => (typeof stored === 'string' ? stored : null)

export interface ImportProblemsProps {
  open: boolean
  onClose: () => void
  onOpenProblem: (dir: VaultPath) => void
}

export function ImportProblems({ open, onClose, onOpenProblem }: ImportProblemsProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent title={text.title} className="prob-import-dialog">
        {open ? <ImportFlowView onClose={onClose} onOpenProblem={onOpenProblem} /> : null}
      </DialogContent>
    </Dialog>
  )
}

/** The import flow of the open vault for one dialog, and its state. */
function useImportFlow(): { flow: ImportFlow; state: ImportFlowState } {
  const fs = useMountedFs()
  const flow = useMemo(() => createImportFlow(fs), [fs])
  const state = useSyncExternalStore(flow.subscribe, flow.getState)
  return { flow, state }
}

/** Checks `input` a moment after it stops changing (a paste arrives at once; typing does not). */
function useCheckAsTyped(flow: ImportFlow, input: PackageInput | null): void {
  useEffect(() => {
    if (input === null) {
      void flow.check(null)
      return
    }
    const timer = setTimeout(() => {
      void flow.check(input)
    }, CHECK_DELAY_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [flow, input])
}

function ImportFlowView({
  onClose,
  onOpenProblem,
}: {
  onClose: () => void
  onOpenProblem: (dir: VaultPath) => void
}) {
  const id = useId()
  const { local } = useModuleHost()
  const vaultId = useOpenVault().info.vaultId
  const [source, setSource] = useState<'text' | 'zip'>('text')
  const draft = useDeviceDraft(local, packageTextKey(vaultId), '', readText)
  const [file, setFile] = useState<{ name: string; input: PackageInput } | null>(null)
  const [fileFailed, setFileFailed] = useState(false)
  const pasted = draft.value ?? ''
  const { flow, state } = useImportFlow()
  const textual = useMemo(() => textInput(pasted), [pasted])
  useCheckAsTyped(flow, source === 'text' ? textual : (file?.input ?? null))

  // The pasted text is let go of once it was imported, when the dialog closes.
  const imported = useRef<'text' | 'zip' | null>(null)
  useEffect(() => {
    imported.current = state.phase === 'imported' ? source : null
  })
  const { clear } = draft
  useEffect(
    () => () => {
      if (imported.current === 'text') clear()
    },
    [clear],
  )

  const done = state.phase === 'imported'
  const problem = done ? problemOf(state.groups) : null

  return (
    <div className="prob-import">
      {done ? null : (
        <>
          <SegmentedControl
            label={text.source}
            value={source}
            options={[
              { value: 'text', label: text.sourceText },
              { value: 'zip', label: text.sourceFile },
            ]}
            onValueChange={setSource}
          />
          {source === 'text' ? (
            <div className="ui-field">
              <label className="ui-field-label" htmlFor={`${id}-paste`}>
                {text.packageText}
              </label>
              <p id={`${id}-hint`} className="ui-field-hint">
                {text.packageTextHint} {text.draftKept}
              </p>
              <textarea
                id={`${id}-paste`}
                className="ui-input prob-import-code"
                rows={8}
                value={pasted}
                spellCheck={false}
                aria-describedby={`${id}-hint`}
                onChange={(event) => {
                  draft.set(event.target.value)
                }}
              />
            </div>
          ) : (
            <div className="ui-field">
              <label className="ui-field-label" htmlFor={`${id}-file`}>
                {text.chooseFile}
              </label>
              <input
                id={`${id}-file`}
                className="prob-import-file"
                type="file"
                accept=".zip,application/zip"
                onChange={(event) => {
                  const chosen = event.target.files?.[0]
                  setFileFailed(false)
                  if (chosen === undefined) {
                    setFile(null)
                    return
                  }
                  chosen.arrayBuffer().then(
                    (buffer) => {
                      setFile({
                        name: chosen.name,
                        input: { kind: 'zip', bytes: new Uint8Array(buffer) },
                      })
                    },
                    () => {
                      setFile(null)
                      setFileFailed(true)
                    },
                  )
                }}
              />
              {file === null ? null : <p className="ui-field-hint">{text.fileChosen(file.name)}</p>}
              {fileFailed ? <p className="ui-field-error">{text.fileUnreadable}</p> : null}
            </div>
          )}
        </>
      )}
      <PackageStatus state={state} />
      <footer className="prob-import-footer">
        <Button variant="ghost" onClick={onClose}>
          {text.close}
        </Button>
        {done ? (
          problem === null ? null : (
            <Button
              variant="primary"
              onClick={() => {
                onClose()
                onOpenProblem(problem)
              }}
            >
              {text.openProblem}
            </Button>
          )
        ) : (
          <Button
            variant="primary"
            icon={<Download />}
            busy={state.phase === 'importing'}
            disabled={state.phase !== 'ready' || state.nothingNew}
            onClick={() => {
              void flow.run()
            }}
          >
            {text.import}
          </Button>
        )}
      </footer>
    </div>
  )
}

function GroupList({ groups, done }: { groups: readonly ImportedGroup[]; done: boolean }) {
  return (
    <ul className="prob-import-groups">
      {groups.map((group) => (
        <li
          key={`${group.from}->${group.to}`}
          className="prob-import-group"
          data-outcome={group.outcome}
        >
          <p className="prob-import-group-head">
            <span className="prob-import-group-kind">{text.kind[group.kind]}</span>
            <code className="prob-import-path">{group.to}</code>
          </p>
          <p className="prob-import-quiet">
            {text.outcome[group.outcome]} · {text.files(group.files.length)}
          </p>
          <ul className="prob-import-files">
            {group.files.map((file) => (
              <li key={file.to} data-outcome={file.outcome}>
                <code>{file.to.slice(group.to.length + 1)}</code>
                <span className="prob-import-quiet">
                  {' '}
                  {done && file.outcome === 'created'
                    ? text.fileOutcome.created
                    : text.fileOutcome[file.outcome]}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

/** What the vault says about the package: being checked, what is wrong, or what would be made. */
function PackageStatus({ state }: { state: ImportFlowState }) {
  switch (state.phase) {
    case 'empty':
      return <p className="prob-import-quiet prob-import-status">{text.nothingYet}</p>
    case 'checking':
      return (
        <p className="prob-import-quiet prob-import-status" role="status">
          <Spinner size={12} label={null} /> {text.checking}
        </p>
      )
    case 'error':
      return (
        <Notice
          tone="negative"
          role="alert"
          title={state.during === 'check' ? text.checkFailed : text.importFailed}
        >
          {text.detail(state.message)}
        </Notice>
      )
    case 'invalid':
      return (
        <div className="prob-import-result" data-tone="negative">
          <Notice tone="negative" title={text.invalid}>
            <ul className="prob-import-problems">
              {state.problems.map((problem, index) => (
                <li key={index} data-code={problem.code}>
                  <span className="prob-import-where">
                    {text.problemAt(problem.path, problem.line)}
                  </span>
                  {problem.where === undefined ? null : (
                    <span className="prob-import-quiet"> ({problem.where})</span>
                  )}
                  {': '}
                  {packageProblemText(problem)}
                  <span className="prob-import-detail">{text.detail(problem.message)}</span>
                </li>
              ))}
            </ul>
          </Notice>
          <Notices notices={state.notices} />
        </div>
      )
    case 'ready':
      return (
        <div className="prob-import-result">
          {state.nothingNew ? (
            <Notice tone="neutral" title={text.alreadyThere} />
          ) : (
            <p className="prob-import-ready">
              {text.ready} {text.willCreate}:
            </p>
          )}
          <GroupList groups={state.groups} done={false} />
          <IdChanges ids={state.ids} />
          <Notices notices={state.notices} />
        </div>
      )
    case 'importing':
      return (
        <p className="prob-import-quiet prob-import-status" role="status">
          <Spinner size={12} label={null} /> {text.import}…
        </p>
      )
    case 'imported': {
      const counts = fileCounts(state.groups)
      return (
        <div className="prob-import-result">
          {state.failed === undefined ? (
            <Notice tone="positive" title={text.imported}>
              {text.importedCounts(counts.created, counts.skipped, counts.beside)}
            </Notice>
          ) : (
            <Notice tone="negative" role="alert" title={text.importFailed}>
              {text.importedPartly(state.failed.path)} {text.detail(state.failed.message)}
            </Notice>
          )}
          <GroupList groups={state.groups} done />
          <IdChanges ids={state.ids} />
          <Notices notices={state.notices} />
        </div>
      )
    }
  }
}

function IdChanges({ ids }: { ids: Extract<ImportFlowState, { phase: 'ready' }>['ids'] }) {
  if (ids.length === 0) return null
  return (
    <details className="prob-import-more">
      <summary>
        {text.ids} ({ids.length})
      </summary>
      <ul>
        {ids.map((change, index) => (
          <li key={index}>
            <code>{change.path}</code> · {change.where}:{' '}
            {change.from === undefined ? '' : `${change.from} → `}
            {change.to} <span className="prob-import-quiet">({text.idReason[change.reason]})</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Notices({
  notices,
}: {
  notices: Extract<ImportFlowState, { phase: 'ready' }>['notices']
}) {
  if (notices.length === 0) return null
  return (
    <details className="prob-import-more">
      <summary>
        {text.notices} ({notices.length})
      </summary>
      <ul>
        {notices.map((notice, index) => (
          <li key={index}>
            {text.problemAt(notice.path, notice.line)}: {notice.message}
          </li>
        ))}
      </ul>
    </details>
  )
}
