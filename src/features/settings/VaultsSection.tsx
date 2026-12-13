import { Check, Download, Ellipsis, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from 'react'
import { isWorkspacesError } from '@/platform/types'
import {
  useSession,
  useSessionSnapshot,
  type ActionFailure,
  type KeptVaultEntry,
  type SessionVaults,
} from '@/session'
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  IconButton,
  MenuItem,
  MenuSeparator,
  MoreMenu,
  Notice,
} from '@/ui'
import { formatBytes, formatCount, formatDate } from './format'
import {
  exportFailureMessage,
  folderFailureMessage,
  importFailureMessage,
  settingsStrings,
  vaultRefusals,
} from './strings'
import { derivedVaultName, VAULT_NAME_MAX, vaultLabels, vaultNameProblem } from './vault-labels'
import { subscribeNewVaultRequest, takeNewVaultRequest } from './vault-requests'
import { vaultsStrings as text } from './vaults-strings'
import './vaults.css'

// Configurações › Dados › Cofres neste navegador: the vaults the browser keeps, the open one marked,
// and what can be done with them. Loaded apart, with the Dados tab, never with the first page.

type Listing =
  | { status: 'loading' }
  | { status: 'ready'; vaults: KeptVaultEntry[] }
  /** `unreadable`: the record of the vaults kept does not read well, so nothing is offered. */
  | { status: 'error'; unreadable: boolean }

interface Outcome {
  tone: 'positive' | 'negative'
  message: string
  /** A kept vault the message offers to open (an archive of a vault already here). */
  open?: { id: string; label: string }
}

interface PendingImport {
  fileName: string
  bytes: Uint8Array
  fileCount: number
  totalBytes: number
  createdAt: string
}

/** The vaults kept, and what changes them; only where the browser keeps them (see DataSection). */
export function VaultsPanel() {
  const vaults = useSession().vaults()
  return vaults === null ? null : <Vaults vaults={vaults} />
}

