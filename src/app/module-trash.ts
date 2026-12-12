import type { TrashOutcome } from '@/kernel'
import type { VaultFS, VaultPath } from '@/platform/types'
import { dirname, normalizePath, pathKey } from '@/vault'

// The trash a module is lent (src/kernel/host.ts, `trash`). It is the only part of the module host
// that destroys, so the folder it is asked for is held to three rules before the vault is touched:
// it is put in the vault's own form (NFC, every name valid: no '..', no empty name, no slash at an
// end), and that form is what is checked and what moves; it sits below one of the module's own top
// folders, compared as the vault compares paths (case and Unicode form), never that folder itself;
// and it is a folder of the vault now. A refusal moves nothing and never falls back to a wider
// folder.

/** The vault's own data, never a module's (its trash, its settings). */
const META_FOLDER = pathKey('.studydom')

/**
 * The folder `dir` names, in the vault's form, when a module that keeps the top folders `folders`
 * may move it to the trash; null otherwise.
 */
export function moduleTrashTarget(dir: string, folders: readonly string[]): VaultPath | null {
  let path: VaultPath
  try {
    path = normalizePath(dir)
  } catch {
    return null
  }
  const names = path === '' ? [] : path.split('/')
  const top = names[0]
  // Below a top folder: at least one name after it.
  if (top === undefined || names.length < 2) return null
  const key = pathKey(top)
  if (key === META_FOLDER) return null
  return folders.some((folder) => pathKey(folder) === key) ? path : null
}

/** What the module's trash moves with: the vault's files and the app's own trash of a folder. */
export interface TrashPort {
  fs: VaultFS
  /** The notes' way of moving a folder to the trash (saves first, closes its tabs, "Desfazer"). */
  trash(path: VaultPath, label: string): Promise<{ ok: true } | { ok: false; reason: string }>
}

/** Whether `path` is a folder of the vault now, read from its parent's entries. */
async function isFolder(fs: VaultFS, path: VaultPath): Promise<boolean> {
  try {
    const key = pathKey(path)
    const entries = await fs.list(dirname(path))
    return entries.some((entry) => entry.kind === 'dir' && pathKey(entry.path) === key)
  } catch {
    return false
  }
}

/** The trash of a module that keeps the top folders `folders` (none: it moves nothing). */
export function createModuleTrash(
  port: TrashPort,
  folders: readonly string[],
): (dir: VaultPath, label: string) => Promise<TrashOutcome> {
  return async (dir, label) => {
    const path = moduleTrashTarget(dir, folders)
    if (path === null) return { ok: false, reason: 'failed' }
    if (!(await isFolder(port.fs, path))) return { ok: false, reason: 'not-found' }
    const outcome = await port.trash(path, label)
    if (outcome.ok) return { ok: true }
    const { reason } = outcome
    return { ok: false, reason: reason === 'unsaved' || reason === 'not-found' ? reason : 'failed' }
  }
}
