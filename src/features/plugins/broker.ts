import { PluginCallError, type Broker, type CommandRegistration, type WireUiNode } from '@/plugins'
import { isVaultFsError, type VaultFS, type VaultPath } from '@/platform/types'
import { basename, type VaultIndex } from '@/vault'
import { isReadable, readableFolder, readableNote } from './paths'

// The app's answers to a plugin's calls in version 1 (plan decision 11): reading notes, its
// commands, its panel and its notices. The host (src/plugins) has already checked each call's
// shape, size, rate and the permission it needs; here are the rules inside a permission: which
// paths it may read. Notes are read from the vault itself (the session's `vaultFs`), never from
// the view with mounted content of a class; lists and searches come from the index, cut to the
// vault's own notes (its tree, which never lists what is mounted) inside the plugin's folders.

/** Largest number of notes a query answers. */
export const QUERY_LIMIT = 200
const QUERY_DEFAULT = 50

export interface ReadBrokerDeps {
  /** The open vault's own files (never the view with mounts). */
  fs: VaultFS
  /** The open vault's index; null while it is not ready. */
  index: () => VaultIndex | null
  /** A command the plugin registered: put it in the palette. */
  onCommand(command: CommandRegistration): void
  /** The plugin's panel, drawn anew. */
  onShow(tree: WireUiNode): void
  /** A notice of the plugin, said with its name. */
  onNotify(text: string): void
}

const encoder = new TextEncoder()

/** 32 hexadecimal digits: the first 128 bits of the SHA-256 of the note's text. */
export async function revisionOf(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)))
  return Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function titleOf(path: VaultPath): string {
  return basename(path).replace(/\.md$/iu, '')
}

function needIndex(deps: ReadBrokerDeps): VaultIndex {
  const index = deps.index()
  if (index === null) throw new PluginCallError('busy', 'As notas ainda estão sendo lidas.')
  return index
}

/** The vault's own notes the plugin may see inside `folder`, by path. */
async function ownNotes(
  index: VaultIndex,
  folder: VaultPath,
  notesRead: readonly string[],
): Promise<VaultPath[]> {
  const tree = await index.tree()
  return tree
    .filter(
      (entry) =>
        entry.kind === 'file' &&
        entry.mount === undefined &&
        isReadable(entry.path, folder, notesRead),
    )
    .map((entry) => entry.path)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

function stillWanted(signal: AbortSignal): void {
  if (signal.aborted) throw new PluginCallError('timeout', 'O prazo da chamada passou.')
}

export function createReadBroker(deps: ReadBrokerDeps): Broker {
  return {
    'commands.register': (command, { signal }) => {
      // Answered after its deadline, the call already told the plugin it failed: the command must
      // not reach the palette then.
      stillWanted(signal)
      deps.onCommand(command)
      return null
    },
    'ui.show': ({ tree }, { signal }) => {
      stillWanted(signal)
      deps.onShow(tree)
      return null
    },
    'ui.notify': ({ text }, { signal }) => {
      stillWanted(signal)
      deps.onNotify(text)
      return null
    },
    'notes.read': async ({ path: raw }, { manifest }) => {
      const path = readableNote(raw, manifest.permissions.notesRead ?? [])
      let text: string
      try {
        text = (await deps.fs.readText(path)).text
      } catch (error) {
        if (isVaultFsError(error, 'not-found') || isVaultFsError(error, 'invalid-path')) {
          throw new PluginCallError('not-found', `A nota "${raw}" não existe.`)
        }
        throw error
      }
      return { path, text, revision: await revisionOf(text) }
    },
    'notes.list': async ({ folder: raw }, { manifest }) => {
      const notesRead = manifest.permissions.notesRead ?? []
      const folder = readableFolder(raw, notesRead)
      const paths = await ownNotes(needIndex(deps), folder, notesRead)
      return paths.map((path) => ({ path, title: titleOf(path) }))
    },
    'notes.query': async (query, { manifest }) => {
      const notesRead = manifest.permissions.notesRead ?? []
      const folder = query.folder === undefined ? '' : readableFolder(query.folder, notesRead)
      const limit = Math.min(query.limit ?? QUERY_DEFAULT, QUERY_LIMIT)
      const index = needIndex(deps)
      // An unset folder means every folder the plugin may read, not the whole vault.
      const own = await ownNotes(index, folder, notesRead)
      let found: VaultPath[] = own
      const text = query.text?.trim() ?? ''
      if (text !== '') {
        const allowed = new Set(own)
        const hits = await index.search(text, 1000)
        found = hits.map((hit) => hit.path).filter((path) => allowed.has(path))
      }
      const tag = query.tag?.replace(/^#/u, '').trim().toLocaleLowerCase('pt-BR') ?? ''
      if (tag !== '') {
        const tagged = new Set(
          (await index.notes())
            .filter((note) => note.tags.some((each) => each.toLocaleLowerCase('pt-BR') === tag))
            .map((note) => note.path),
        )
        found = found.filter((path) => tagged.has(path))
      }
      return found.slice(0, limit).map((path) => ({ path, title: titleOf(path) }))
    },
  }
}
