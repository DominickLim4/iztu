import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useSession, useSessionSnapshot } from '@/session'
import { deviceMounts, mountedView } from '@/session/mounted'
import { Button, ConfirmDialog, Notice } from '@/ui'
import type { MountConflict, MountManifest } from '@/vault/mounts'
import { formatBytes, formatCount, formatDate } from './format'
import { mountsStrings as text } from './mounts-strings'
import './vaults.css'

// Configurações › Dados, under the vaults kept here (in the browser or as folders of the computer):
// Conteúdo de turma, what this device shows of a class, read-only, with what of it does not show and
// why, and a way to take it away. Only while there is something to show; loaded with the vaults'
// panels, never with the first page. Nothing here touches the vault: the mounts are the device's.

interface Listing {
  mounts: MountManifest[]
  conflicts: MountConflict[]
}

interface Outcome {
  tone: 'positive' | 'negative'
  message: string
}

/** The mounts kept on this device, with what of them does not show and why; null with none. */
export function MountsPanel() {
  const session = useSession()
  const { state } = useSessionSnapshot()
  const fs = state.status === 'ready' ? state.vault.fs : null
  const [listing, setListing] = useState<Listing | null>(null)
  const [failed, setFailed] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [removing, setRemoving] = useState<MountManifest | null>(null)
  const [busy, setBusy] = useState(false)
  const generation = useRef(0)
  const heading = useRef<HTMLDivElement>(null)
  const titleId = useId()

  const read = useCallback(() => {
    const turn = ++generation.current
    const pending = Promise.all([
      deviceMounts(session).list(),
      fs === null ? Promise.resolve([]) : mountedView(session, fs).conflicts(),
    ])
    return pending.then(
      ([manifests, conflicts]) => {
        if (turn !== generation.current) return
        setListing({
          mounts: [...manifests].sort((a, b) => a.folder.localeCompare(b.folder, 'pt-BR')),
          conflicts,
        })
        setFailed(false)
      },
      () => {
        if (turn === generation.current) setFailed(true)
      },
    )
  }, [session, fs])

  // Read again whenever a mount is stored, replaced or removed (here or in another tab).
  useEffect(() => deviceMounts(session).watch(() => void read()), [session, read])
  useEffect(() => {
    void read()
  }, [read])

  async function confirmRemove(mount: MountManifest) {
    setBusy(true)
    try {
      await deviceMounts(session).remove(mount.id)
      setOutcome({ tone: 'positive', message: text.removed(mount.folder) })
      await read()
    } catch {
      setOutcome({ tone: 'negative', message: text.removeFailed })
    } finally {
      setBusy(false)
      setRemoving(null)
    }
  }

  // With nothing mounted the row is left out, unless it just said what happened to the last one.
  if (failed && listing === null) return null
  if (listing === null) return null
  if (listing.mounts.length === 0 && outcome === null) return null

  return (
    <section className="vaults-mounts" aria-labelledby={titleId}>
      <div className="vaults" ref={heading} tabIndex={-1}>
        <div className="vaults-mounts-head">
          <h3 id={titleId} className="vaults-mounts-title">
            {text.title}
          </h3>
          <p className="vaults-meta">{text.text}</p>
        </div>
        {listing.mounts.length > 0 ? (
          <ul className="vaults-list" aria-label={text.listLabel}>
            {listing.mounts.map((mount) => (
              <MountRow
                key={mount.id}
                mount={mount}
                conflicts={listing.conflicts.filter((conflict) => conflict.mount === mount.id)}
                onRemove={() => {
                  setOutcome(null)
                  setRemoving(mount)
                }}
              />
            ))}
          </ul>
        ) : null}
        {failed ? <p className="settings-muted">{text.readFailed}</p> : null}
        {outcome !== null ? (
          <Notice tone={outcome.tone} role={outcome.tone === 'negative' ? 'alert' : 'status'}>
            {outcome.message}
          </Notice>
        ) : null}
      </div>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setRemoving(null)
        }}
        title={text.removeDialog.title(removing?.folder ?? '')}
        description={<p>{text.removeDialog.body}</p>}
        confirmLabel={text.removeDialog.action}
        busy={busy}
        onCloseAutoFocus={(event) => {
          // The row it came from may be gone: the keyboard goes to the panel instead of the page.
          event.preventDefault()
          heading.current?.focus()
        }}
        onConfirm={() => {
          if (removing !== null) void confirmRemove(removing)
        }}
      />
    </section>
  )
}

function MountRow({
  mount,
  conflicts,
  onRemove,
}: {
  mount: MountManifest
  conflicts: MountConflict[]
  onRemove: () => void
}) {
  const size = mount.files.reduce((total, file) => total + file.size, 0)
  const refusedFiles = conflicts.filter(
    (conflict) => conflict.kind === 'refused' && conflict.file !== null,
  ).length
  const notes: string[] = []
  for (const conflict of conflicts) {
    if (conflict.kind === 'vault') notes.push(text.conflict.vault(conflict.path))
    else if (conflict.kind === 'mount') notes.push(text.conflict.mount(conflict.path))
    else if (conflict.file === null) notes.push(text.conflict.name)
  }
  if (refusedFiles > 0) notes.push(text.conflict.files(refusedFiles))
  return (
    <li className="vaults-item">
      <div className="vaults-text">
        <span className="vaults-name">{mount.folder}</span>
        <span className="vaults-meta">
          {text.meta(
            mount.publication,
            formatCount(mount.files.length, text.file, text.files),
            formatBytes(size),
            formatDate(new Date(mount.storedAt)),
          )}
        </span>
        {notes.map((note) => (
          <span key={note} className="vaults-meta">
            {note}
          </span>
        ))}
      </div>
      <Button
        variant="secondary"
        size="sm"
        aria-label={text.removeLabel(mount.folder)}
        onClick={onRemove}
      >
        {text.remove}
      </Button>
    </li>
  )
}
