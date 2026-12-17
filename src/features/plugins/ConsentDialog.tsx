import type { PluginPermissions } from '@/plugins'
import { ConfirmDialog } from '@/ui'
import { droppedPermissions, permissionChanges, type PermissionChange } from './consent'
import type { PluginView } from './runtime'
import { pluginStrings as text } from './strings'

// The consent to run a plugin on this device (plan decision 5): what it asks, each permission in
// a plain line (folders named; "" as "todas as suas notas"), what it never reaches, and, when its
// code changed since the last consent, what is new and what it no longer asks. Cancel has the
// focus first: nothing runs unless the person chooses "Ligar".

/** The permissions this version of the app answers; the others are declared but refused. */
const AVAILABLE: readonly (keyof PluginPermissions)[] = [
  'commands',
  'panel',
  'notesRead',
  'notesWrite',
  'log',
  'settings',
  'home',
  'blocks',
]

function permissionText(change: PermissionChange): string {
  const words = text.permissions
  switch (change.key) {
    case 'notesRead':
      return words.notesRead(change.items)
    case 'notesWrite':
      return words.notesWrite(change.items)
    case 'blocks':
      return words.blocks(change.items)
    default:
      return words[change.key]
  }
}

/**
 * The folders a read or write permission names, each on a line of its own (the folders it writes
 * listed apart from those it reads); none when it covers the whole vault, which its line says.
 */
function Folders({ change }: { change: PermissionChange }) {
  if (change.key !== 'notesRead' && change.key !== 'notesWrite') return null
  if (change.items.includes('')) return null
  return (
    <ul
      className="plg-consent-folders"
      aria-label={
        change.key === 'notesRead' ? text.permissions.readFolders : text.permissions.writeFolders
      }
    >
      {change.items.map((folder) => (
        <li key={folder}>{folder}</li>
      ))}
    </ul>
  )
}

const PERMISSION_NAMES: Record<keyof PluginPermissions, string> = {
  commands: 'comandos na paleta',
  panel: 'um painel próprio',
  notesRead: 'ler notas',
  notesWrite: 'criar e alterar notas',
  log: 'eventos no histórico',
  settings: 'configuração no cofre',
  home: 'um bloco no Início',
  blocks: 'blocos de código nas notas',
}

export function ConsentDialog({
  plugin,
  busy,
  onConfirm,
  onClose,
}: {
  plugin: PluginView | null
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const pkg = plugin?.pkg
  const manifest = pkg?.ok === true ? pkg.manifest : null
  const changed = plugin?.state === 'changed'
  const before = changed ? (plugin.consent?.permissions ?? null) : null
  const changes = manifest === null ? [] : permissionChanges(manifest.permissions, before)
  const dropped =
    manifest === null || before === null ? [] : droppedPermissions(manifest.permissions, before)
  const name = manifest?.name ?? ''
  return (
    <ConfirmDialog
      open={plugin !== null && manifest !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={changed ? text.consent.changedTitle(name) : text.consent.title(name)}
      description={
        <>
          {changed ? <p>{text.consent.changedLead}</p> : null}
          {manifest?.description === undefined ? null : (
            <p className="plg-consent-about">{manifest.description}</p>
          )}
        </>
      }
      confirmLabel={text.consent.confirm}
      cancelLabel={text.consent.cancel}
      tone="primary"
      busy={busy}
      onConfirm={onConfirm}
    >
      <div className="plg-consent">
        <p className="plg-consent-lead">{text.consent.lead(name, manifest?.version ?? '')}</p>
        {changes.length === 0 ? (
          <p className="plg-consent-none">{text.consent.noPermissions}</p>
        ) : (
          <ul className="plg-consent-list">
            {changes.map((change) => (
              <li key={change.key} data-new={change.added || undefined}>
                <span>{permissionText(change)}</span>
                {AVAILABLE.includes(change.key) ? null : (
                  <span className="plg-consent-later"> ({text.permissions.later})</span>
                )}
                {change.added ? (
                  <span className="plg-consent-new">{text.consent.newMark}</span>
                ) : null}
                <Folders change={change} />
                {change.key === 'notesWrite' ? (
                  <p className="plg-consent-detail">{text.permissions.writeDetail}</p>
                ) : null}
                {change.key === 'blocks' && (plugin?.blocked.length ?? 0) > 0 ? (
                  <p className="plg-consent-detail">{text.blocks.blocked(plugin?.blocked ?? [])}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {dropped.length === 0 ? null : (
          <p className="plg-consent-dropped">
            {text.consent.dropped(dropped.map((key) => PERMISSION_NAMES[key]))}
          </p>
        )}
        <p className="plg-consent-never">{text.consent.never}</p>
        <p className="plg-consent-fine">
          {text.consent.only} {text.consent.from}
        </p>
      </div>
    </ConfirmDialog>
  )
}
