import { Puzzle, RotateCw, Save } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useState, type KeyboardEvent, type Ref } from 'react'
import { useModuleHost } from '@/kernel'
import { Button, Notice, SegmentedControl, Spinner } from '@/ui'
import type { PluginSources } from './authoring'
import { ConsentDialog } from './ConsentDialog'
import type { PluginRuntime, PluginState, PluginView } from './runtime'
import { pluginStrings as text } from './strings'
import { useRuntimeSnapshot } from './use-runtime'

// A plugin's code in the app's editor ('#/plugins/<id>/codigo'): its two files, main.js and
// plugin.json, one at a time, in the app's code editor (CodeMirror, loaded with this screen's first
// show). "Salvar" writes them back only if nobody changed them since they were opened, and keeps
// the person's consent when the permissions stay the same (authoring.ts); "Recarregar plugin" runs
// the code saved. A plugin off or changed is turned on from here with the usual consent.

const CodeEditor = lazy(() => import('./CodeEditor'))

type FileName = 'main.js' | 'plugin.json'

interface Texts {
  manifest: string
  code: string
}

/** What the editor holds unsaved, by runtime and plugin, while the page lives. */
const drafts = new WeakMap<PluginRuntime, Map<string, Texts>>()

function draftsOf(runtime: PluginRuntime): Map<string, Texts> {
  let kept = drafts.get(runtime)
  if (kept === undefined) {
    kept = new Map()
    drafts.set(runtime, kept)
  }
  return kept
}

type Outcome =
  | { tone: 'positive'; message: string }
  | { tone: 'negative'; message: string; reopen?: boolean }
  | null

const ON: readonly PluginState[] = ['running', 'starting', 'waiting', 'held', 'stopped']

