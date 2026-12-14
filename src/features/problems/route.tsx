import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import {
  placeHref,
  runCommand,
  useModuleHost,
  usePane,
  type Place,
  type ScreenProps,
} from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { Button, Spinner } from '@/ui'
import type { WorkspaceActions } from './area'
import { problemsLabels as text } from './labels'
import { listPlace, problemPlace, statementPath, type ProblemsLocation } from './places'
import { useProblems, type LoadedProblems } from './context'

// Problemas' screens as the shell loads them (on demand, from ./module): the list and a problem's
// workspace. The area's code and the runtime of the open vault come from the provider; until they
// are here, the pane says Problemas is loading, as it did while this file arrived. A workspace
// opens its statement (a note) in the pane beside it when there is room, once per pane and
// problem; the workspace keeps the focus.

type Loading =
  { status: 'loading' } | { status: 'ready'; loaded: LoadedProblems } | { status: 'error' }

/** The area's code and runtime, loaded on first use, with a loading state and a retry. */
function useLoaded(): { state: Loading; retry: () => void } {
  const { ensure, loaded } = useProblems()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    ensure().catch(() => {
      if (current) setFailed(true)
    })
    return () => {
      current = false
    }
  }, [ensure, attempt])
  const state: Loading =
    loaded !== null
      ? { status: 'ready', loaded }
      : failed
        ? { status: 'error' }
        : { status: 'loading' }
  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((value) => value + 1)
  }, [])
  return { state, retry }
}

