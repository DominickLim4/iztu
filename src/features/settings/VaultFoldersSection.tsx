import { Check, Ellipsis, EyeOff, FolderPlus, Pencil } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isWorkspacesError, type PickedVaultFolder, type VaultFolders } from '@/platform/types'
import {
  useSession,
  useSessionSnapshot,
  type ActionFailure,
  type FolderVaults,
  type KeptVaultEntry,
} from '@/session'
import { Button, ConfirmDialog, IconButton, MenuItem, MenuSeparator, Notice } from '@/ui'
import { folderRefusal } from './strings'
import { vaultLabels } from './vault-labels'
import { folderVaultFailure, vaultFoldersStrings as text } from './vault-folders-strings'
import { MountsPanel } from './MountsSection'
import { NameDialog, VaultList, type VaultListWords } from './VaultRows'
import './vaults.css'

// Configurações › Dados › Pastas de cofre, on the computer: the vault folder in use and the other
// vault folders the person keeps, to open one (the app starts again on it), keep another picked in
// the system's dialog, or forget one (it only leaves the list). Loaded apart, with the Dados tab.

type Listing =
  | { status: 'loading' }
  | { status: 'ready'; folders: KeptVaultEntry[] }
  /** `unreadable`: the list of kept folders does not read well, so nothing is offered. */
  | { status: 'error'; unreadable: boolean }

interface Outcome {
  tone: 'positive' | 'negative'
  message: string
}

const words: VaultListWords = {
  listLabel: text.listLabel,
  open: text.inUse,
  openAction: text.openAction,
  openActionLabel: text.openActionLabel,
  more: text.more,
}

/** The vault folders kept on this computer; only there (see DataSection). */
export function VaultFoldersPanel() {
  const session = useSession()
  const vaults = session.vaults()
  const dialog = session.vaultFolders()
  // The class content this device shows (read-only) is kept here too, in the webview's storage.
  return vaults?.kind === 'folders' && dialog !== null ? (
    <>
      <Folders vaults={vaults} dialog={dialog} />
      <MountsPanel />
    </>
  ) : null
}

