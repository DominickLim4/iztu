import {
  Code2,
  FilePlus2,
  FolderOpen,
  FileArchive,
  LayoutPanelLeft,
  Power,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { useId, useRef, useState, type ChangeEvent } from 'react'
import { go } from '@/kernel'
import { Button, ConfirmDialog, EmptyState, MenuItem, MoreMenu, Notice, Spinner } from '@/ui'
import { ConsentDialog } from './ConsentDialog'
import { NewPluginDialog } from './NewPluginDialog'
import { PLUGINS_ID } from './ids'
import { PLUGIN_ID } from '@/plugins'
import {
  ZIP_LIMIT_BYTES,
  pickPackage,
  zipFiles,
  type PickedFile,
  type PickedPackage,
} from './packages'
import type { PluginRuntime, PluginState, PluginView } from './runtime'
import { pluginStrings as text } from './strings'
import { useRuntime, useRuntimeSnapshot } from './use-runtime'
import './plugins.css'

// Configurações › Plugins and the self-test's row in Sobre. The list says, for each plugin of the
// vault, where it stands on this device and why (invalid, off, its code changed, held on this
// device, running, stopped), with the one action that moves it on; removing is in its "⋯" menu.
// Installing reads a folder or a .zip the person picks, checks it, and asks before replacing a
// plugin with the same id.

type Outcome = { tone: 'positive' | 'negative'; message: string } | null

function Loading({ runtime }: { runtime: ReturnType<typeof useRuntime> }) {
  if (runtime.status === 'failed') {
    return <Notice tone="negative">{text.readFailed}</Notice>
  }
  return <Spinner size={16} />
}

export function PluginListRow() {
  const load = useRuntime()
  if (load.status !== 'ready') return <Loading runtime={load} />
  return <PluginList runtime={load.runtime} />
}

const STATE_WORDS: Record<PluginState, string> = {
  invalid: text.states.invalid,
  off: text.states.off,
  changed: text.states.changed,
  held: text.states.held,
  waiting: text.states.waiting,
  starting: text.states.starting,
  running: text.states.running,
  stopped: text.states.stopped,
}

/** The files of a folder the person picked, by their path inside it. */
function folderFiles(list: FileList | null): PickedFile[] {
  return Array.from(list ?? [], (file) => ({
    path: file.webkitRelativePath === '' ? file.name : file.webkitRelativePath,
    size: file.size,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  }))
}

async function zipPackage(file: File): Promise<PickedPackage> {
  if (file.size > ZIP_LIMIT_BYTES)
    return { ok: false, reason: 'O .zip é grande demais para um plugin.' }
  const files = zipFiles(new Uint8Array(await file.arrayBuffer()))
  return Array.isArray(files) ? pickPackage(files) : { ok: false, reason: files.reason }
}

function PluginList({ runtime }: { runtime: PluginRuntime }) {
  const snapshot = useRuntimeSnapshot(runtime)
  const [outcome, setOutcome] = useState<Outcome>(null)
  const [reading, setReading] = useState(false)
  const [replacing, setReplacing] = useState<Extract<PickedPackage, { ok: true }> | null>(null)
  const [consenting, setConsenting] = useState<string | null>(null)
  const [removing, setRemoving] = useState<PluginView | null>(null)
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const folderInput = useRef<HTMLInputElement>(null)
  const zipInput = useRef<HTMLInputElement>(null)
  const listId = useId()

  const consentFor = snapshot.plugins.find((plugin) => plugin.id === consenting) ?? null

  async function install(picked: PickedPackage) {
    if (!picked.ok) {
      setOutcome({ tone: 'negative', message: text.install.refused(picked.reason) })
      return
    }
    const result = await runtime.install(picked)
    setOutcome(
      result.ok
        ? {
            tone: 'positive',
            message: result.replaced
              ? text.install.replaced(result.name)
              : text.install.done(result.name),
          }
        : { tone: 'negative', message: text.install.refused(result.reason) },
    )
  }

  async function onPicked(read: () => Promise<PickedPackage>) {
    setOutcome(null)
    setReading(true)
    let picked: PickedPackage
    try {
      picked = await read()
    } catch {
      setReading(false)
      setOutcome({ tone: 'negative', message: text.install.unreadable })
      return
    }
    setReading(false)
    if (picked.ok && snapshot.plugins.some((plugin) => plugin.id === picked.manifest.id)) {
      setReplacing(picked)
      return
    }
    await install(picked)
  }

  function onFolder(event: ChangeEvent<HTMLInputElement>) {
    // Copied before clearing the input: its FileList is live and empties with it.
    const files = folderFiles(event.target.files)
    event.target.value = ''
    if (files.length === 0) return
    void onPicked(() => pickPackage(files))
  }

  function onZip(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined) return
    void onPicked(() => zipPackage(file))
  }

  async function act(run: () => Promise<void>, done: string | null) {
    setOutcome(null)
    setBusy(true)
    try {
      await run()
      if (done !== null) setOutcome({ tone: 'positive', message: done })
    } catch {
      setOutcome({ tone: 'negative', message: text.actions.removeFailed })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="plg">
      {snapshot.loading ? (
        <Spinner size={16} />
      ) : snapshot.error !== null ? (
        <Notice tone="negative">{snapshot.error}</Notice>
      ) : snapshot.plugins.length === 0 ? (
        <EmptyState>
          <strong className="plg-empty-title">{text.empty.title}.</strong> {text.empty.text}
        </EmptyState>
      ) : (
        <ul className="plg-list" id={listId} aria-label={text.listLabel}>
          {snapshot.plugins.map((plugin) => (
            <PluginItem
              key={plugin.id}
              plugin={plugin}
              busy={busy}
              onEnable={() => {
                setConsenting(plugin.id)
              }}
              onDisable={() => {
                void act(() => runtime.disable(plugin.id), text.actions.disabled(plugin.name))
              }}
              onRestart={() => {
                runtime.restart(plugin.id)
              }}
              onRemove={() => {
                setRemoving(plugin)
              }}
            />
          ))}
        </ul>
      )}

      <div className="settings-actions plg-install">
        <Button
          variant="secondary"
          icon={<FilePlus2 aria-hidden="true" />}
          onClick={() => {
            setCreating(true)
          }}
        >
          {text.create.action}
        </Button>
        <input
          ref={(element) => {
            if (element !== null) element.webkitdirectory = true
            folderInput.current = element
          }}
          type="file"
          multiple
          className="ui-visually-hidden"
          tabIndex={-1}
          aria-label={text.install.folderLabel}
          onChange={onFolder}
        />
        <input
          ref={zipInput}
          type="file"
          accept=".zip,application/zip"
          className="ui-visually-hidden"
          tabIndex={-1}
          aria-label={text.install.zipLabel}
          onChange={onZip}
        />
        <Button
          variant="secondary"
          icon={<FolderOpen aria-hidden="true" />}
          disabled={reading}
          onClick={() => folderInput.current?.click()}
        >
          {text.install.folder}
        </Button>
        <Button
          variant="secondary"
          icon={<FileArchive aria-hidden="true" />}
          disabled={reading}
          busy={reading}
          onClick={() => zipInput.current?.click()}
        >
          {text.install.zip}
        </Button>
      </div>

      <p className="plg-status" role="status">
        {reading ? text.install.reading : outcome?.tone === 'positive' ? outcome.message : ''}
      </p>
      {outcome?.tone === 'negative' ? (
        <Notice tone="negative" role="alert">
          {outcome.message}
        </Notice>
      ) : null}

      <NewPluginDialog
        open={creating}
        onOpenChange={setCreating}
        onCreate={async (name) => {
          const made = await runtime.create(name)
          if (!made.ok) return made.reason
          setCreating(false)
          go({ name: 'module', module: PLUGINS_ID, path: [made.id, 'codigo'] })
          return null
        }}
      />

      <ConsentDialog
        plugin={consentFor}
        busy={busy}
        onClose={() => {
          setConsenting(null)
        }}
        onConfirm={() => {
          const plugin = consentFor
          if (plugin === null) return
          void act(() => runtime.enable(plugin.id), text.actions.enabled(plugin.name)).then(() => {
            setConsenting(null)
          })
        }}
      />

      <ConfirmDialog
        open={replacing !== null}
        onOpenChange={(open) => {
          if (!open) setReplacing(null)
        }}
        title={text.install.replaceTitle(replacing?.manifest.name ?? '')}
        description={text.install.replaceText}
        confirmLabel={text.install.replaceConfirm}
        tone="primary"
        onConfirm={() => {
          const picked = replacing
          setReplacing(null)
          if (picked !== null) void install(picked)
        }}
      />

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={text.actions.removeTitle(removing?.name ?? '')}
        description={text.actions.removeText}
        confirmLabel={text.actions.removeConfirm}
        busy={busy}
        onConfirm={() => {
          const plugin = removing
          if (plugin === null) return
          void act(() => runtime.remove(plugin.id), text.actions.removed(plugin.name)).then(() => {
            setRemoving(null)
          })
        }}
      />
    </div>
  )
}

function PluginItem({
  plugin,
  busy,
  onEnable,
  onDisable,
  onRestart,
  onRemove,
}: {
  plugin: PluginView
  busy: boolean
  onEnable: () => void
  onDisable: () => void
  onRestart: () => void
  onRemove: () => void
}) {
  const { pkg, state } = plugin
  const manifest = pkg.ok ? pkg.manifest : null
  const nameId = useId()
  const on = state === 'running' || state === 'starting' || state === 'waiting' || state === 'held'
  return (
    <li className="plg-item" aria-labelledby={nameId} data-state={state}>
      <div className="plg-text">
        <p className="plg-head">
          <span className="plg-name" id={nameId}>
            {plugin.name}
          </span>
          {manifest === null ? null : (
            <span className="plg-version ui-num">{text.version(manifest.version)}</span>
          )}
        </p>
        {manifest?.description === undefined ? null : (
          <p className="plg-about">{manifest.description}</p>
        )}
        <p className="plg-state">
          <span className="plg-state-word">{STATE_WORDS[state]}</span>
          {plugin.reason === null ? null : <span className="plg-reason">{plugin.reason}</span>}
        </p>
        {plugin.blocked.length === 0 ? null : (
          <p className="plg-reason">{text.blocks.blocked(plugin.blocked)}</p>
        )}
      </div>
      <div className="plg-actions">
        {state === 'running' && manifest?.permissions.panel === true ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<LayoutPanelLeft aria-hidden="true" />}
            onClick={() => {
              go({ name: 'module', module: PLUGINS_ID, path: [plugin.id] })
            }}
          >
            {text.actions.openPanel}
          </Button>
        ) : null}
        {state === 'off' ? (
          <Button size="sm" variant="secondary" disabled={busy} onClick={onEnable}>
            {text.actions.enable}
          </Button>
        ) : null}
        {state === 'changed' ? (
          <Button size="sm" variant="secondary" disabled={busy} onClick={onEnable}>
            {text.actions.review}
          </Button>
        ) : null}
        {state === 'stopped' ? (
          <Button size="sm" variant="secondary" disabled={busy} onClick={onRestart}>
            {text.actions.restart}
          </Button>
        ) : null}
        {on || state === 'stopped' || state === 'changed' ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<Power aria-hidden="true" />}
            disabled={busy}
            onClick={onDisable}
          >
            {text.actions.disable}
          </Button>
        ) : null}
        <MoreMenu label={text.actions.more(plugin.name)}>
          {PLUGIN_ID.test(plugin.id) ? (
            <MenuItem
              icon={<Code2 aria-hidden="true" />}
              onSelect={() => {
                go({ name: 'module', module: PLUGINS_ID, path: [plugin.id, 'codigo'] })
              }}
            >
              {text.actions.editCode}
            </MenuItem>
          ) : null}
          <MenuItem tone="danger" icon={<Trash2 aria-hidden="true" />} onSelect={onRemove}>
            {text.actions.remove}
          </MenuItem>
        </MoreMenu>
      </div>
    </li>
  )
}