function LoadingView({
  title,
  status,
  retry,
  headingRef,
  paneChrome,
}: {
  title: string
  status: 'loading' | 'error'
  retry: () => void
  headingRef: Ref<HTMLHeadingElement>
  /** Where the screen draws the pane's header: the pane's controls, kept while it waits. */
  paneChrome?: { controls: ReactNode }
}) {
  const { OfflineHint } = useModuleHost()
  return (
    <div className="notes-loading" aria-busy={status === 'loading'}>
      {paneChrome === undefined ? null : (
        <div className="notes-loading-tabs">{paneChrome.controls}</div>
      )}
      <div className="notes-loading-body">
        <h1 ref={headingRef} tabIndex={-1}>
          {title}
        </h1>
        {status === 'loading' ? (
          <p className="notes-loading-status" role="status">
            <Spinner size={14} label={null} />
            {text.loading}
          </p>
        ) : (
          <div className="notes-loading-status" role="alert">
            <p>{text.loadFailed}</p>
            <OfflineHint onOnline={retry} />
            <Button size="sm" onClick={retry}>
              {text.retry}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Problemas: the list or a problem's workspace. */
export function ProblemsRoute({
  location,
  headingRef,
  apple,
  paneChrome,
}: ScreenProps<ProblemsLocation>) {
  return location.kind === 'problem' ? (
    <ProblemRoute
      dir={location.dir}
      headingRef={headingRef}
      apple={apple}
      paneChrome={paneChrome}
    />
  ) : (
    <ListRoute location={location} headingRef={headingRef} />
  )
}

/** The list, with "Novo problema" from the provider's guide. */
function ListRoute({
  location,
  headingRef,
}: {
  location: Extract<ProblemsLocation, { kind: 'list' }>
  headingRef: Ref<HTMLHeadingElement>
}) {
  const { openNew } = useProblems()
  const { state, retry } = useLoaded()
  const pane = usePane()
  if (state.status !== 'ready') {
    return (
      <LoadingView title={text.name} status={state.status} retry={retry} headingRef={headingRef} />
    )
  }
  const { ProblemsScreen } = state.loaded.code
  return (
    <ProblemsScreen
      headingRef={headingRef}
      problemHref={(dir) => placeHref(problemPlace(dir))}
      onOpen={(dir, beside) => {
        pane.go(problemPlace(dir), { beside })
      }}
      onNew={openNew}
      onImport={() => {
        runCommand('courses.import')
      }}
      initialFilters={{
        ...(location.topic === undefined ? {} : { topic: location.topic }),
        ...(location.difficulty === undefined ? {} : { difficulty: location.difficulty }),
      }}
    />
  )
}

/** Mod+Enter as the app shows it on this platform ('⌘Enter', 'Ctrl+Enter'). */
function runShortcut(apple: boolean) {
  return apple
    ? { label: '⌘Enter', aria: 'Meta+Enter' }
    : { label: 'Ctrl+Enter', aria: 'Control+Enter' }
}

/** A problem's workspace; its statement (a note) opens in the pane beside it when there is room. */
function ProblemRoute({
  dir,
  headingRef,
  apple,
  paneChrome,
}: {
  dir: VaultPath
  headingRef: Ref<HTMLHeadingElement>
  apple: boolean
  paneChrome: ReactNode
}) {
  const { registerWorkspace, areas, statementSeen } = useProblems()
  const { state, retry } = useLoaded()
  const pane = usePane()
  const { announce } = useModuleHost()
  const statement = statementPath(dir)

  const openStatement = useCallback(() => {
    const place: Place = { name: 'note', path: statement }
    // Without room beside, or held by a tab of this pane's own notes (opening it beside would
    // move this pane away from the workspace), it opens here.
    if (!pane.room || pane.shownIn(place) === pane.id) {
      pane.go(place)
      return
    }
    // The workspace keeps the focus: the statement is there to read beside the code.
    pane.go(place, { beside: true, stay: true })
  }, [pane, statement])

  // The statement comes beside by itself only the first time the problem opens on this device
  // (./statement-seen): closed, it stays closed after a reload; the workspace's button opens it.
  const ready = state.status === 'ready'
  /** The problem shown now: null once the screen left it. */
  const shownNow = useRef<VaultPath | null>(dir)
  useEffect(() => {
    shownNow.current = dir
    return () => {
      shownNow.current = null
    }
  }, [dir])
  useEffect(() => {
    if (!ready || !pane.room) return
    let current = true
    void statementSeen.ready.then(async () => {
      if (!current || !statementSeen.claim(dir)) return
      // Saved before it shows: a reload right after it came never brings it again.
      await statementSeen.saved()
      // Shown already (in a pane, or as a tab of this one): left where it is.
      if (shownNow.current !== dir || pane.shownIn({ name: 'note', path: statement }) !== null)
        return
      openStatement()
    })
    return () => {
      current = false
    }
  }, [dir, openStatement, pane, ready, statement, statementSeen])

  const register = useCallback(
    (workspace: WorkspaceActions) => registerWorkspace(pane, workspace),
    [pane, registerWorkspace],
  )
  const onShowElsewhere = useCallback(() => pane.focusOther(problemPlace(dir)), [dir, pane])
  const announceProblem = useCallback(
    (
      message: string,
      tone: 'positive' | 'negative' = 'positive',
      options?: { action?: { label: string; run: () => void } },
    ) => {
      announce(message, tone, options?.action === undefined ? {} : { action: options.action })
    },
    [announce],
  )

  if (state.status !== 'ready') {
    return (
      <LoadingView
        title={dir.slice(dir.lastIndexOf('/') + 1)}
        status={state.status}
        retry={retry}
        headingRef={headingRef}
        paneChrome={{ controls: paneChrome }}
      />
    )
  }
  const { code, runtime } = state.loaded
  const ProblemWorkspace = code.ProblemWorkspace
  return (
    <ProblemWorkspace
      runtime={runtime}
      dir={dir}
      headingRef={headingRef}
      {...(paneChrome === null || paneChrome === undefined ? {} : { chrome: paneChrome })}
      announce={announceProblem}
      statementHref={placeHref({ name: 'note', path: statement })}
      listHref={placeHref(listPlace())}
      statementBeside={pane.room}
      onOpenStatement={openStatement}
      onShowElsewhere={onShowElsewhere}
      registerActions={register}
      areas={areas}
      runShortcut={runShortcut(apple)}
    />
  )
}