function Folders({ vaults, dialog }: { vaults: FolderVaults; dialog: VaultFolders }) {
  const { state, task } = useSessionSnapshot()
  const openVaultId = state.status === 'ready' ? state.vault.info.vaultId : null
  const [listing, setListing] = useState<Listing>({ status: 'loading' })
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [switching, setSwitching] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [renaming, setRenaming] = useState<KeptVaultEntry | null>(null)
  const [forgetting, setForgetting] = useState<KeptVaultEntry | null>(null)
  const root = useRef<HTMLDivElement>(null)
  /** Where the keyboard goes once the list shows the folder now in use. */
  const focusOpen = useRef(false)
  const generation = useRef(0)

  const reload = useCallback(() => {
    const mine = ++generation.current
    vaults.list().then(
      (list) => {
        if (mine === generation.current) setListing({ status: 'ready', folders: list })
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

  // Read again after every change made here, and when the vault in use changes ("Trocar pasta…").
  useEffect(() => vaults.subscribe(reload), [reload, vaults])
  useEffect(() => {
    reload()
  }, [reload, openVaultId])

  const kept = listing.status === 'ready' ? listing.folders : []
  const labels = vaultLabels(kept)
  const labelOf = (folder: KeptVaultEntry) => labels.get(folder.id) ?? folder.id

  useLayoutEffect(() => {
    if (!focusOpen.current || listing.status !== 'ready') return
    focusOpen.current = false
    root.current?.querySelector<HTMLElement>('[aria-current="true"] .vaults-name')?.focus()
  }, [listing])

  /**
   * Where the keyboard goes once a dialog closes: back to the row's "⋯" that opened it or, when
   * that row is gone, to the folder in use.
   */
  function refocus(event: Event, row: string | null) {
    event.preventDefault()
    const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector) ?? null
    const back = row === null ? null : find(`[data-vault="${CSS.escape(row)}"] .vaults-more`)
    ;(back ?? find('[aria-current="true"] .vaults-name') ?? find('.vault-folders-keep'))?.focus()
  }

  /** The kept folder a refusal names, as the list shows it. */
  function twinOf(failure: ActionFailure, about: string) {
    if (failure.kind !== 'vaults' || failure.folder === null) return null
    const twin = kept.find((folder) => folder.id === failure.folder)
    return twin === undefined
      ? null
      : { label: labelOf(twin), open: twin.open, same: twin.id === about }
  }

  async function switchTo(folder: KeptVaultEntry) {
    setOutcome(null)
    setSwitching(folder.id)
    // Saves what the editor holds, then the app starts again on the folder (it does not return).
    const result = await vaults.switchTo(folder.id)
    setSwitching(null)
    if (result.ok) focusOpen.current = true
    else {
      setOutcome({
        tone: 'negative',
        message: folderVaultFailure(
          result.failure,
          'open',
          labelOf(folder),
          twinOf(result.failure, folder.id),
        ),
      })
    }
  }

  async function pick(): Promise<PickedVaultFolder | null> {
    setPicking(true)
    try {
      return await dialog.pick()
    } catch {
      setOutcome({ tone: 'negative', message: text.pickFailed })
      return null
    } finally {
      setPicking(false)
    }
  }

  async function keep() {
    setOutcome(null)
    const folder = await pick()
    if (folder === null) return
    const refusal = folderRefusal(folder, dialog.system)
    if (refusal !== null) {
      setOutcome({ tone: 'negative', message: refusal })
      return
    }
    setKeeping(true)
    const result = await vaults.keep(folder)
    setKeeping(false)
    setOutcome(
      result.ok
        ? {
            tone: 'positive',
            message:
              folder.contents === 'empty' ? text.keptNew(folder.name) : text.keptVault(folder.name),
          }
        : {
            tone: 'negative',
            message: folderVaultFailure(
              result.failure,
              'keep',
              folder.name,
              twinOf(result.failure, folder.path),
            ),
          },
    )
  }

  const blocked = task !== null || switching !== null || keeping
  const switchingTo = kept.find((folder) => folder.id === switching)

  return (
    <div className="vaults" ref={root}>
      {listing.status === 'loading' ? (
        // The place of the folder in use while the list is read, wrapping as that row does: the
        // panels below do not move under the pointer when it arrives.
        <div className="vaults-item vaults-loading">
          <p className="vaults-text">
            {text.loading}
            <span className="vaults-meta" aria-hidden="true">
              {' '}
            </span>
          </p>
          <div className="vaults-actions vaults-unseen" aria-hidden="true">
            <span className="vaults-open">
              <Check />
              {text.inUse}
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
          words={words}
          blocked={blocked}
          switching={switching}
          onOpen={(folder) => {
            void switchTo(folder)
          }}
          meta={(folder) => (
            <>
              <span className="vaults-meta vaults-path" translate="no">
                {folder.id}
              </span>
              {/* No vault to read there now: moved, or a Drive that is not running yet. */}
              {folder.vaultId === null && !folder.open ? (
                <span className="vaults-meta vaults-missing">{text.unreachable}</span>
              ) : null}
            </>
          )}
          menu={(folder) => (
            <>
              <MenuItem
                icon={<Pencil aria-hidden="true" />}
                disabled={folder.vaultId === null}
                onSelect={() => {
                  setRenaming(folder)
                }}
              >
                {text.rename}
              </MenuItem>
              {/* The folder in use stays on the list; forgetting never touches a folder. */}
              {folder.open || folder.active ? null : (
                <>
                  <MenuSeparator />
                  <MenuItem
                    icon={<EyeOff aria-hidden="true" />}
                    disabled={blocked}
                    onSelect={() => {
                      setForgetting(folder)
                    }}
                  >
                    {text.forget}
                  </MenuItem>
                </>
              )}
            </>
          )}
        />
      ) : null}
      <p className="vaults-status" role="status">
        {switchingTo === undefined ? '' : text.opening(labelOf(switchingTo))}
      </p>
      {listing.status === 'error' ? null : (
        <div className="settings-actions">
          <Button
            className="vault-folders-keep"
            icon={<FolderPlus aria-hidden="true" />}
            busy={picking || keeping}
            disabled={blocked || picking || listing.status !== 'ready'}
            onClick={() => {
              void keep()
            }}
          >
            {picking ? text.choosing : text.keep}
          </Button>
        </div>
      )}
      {outcome === null ? null : (
        <Notice tone={outcome.tone} role={outcome.tone === 'negative' ? 'alert' : 'status'}>
          {outcome.message}
        </Notice>
      )}

      {renaming === null ? null : (
        <NameDialog
          title={text.renameDialog.title(labelOf(renaming))}
          body={text.renameDialog.body}
          label={text.renameDialog.nameLabel}
          hint={text.renameDialog.nameHint(renaming.folderName ?? renaming.id)}
          action={text.renameDialog.action}
          initial={renaming.name ?? ''}
          busy={false}
          onClose={() => {
            setRenaming(null)
          }}
          onCloseAutoFocus={(event) => {
            refocus(event, renaming.id)
          }}
          onSubmit={async (name) => {
            if (renaming.vaultId === null) return null
            const result = await vaults.rename(renaming.vaultId, name)
            if (!result.ok) {
              return folderVaultFailure(result.failure, 'rename', labelOf(renaming))
            }
            const shown = name === '' ? (renaming.folderName ?? renaming.id) : name
            setOutcome({ tone: 'positive', message: text.renamed(shown) })
            return null
          }}
        />
      )}

      <ForgetDialog
        folder={forgetting}
        label={forgetting === null ? '' : labelOf(forgetting)}
        onClose={() => {
          setForgetting(null)
        }}
        onCloseAutoFocus={(event, id) => {
          refocus(event, id)
        }}
        onForget={async (folder) => {
          const label = labelOf(folder)
          const result = await vaults.forget(folder.id)
          if (!result.ok) return folderVaultFailure(result.failure, 'forget', label)
          setOutcome({ tone: 'positive', message: text.forgotten(label) })
          return null
        }}
      />
    </div>
  )
}

interface ForgetDialogProps {
  folder: KeptVaultEntry | null
  label: string
  onClose: () => void
  /** `id`: the folder the dialog was about (it may be off the list by now). */
  onCloseAutoFocus: (event: Event, id: string | null) => void
  /** Resolves null when the folder left the list, or why it did not. */
  onForget: (folder: KeptVaultEntry) => Promise<string | null>
}

/**
 * Forgetting a folder asks first, by its name and path, and says in so many words that the folder
 * and its files stay on the computer. Nothing is lost, so the button is not drawn as a danger; the
 * keyboard still starts on Cancelar.
 */
function ForgetDialog({ folder, label, onClose, onCloseAutoFocus, onForget }: ForgetDialogProps) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [shown, setShown] = useState(folder)
  const [shownLabel, setShownLabel] = useState(label)
  // Kept while it closes, so its words do not change under the closing dialog.
  if (folder !== null && (folder !== shown || label !== shownLabel)) {
    setShown(folder)
    setShownLabel(label)
    setFailure(null)
  }
  const target = folder ?? shown

  return (
    <ConfirmDialog
      open={folder !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      tone="primary"
      title={text.forgetDialog.title(shownLabel)}
      description={
        <div className="vaults-paragraphs">
          <p>{text.forgetDialog.body(shownLabel)}</p>
          <p>{text.forgetDialog.again}</p>
        </div>
      }
      confirmLabel={text.forgetDialog.action}
      busy={busy}
      onCloseAutoFocus={(event) => {
        onCloseAutoFocus(event, shown?.id ?? null)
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
      {target === null ? null : (
        <dl className="settings-facts settings-facts--dialog">
          <div>
            <dt>{text.forgetDialog.folder}</dt>
            <dd className="settings-fact-wrap vaults-path" translate="no">
              {target.id}
            </dd>
          </div>
        </dl>
      )}
      {failure === null ? null : (
        <Notice tone="negative" role="alert">
          {failure}
        </Notice>
      )}
    </ConfirmDialog>
  )
}

export default VaultFoldersPanel