export function PluginDeviceRow() {
  const load = useRuntime()
  if (load.status !== 'ready') return <Loading runtime={load} />
  return <PluginDevice runtime={load.runtime} />
}

function PluginDevice({ runtime }: { runtime: PluginRuntime }) {
  const snapshot = useRuntimeSnapshot(runtime)
  const [busy, setBusy] = useState(false)
  return (
    <div className="plg-device">
      <p className="plg-device-state" role="status">
        {snapshot.deviceOff ? text.device.offNow : text.device.onNow}
      </p>
      {snapshot.pageOff ? <Notice tone="neutral">{text.device.pageOff}</Notice> : null}
      <div className="settings-actions">
        <Button
          variant={snapshot.deviceOff ? 'secondary' : 'danger'}
          icon={<Power aria-hidden="true" />}
          busy={busy}
          onClick={() => {
            setBusy(true)
            void runtime.setDeviceOff(!snapshot.deviceOff).finally(() => {
              setBusy(false)
            })
          }}
        >
          {snapshot.deviceOff ? text.device.allOn : text.device.allOff}
        </Button>
      </div>
    </div>
  )
}

export function PluginIsolationRow() {
  const load = useRuntime()
  if (load.status !== 'ready') return <Loading runtime={load} />
  return <PluginIsolation runtime={load.runtime} />
}