function Vaults({ vaults }: { vaults: SessionVaults }) {
  const session = useSession()
  const { state, task } = useSessionSnapshot()
  const openVaultId = state.status === 'ready' ? state.vault.info.vaultId : null
  const [listing, setListing] = useState<Listing>({ status: 'loading' })
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [switching, setSwitching] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<KeptVaultEntry | null>(null)
  const [forgetting, setForgetting] = useState<KeptVaultEntry | null>(null)
  const [importing, setImporting] = useState<PendingImport | null>(null)
  const [reading, setReading] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  /** Where the keyboard goes once the list shows the vault now open. */
  const focusOpen = useRef(false)
  const generation = useRef(0)

  const reload = useCallback(() => {
    const mine = ++generation.current
    vaults.list().then(
      (list) => {
        if (mine === generation.current) setListing({ status: 'ready', vaults: list })
      },
      (error: unknown) => {
        if (mine !== generation.current) return
        setListing({
          status: 'error',
          unreadable: isWorkspacesError(error, 'registry-unreadable'),
        })
      },
    )
  }, [vaults])

  // Read again after every change made here, and when the open vault changes (a switch made in
  // another tab, or from the command palette).
  useEffect(() => vaults.subscribe(reload), [reload, vaults])
  useEffect(() => {
    reload()
  }, [reload, openVaultId])

  const ready = listing.status === 'ready'
  // "Novo cofre…" from the command palette: once the list can take it.
  useEffect(() => {
    if (!ready) return
    const answer = () => {
      if (takeNewVaultRequest()) setCreating(true)
    }
    answer()
    return subscribeNewVaultRequest(answer)
  }, [ready])

  const kept = listing.status === 'ready' ? listing.vaults : []
  const labels = vaultLabels(kept)
  const labelOf = (vault: KeptVaultEntry) => labels.get(vault.id) ?? derivedVaultName(null)

  useLayoutEffect(() => {
    if (!focusOpen.current || listing.status !== 'ready') return
    focusOpen.current = false
    root.current?.querySelector<HTMLElement>('[aria-current="true"] .vaults-name')?.focus()
  }, [listing])

  /** A vault was created or imported from a dialog that is closing: the keyboard goes to it. */
  const openedFromDialog = useRef(false)

  /**
   * Where the keyboard goes once a dialog closes: back to what opened it (a row's "⋯", "Novo
   * cofre", the "⋯" of the vaults), or to the vault now open when one opened or the row is gone.
   */
  function refocus(event: Event, opener: { row: string } | 'new' | 'more') {
    event.preventDefault()
    const opened = openedFromDialog.current
    openedFromDialog.current = false
    const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector) ?? null
    const open = find('[aria-current="true"] .vaults-name')
    const back =
      typeof opener === 'object'
        ? find(`[data-vault="${opener.row}"] .vaults-more`)
        : find(opener === 'new' ? '.vaults-new' : '.vaults-more-all')
    ;((opened ? open : back) ?? open ?? find('.vaults-new'))?.focus()
  }

  async function switchTo(vault: KeptVaultEntry) {
    setOutcome(null)
    setSwitching(vault.id)
    const result = await vaults.switchTo(vault.id)
    setSwitching(null)
    if (result.ok) focusOpen.current = true
    else setOutcome({ tone: 'negative', message: folderFailureMessage(result.failure) })
  }

  /** Resolves the file name of the copy, or null when it failed (the panel says why). */
  async function exportOne(vault: KeptVaultEntry): Promise<string | null> {
    setOutcome(null)
    const result = await vaults.exportKept(vault.id)
    setOutcome(
      result.ok
        ? { tone: 'positive', message: text.exported(result.fileName) }
        : { tone: 'negative', message: exportFailureMessage(result.failure) },
    )
    return result.ok ? result.fileName : null
  }

  /** An archive of a vault already kept here: says which one, and offers to open it. */
  function alreadyKept(folder: string | null) {
    const twin = kept.find((vault) => vault.id === folder)
    const label = twin === undefined ? null : labelOf(twin)
    setOutcome({
      tone: 'negative',
      message:
        label === null || twin === undefined
          ? text.alreadyKeptUnknown
          : text.alreadyKept(label, twin.open),
      ...(twin === undefined || twin.open || label === null
        ? {}
        : { open: { id: twin.id, label } }),
    })
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined) return
    setOutcome(null)
    setReading(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const inspected = await session.inspect(bytes)
      if (!inspected.ok) {
        setOutcome({ tone: 'negative', message: importFailureMessage(inspected.failure) })
      } else if (!inspected.report.ok) {
        setOutcome({
          tone: 'negative',
          message: importFailureMessage({ kind: 'archive', problem: inspected.report.problem }),
        })
      } else {
        const { info, fileCount, totalBytes } = inspected.report
        // Said before anything is written; the import itself refuses it too (another tab).
        const twin = kept.find((vault) => vault.vaultId === info.vaultId)
        if (twin !== undefined) alreadyKept(twin.id)
        else {
          setImporting({
            fileName: file.name,
            bytes,
            fileCount,
            totalBytes,
            createdAt: info.createdAt,
          })
        }
      }
    } catch {
      setOutcome({ tone: 'negative', message: settingsStrings.import.readFailed })
    } finally {
      setReading(false)
    }
  }

  async function confirmImport() {
    if (importing === null) return
    const result = await vaults.importAsNew(importing.bytes)
    if (result.ok) openedFromDialog.current = true
    setImporting(null)
    if (result.ok) return
    if (result.failure.kind === 'vaults' && result.failure.refusal === 'already-kept') {
      alreadyKept(result.failure.folder)
    } else setOutcome({ tone: 'negative', message: vaultFailure(result.failure, 'import') })
  }

  const blocked = task !== null || switching !== null
  const switchingTo = kept.find((vault) => vault.id === switching)

  return (
    <div className="vaults" ref={root}>
      {listing.status === 'loading' ? (
        // The place of the open vault's row while the list is read, wrapping as that row does: the
        // panels below do not move under the pointer when it arrives.
        <div className="vaults-item vaults-loading">
          <p className="vaults-text">
            {text.loading}
            <span className="vaults-meta" aria-hidden="true">
              {'\u00a0'}
            </span>
          </p>
          <div className="vaults-actions vaults-unseen" aria-hidden="true">
            <span className="vaults-open">
              <Check />
              {text.open}
            </span>
            <IconButton label={text.loading} icon={<Ellipsis />} tabIndex={-1} disabled />
          </div>
        </div>
      ) : null}
      {listing.status === 'error' ? (
        <Notice
          tone="warning"
          role="none"
          action={
            <Button size="sm" variant="ghost" onClick={reload}>
              {text.retry}
            </Button>
          }
        >
          {listing.unreadable ? text.unreadable : text.listFailed}
        </Notice>
      ) : null}
      {listing.status === 'ready' ? (
        <VaultList
          vaults={kept}
          labelOf={labelOf}
          blocked={blocked}
          switching={switching}
          onOpen={(vault) => {
            void switchTo(vault)
          }}
          onRename={setRenaming}
          onExport={(vault) => {
            void exportOne(vault)
          }}
          onForget={setForgetting}
        />
      ) : null}
      <p className="vaults-status" role="status">
        {switchingTo === undefined ? '' : text.opening(labelOf(switchingTo))}
      </p>
      {listing.status === 'error' ? null : (
        <div className="settings-actions">
          <Button
            className="vaults-new"
            icon={<Plus aria-hidden="true" />}
            disabled={blocked || listing.status !== 'ready'}
            onClick={() => {
              setOutcome(null)
              setCreating(true)
            }}
          >
            {text.newVault}
          </Button>
          <MoreMenu label={text.moreVaults} className="vaults-more-all">
            <MenuItem
              icon={<Upload aria-hidden="true" />}
              disabled={blocked || reading || listing.status !== 'ready'}
              onSelect={() => fileInput.current?.click()}
            >
              {reading ? text.reading : text.importNew}
            </MenuItem>
          </MoreMenu>
          <input
            ref={fileInput}
            type="file"
            accept=".zip,application/zip"
            className="ui-visually-hidden"
            tabIndex={-1}
            aria-label={text.fileLabel}
            onChange={(event) => {
              void onFile(event)
            }}
          />
        </div>
      )}
      {outcome === null ? null : (
        <Notice
          tone={outcome.tone}
          role={outcome.tone === 'negative' ? 'alert' : 'status'}
          {...(outcome.open === undefined
            ? {}
            : {
                action: (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={blocked}
                    onClick={() => {
                      const target = kept.find((vault) => vault.id === outcome.open?.id)
                      if (target !== undefined) void switchTo(target)
                    }}
                  >
                    {text.alreadyKeptOpen(outcome.open.label)}
                  </Button>
                ),
              })}
        >
          {outcome.message}
        </Notice>
      )}

      {creating ? (
        <NameDialog
          title={text.create.title}
          body={text.create.body}
          label={text.create.nameLabel}
          hint={text.create.nameHint(derivedVaultName(new Date().toISOString()))}
          action={text.create.action}
          initial=""
          busy={task === 'creating'}
          onClose={() => {
            setCreating(false)
          }}
          onCloseAutoFocus={(event) => {
            refocus(event, 'new')
          }}
          onSubmit={async (name) => {
            const result = await vaults.create(name === '' ? null : name)
            if (!result.ok) return vaultFailure(result.failure, 'create')
            openedFromDialog.current = true
            if (!result.named) setOutcome({ tone: 'negative', message: text.nameNotKept })
            return null
          }}
        />
      ) : null}

      {renaming === null ? null : (
        <NameDialog
          title={text.renameDialog.title(labelOf(renaming))}
          body={text.renameDialog.body}
          label={text.renameDialog.nameLabel}
          hint={text.renameDialog.nameHint(derivedVaultName(renaming.createdAt))}
          action={text.renameDialog.action}
          initial={renaming.name ?? ''}
          busy={false}
          onClose={() => {
            setRenaming(null)
          }}
          onCloseAutoFocus={(event) => {
            refocus(event, { row: renaming.id })
          }}
          onSubmit={async (name) => {
            if (renaming.vaultId === null) return null
            const result = await vaults.rename(renaming.vaultId, name)
            if (!result.ok) return vaultFailure(result.failure, 'rename')
            const shown = name === '' ? derivedVaultName(renaming.createdAt) : name
            setOutcome({ tone: 'positive', message: text.renamed(shown) })
            return null
          }}
        />
      )}

      <ForgetDialog
        vault={forgetting}
        label={forgetting === null ? '' : labelOf(forgetting)}
        exporting={task === 'exporting'}
        onExport={exportOne}
        onClose={() => {
          setForgetting(null)
        }}
        onCloseAutoFocus={(event, id) => {
          refocus(event, id === null ? 'new' : { row: id })
        }}
        onForget={async (vault) => {
          const label = labelOf(vault)
          const result = await vaults.forget(vault.id)
          if (!result.ok) return vaultFailure(result.failure, 'forget')
          setOutcome({ tone: 'positive', message: text.forgotten(label) })
          return null
        }}
      />

      <ConfirmDialog
        open={importing !== null}
        onOpenChange={(open) => {
          if (!open) setImporting(null)
        }}
        tone="primary"
        title={text.importDialog.title}
        description={<p>{text.importDialog.body}</p>}
        confirmLabel={text.importDialog.action}
        busy={task === 'importing'}
        onCloseAutoFocus={(event) => {
          refocus(event, 'more')
        }}
        onConfirm={() => {
          void confirmImport()
        }}
      >
        {importing === null ? null : (
          <dl className="settings-facts settings-facts--dialog">
            <div>
              <dt>{text.importDialog.file}</dt>
              <dd className="settings-fact-wrap">{importing.fileName}</dd>
            </div>
            <div>
              <dt>{text.importDialog.contents}</dt>
              <dd className="ui-num">
                {formatCount(importing.fileCount, 'arquivo', 'arquivos')},{' '}
                {formatBytes(importing.totalBytes)}
              </dd>
            </div>
            <div>
              <dt>{text.importDialog.createdAt}</dt>
              <dd>{formatDate(new Date(importing.createdAt))}</dd>
            </div>
          </dl>
        )}
        {task === 'importing' ? (
          <p className="settings-muted">{text.importDialog.busyNote}</p>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}

/** What a failed change of the vaults kept says, in the words of the change that failed. */
function vaultFailure(
  failure: ActionFailure,
  change: 'create' | 'import' | 'rename' | 'forget',
): string {
  if (failure.kind === 'vaults') return vaultRefusals[failure.refusal]
  if (change === 'import') return importFailureMessage(failure)
  if (failure.kind === 'storage' && failure.code === 'quota') {
    return text.quota
  }
  return folderFailureMessage(failure)
}

interface VaultListProps {
  vaults: readonly KeptVaultEntry[]
  labelOf: (vault: KeptVaultEntry) => string
  blocked: boolean
  switching: string | null
  onOpen: (vault: KeptVaultEntry) => void
  onRename: (vault: KeptVaultEntry) => void
  onExport: (vault: KeptVaultEntry) => void
  onForget: (vault: KeptVaultEntry) => void
}

/**
 * One row per vault, in the order they were kept (a switch never moves a row): its name, when it
 * was made, and "Aberto" or "Abrir". The open one carries the accent bar at its left edge, which
 * glides to the next one opened.
 */
function VaultList({
  vaults,
  labelOf,
  blocked,
  switching,
  onOpen,
  onRename,
  onExport,
  onForget,
}: VaultListProps) {
  const list = useRef<HTMLUListElement>(null)
  const [bar, setBar] = useState<{ top: number; height: number; placed: boolean } | null>(null)
  const openId = vaults.find((vault) => vault.open)?.id ?? null

  useLayoutEffect(() => {
    const measure = () => {
      const row = list.current?.querySelector<HTMLElement>('[aria-current="true"]')
      if (row === null || row === undefined) {
        setBar(null)
        return
      }
      setBar((before) => {
        const next = { top: row.offsetTop, height: row.offsetHeight }
        if (before !== null && before.top === next.top && before.height === next.height) {
          return before
        }
        // It glides only from where it already was: the first placement is not a movement.
        return { ...next, placed: before !== null }
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (list.current !== null) observer.observe(list.current)
    return () => {
      observer.disconnect()
    }
  }, [openId, vaults])

  return (
    <div className="vaults-list-wrap">
      {bar === null ? null : (
        <span
          className="vaults-bar"
          aria-hidden="true"
          data-glide={bar.placed ? '' : undefined}
          style={
            {
              '--vaults-bar-top': `${String(bar.top)}px`,
              '--vaults-bar-height': `${String(bar.height)}px`,
            } as CSSProperties
          }
        />
      )}
      <ul className="vaults-list" ref={list} aria-label={text.listLabel}>
        {vaults.map((vault) => {
          const label = labelOf(vault)
          const created = vault.createdAt === null ? null : new Date(vault.createdAt)
          const opening = switching === vault.id
          // Neither the vault open here nor the one every tab opens can be removed.
          const removable = !vault.open && !vault.active
          return (
            <li
              key={vault.id}
              className="vaults-item"
              data-vault={vault.id}
              aria-current={vault.open ? 'true' : undefined}
            >
              <div className="vaults-text">
                <span className="vaults-name" tabIndex={vault.open ? -1 : undefined}>
                  {label}
                </span>
                <span className="vaults-meta">
                  {vault.name === null
                    ? text.unnamed
                    : created === null || Number.isNaN(created.getTime())
                      ? text.createdUnknown
                      : text.createdOn(formatDate(created))}
                </span>
              </div>
              <div className="vaults-actions">
                {vault.open ? (
                  <span className="vaults-open">
                    <Check aria-hidden="true" />
                    {text.open}
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    busy={opening}
                    disabled={blocked}
                    aria-label={text.openActionLabel(label)}
                    onClick={() => {
                      onOpen(vault)
                    }}
                  >
                    {text.openAction}
                  </Button>
                )}
                <MoreMenu label={text.more(label)} className="vaults-more">
                  <MenuItem
                    icon={<Pencil aria-hidden="true" />}
                    disabled={vault.vaultId === null}
                    onSelect={() => {
                      onRename(vault)
                    }}
                  >
                    {text.rename}
                  </MenuItem>
                  <MenuItem
                    icon={<Download aria-hidden="true" />}
                    disabled={blocked}
                    onSelect={() => {
                      onExport(vault)
                    }}
                  >
                    {text.exportOne}
                  </MenuItem>
                  {removable ? (
                    <>
                      <MenuSeparator />
                      <MenuItem
                        tone="danger"
                        icon={<Trash2 aria-hidden="true" />}
                        disabled={blocked}
                        onSelect={() => {
                          onForget(vault)
                        }}
                      >
                        {text.forget}
                      </MenuItem>
                    </>
                  ) : null}
                </MoreMenu>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

interface NameDialogProps {
  title: string
  body: string
  label: string
  hint: string
  action: string
  initial: string
  busy: boolean
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
  /** Resolves null when done (the dialog closes), or why it failed (the dialog stays). */
  onSubmit: (name: string) => Promise<string | null>
}

/** A name to give a vault: empty is allowed (the derived name shows). */
function NameDialog({
  title,
  body,
  label,
  hint,
  action,
  initial,
  busy,
  onClose,
  onCloseAutoFocus,
  onSubmit,
}: NameDialogProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(true)
  const [value, setValue] = useState(initial)
  const [failure, setFailure] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const problem = vaultNameProblem(value)
  const working = busy || running
  const shownError = problem ?? failure

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (working) return
        setOpen(next)
      }}
    >
      <DialogContent
        title={title}
        description={body}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          input.current?.focus()
          input.current?.select()
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus(event)
          onClose()
        }}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="ghost" disabled={working}>
                {text.cancel}
              </Button>
            </DialogClose>
            <Button type="submit" form={`${id}-form`} variant="primary" busy={working}>
              {action}
            </Button>
          </>
        }
      >
        <form
          id={`${id}-form`}
          className="vaults-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (working) return
            if (problem !== null) {
              input.current?.focus()
              return
            }
            setFailure(null)
            setRunning(true)
            onSubmit(value.trim()).then(
              (why) => {
                setRunning(false)
                if (why === null) setOpen(false)
                else setFailure(why)
              },
              () => {
                setRunning(false)
                setFailure(text.unexpected)
              },
            )
          }}
        >
          <div className="ui-field">
            <label className="ui-field-label" htmlFor={`${id}-name`}>
              {label}
            </label>
            <input
              ref={input}
              id={`${id}-name`}
              name="vault-name"
              className="ui-input"
              autoComplete="off"
              spellCheck={false}
              maxLength={VAULT_NAME_MAX * 2}
              value={value}
              aria-invalid={shownError !== null || undefined}
              aria-describedby={`${id}-hint`}
              onChange={(event) => {
                setValue(event.target.value)
                setFailure(null)
              }}
            />
            <p
              id={`${id}-hint`}
              className={shownError === null ? 'ui-field-hint' : 'ui-field-error'}
              aria-live="polite"
            >
              {shownError ?? hint}
            </p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface ForgetDialogProps {
  vault: KeptVaultEntry | null
  label: string
  exporting: boolean
  /** Resolves the file name of the copy, or null when it failed. */
  onExport: (vault: KeptVaultEntry) => Promise<string | null>
  onClose: () => void
  /** `id`: the vault the dialog was about (it may be gone by now). */
  onCloseAutoFocus: (event: Event, id: string | null) => void
  /** Resolves null when the vault is gone, or why it is not. */
  onForget: (vault: KeptVaultEntry) => Promise<string | null>
}

/**
 * Removing a vault for good asks first, by its name, says it cannot be undone and offers a copy
 * before; the keyboard starts on Cancelar, never on the button that removes.
 */
function ForgetDialog({
  vault,
  label,
  exporting,
  onExport,
  onClose,
  onCloseAutoFocus,
  onForget,
}: ForgetDialogProps) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [exported, setExported] = useState<string | null>(null)
  const [shown, setShown] = useState(vault)
  // Kept while it closes, so its words do not change under the closing dialog.
  if (vault !== null && vault !== shown) {
    setShown(vault)
    setFailure(null)
    setExported(null)
  }
  const target = vault ?? shown

  return (
    <ConfirmDialog
      open={vault !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={text.forgetDialog.title(label)}
      description={
        <div className="vaults-paragraphs">
          <p>{text.forgetDialog.body(label)}</p>
          <p>{text.forgetDialog.keep}</p>
        </div>
      }
      confirmLabel={text.forgetDialog.action}
      busy={busy}
      onCloseAutoFocus={(event) => {
        onCloseAutoFocus(event, shown?.id ?? null)
      }}
      secondary={{
        label: text.forgetDialog.exportFirst,
        onSelect: () => {
          if (target === null || exporting || busy) return
          setExported(null)
          void onExport(target).then(setExported)
        },
      }}
      onConfirm={() => {
        if (target === null || busy) return
        setBusy(true)
        setFailure(null)
        onForget(target).then(
          (why) => {
            setBusy(false)
            if (why === null) onClose()
            else setFailure(why)
          },
          () => {
            setBusy(false)
            setFailure(text.unexpected)
          },
        )
      }}
    >
      {exported === null ? null : (
        <Notice tone="positive" role="status">
          {text.exported(exported)}
        </Notice>
      )}
      {failure === null ? null : (
        <Notice tone="negative" role="alert">
          {failure}
        </Notice>
      )}
    </ConfirmDialog>
  )
}

export default VaultsPanel