export function PluginEditor({
  runtime,
  plugin,
  headingRef,
}: {
  runtime: PluginRuntime
  plugin: PluginView
  headingRef: Ref<HTMLHeadingElement>
}) {
  const id = plugin.id
  const [loaded, setLoaded] = useState<PluginSources | null>(null)
  const [failed, setFailed] = useState(false)
  const [texts, setTexts] = useState<Texts | null>(null)
  const [file, setFile] = useState<FileName>('main.js')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState<'save' | 'reload' | 'enable' | null>(null)
  const [outcome, setOutcome] = useState<Outcome>(null)
  const [consenting, setConsenting] = useState(false)
  const statusId = useId()
  const { apple } = useModuleHost()
  const snapshot = useRuntimeSnapshot(runtime)
  const view = snapshot.plugins.find((found) => found.id === id) ?? plugin
  const manifest = view.pkg.ok ? view.pkg.manifest : null

  function open(keepDraft: boolean) {
    runtime.sources(id).then(
      (sources) => {
        setFailed(false)
        const draft = keepDraft ? draftsOf(runtime).get(id) : undefined
        if (!keepDraft) draftsOf(runtime).delete(id)
        setLoaded(sources)
        setTexts(draft ?? { manifest: sources.manifest.text, code: sources.code.text })
        setRevision((value) => value + 1)
      },
      () => {
        setFailed(true)
      },
    )
  }

  // Opened once per plugin; what was typed and not saved is kept while the page lives.
  useEffect(() => {
    open(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, id])

  const dirty =
    loaded !== null &&
    texts !== null &&
    (texts.manifest !== loaded.manifest.text || texts.code !== loaded.code.text)

  // What was typed survives moving around the app (the drafts above), not the page going away:
  // while something is unsaved, the browser asks before reloading or closing it.
  useEffect(() => {
    if (!dirty) return
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', ask)
    return () => {
      window.removeEventListener('beforeunload', ask)
    }
  }, [dirty])

  function edit(next: Texts) {
    setTexts(next)
    draftsOf(runtime).set(id, next)
  }

  /** Saves; true when what is in the vault is what the editor holds now. */
  async function save(): Promise<boolean> {
    if (loaded === null || texts === null) return false
    if (!dirty) return true
    const hadConsent = view.consent !== undefined
    const result = await runtime.save(loaded, texts.manifest, texts.code)
    if (!result.ok) {
      setOutcome({ tone: 'negative', message: text.editor.changedOutside, reopen: true })
      return false
    }
    setLoaded(result.sources)
    draftsOf(runtime).delete(id)
    setOutcome({
      tone: 'positive',
      message: result.renewed || !hadConsent ? text.editor.saved : text.editor.savedAsk,
    })
    return true
  }

  async function act(kind: 'save' | 'reload', run: () => Promise<void>) {
    if (busy !== null) return
    setBusy(kind)
    setOutcome(null)
    try {
      await run()
    } catch {
      setOutcome({ tone: 'negative', message: text.editor.saveFailed })
    } finally {
      setBusy(null)
    }
  }

  function onSave() {
    void act('save', async () => {
      await save()
    })
  }

  function onReload() {
    void act('reload', async () => {
      if (!(await save())) return
      await runtime.reload(id)
      setOutcome({ tone: 'positive', message: text.editor.reloaded })
    })
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Mod+S saves the plugin here, before the app's own Mod+S (save every note) hears it.
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault()
      onSave()
    }
  }

  const on = ON.includes(view.state)
  const value = texts === null ? '' : file === 'main.js' ? texts.code : texts.manifest

  return (
    <div className="plg-panel-screen plg-editor-screen" onKeyDown={onKeyDown}>
      <section className="plg-frame" aria-label={text.editor.frameLabel(view.name)}>
        <header className="plg-frame-head">
          <span className="plg-frame-tag">
            <Puzzle aria-hidden="true" />
            {text.panel.tag}
          </span>
          <h1 ref={headingRef} tabIndex={-1} className="plg-frame-name">
            {text.editor.title(view.name)}
          </h1>
          {manifest === null ? null : (
            <span className="plg-frame-version ui-num">{text.version(manifest.version)}</span>
          )}
        </header>
        <div className="plg-editor-bar">
          <SegmentedControl<FileName>
            label={text.editor.fileLabel}
            value={file}
            options={[
              { value: 'main.js', label: 'main.js' },
              { value: 'plugin.json', label: 'plugin.json' },
            ]}
            onValueChange={setFile}
          />
          <p className="plg-editor-state" id={statusId}>
            <span className="plg-state-word" data-state={view.state}>
              {text.editor.states[view.state]}
            </span>
            {dirty ? <span className="plg-editor-dirty">{text.editor.unsaved}</span> : null}
          </p>
          <div className="plg-editor-actions">
            {on ? (
              <Button
                variant="secondary"
                icon={<RotateCw aria-hidden="true" />}
                busy={busy === 'reload'}
                disabled={loaded === null || busy !== null}
                onClick={onReload}
              >
                {text.editor.reload}
              </Button>
            ) : view.state === 'off' || view.state === 'changed' ? (
              <Button
                variant="secondary"
                disabled={loaded === null || busy !== null || dirty}
                onClick={() => {
                  setConsenting(true)
                }}
              >
                {view.state === 'off' ? text.actions.enable : text.actions.review}
              </Button>
            ) : null}
            <Button
              variant="primary"
              icon={<Save aria-hidden="true" />}
              busy={busy === 'save'}
              disabled={!dirty || busy !== null}
              aria-keyshortcuts={apple ? 'Meta+S' : 'Control+S'}
              onClick={onSave}
            >
              {text.editor.save}
            </Button>
          </div>
        </div>
        {view.reason === null || view.state === 'running' ? null : (
          <p className="plg-editor-reason">{view.reason}</p>
        )}
        {view.blocked.length === 0 ? null : (
          <p className="plg-editor-reason">{text.blocks.blocked(view.blocked)}</p>
        )}
        <p className="plg-status" role="status">
          {outcome?.tone === 'positive' ? outcome.message : ''}
        </p>
        {outcome?.tone === 'negative' ? (
          <div className="plg-editor-notice">
            <Notice tone="negative" role="alert">
              {outcome.message}
            </Notice>
            {outcome.reopen === true ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setOutcome(null)
                  open(false)
                }}
              >
                {text.editor.reopen}
              </Button>
            ) : null}
          </div>
        ) : null}
        <div className="plg-editor-code">
          {failed ? (
            <Notice tone="negative">{text.editor.readFailed}</Notice>
          ) : texts === null ? (
            <Spinner size={16} />
          ) : (
            <Suspense fallback={<Spinner size={16} />}>
              <CodeEditor
                key={file}
                value={value}
                revision={revision}
                lang="js"
                label={text.editor.codeLabel(file)}
                onChange={(next) => {
                  edit(file === 'main.js' ? { ...texts, code: next } : { ...texts, manifest: next })
                }}
                onRun={onSave}
              />
            </Suspense>
          )}
        </div>
      </section>

      <ConsentDialog
        plugin={consenting ? view : null}
        busy={busy === 'enable'}
        onClose={() => {
          setConsenting(false)
        }}
        onConfirm={() => {
          setBusy('enable')
          void runtime
            .enable(id)
            .then(
              () => {
                setOutcome({ tone: 'positive', message: text.actions.enabled(view.name) })
              },
              () => {
                setOutcome({ tone: 'negative', message: text.editor.saveFailed })
              },
            )
            .finally(() => {
              setBusy(null)
              setConsenting(false)
            })
        }}
      />
    </div>
  )
}