const when = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))

function PluginIsolation({ runtime }: { runtime: PluginRuntime }) {
  const snapshot = useRuntimeSnapshot(runtime)
  const record = snapshot.probe
  const current = record !== null && record.version === __APP_VERSION__
  const line = snapshot.probing
    ? text.probe.running
    : record === null
      ? text.probe.never
      : !current
        ? text.probe.otherVersion
        : record.passed
          ? text.probe.passed(when(record.at), record.checks)
          : text.probe.failed(when(record.at))
  return (
    <div
      className="plg-probe"
      data-state={record === null || !current ? 'none' : record.passed ? 'passed' : 'failed'}
    >
      <p className="plg-probe-line" role="status">
        {line}
      </p>
      {record !== null && current && !record.passed ? (
        <div className="plg-probe-failed">
          <p className="plg-probe-failed-title">{text.probe.failedList}</p>
          <ul>
            {record.failed.map((failure) => (
              <li key={failure.id}>
                {failure.label}
                <code className="plg-probe-detail" translate="no">
                  {failure.detail}
                </code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="settings-actions">
        <Button
          variant="secondary"
          icon={<ShieldCheck aria-hidden="true" />}
          busy={snapshot.probing}
          onClick={() => {
            void runtime.runProbe().catch(() => undefined)
          }}
        >
          {text.probe.run}
        </Button>
      </div>
    </div>
  )
}
