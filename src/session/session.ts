import {
  isVaultFsError,
  isUsableFolder,
  isWorkspacesError,
  type KeptVault,
  type PickedVaultFolder,
  type Platform,
  type RecoveryStore,
  type VaultFS,
  type VaultFsErrorCode,
  type VaultFolders,
  type VaultPath,
  type Workspaces,
  type WorkspacesRefusal,
} from '@/platform/types'
import {
  addVault,
  ArchiveError,
  createVault,
  exportFileName,
  exportVault,
  importVault,
  inspectArchive,
  openVault,
  replaceVault,
  type ArchiveProblem,
  type ArchiveReport,
  type OpenResult,
  type Vault,
  type VaultIndex,
  type VaultIndexHandle,
} from '@/vault'
import type { MountSource } from '@/vault/mounts'
import { createIndexOwner } from './index-owner'
import { createPendingWrites, type PendingFlush } from './pending'

/** Why the vault could not be opened; each one gets its own screen. */
export type SessionProblem =
  /** The browser gives this page no file storage (a private window in Safari, for example). */
  | { kind: 'unavailable' }
  /** The record of which vault is active cannot be read, or names a folder that is gone. */
  | { kind: 'pointer' }
  | { kind: 'corrupt'; reason: string }
  | { kind: 'newer-schema'; found: number }
  /** Desktop: the folder in use cannot be found (moved, renamed, or the Drive is not running). */
  | { kind: 'folder-missing' }
  | { kind: 'unexpected'; detail: string }

export type SessionState =
  | { status: 'loading' }
  /** Storage works and holds no vault yet; on a computer, also before a folder is chosen. */
  | { status: 'first-run' }
  | { status: 'ready'; vault: Vault }
  | { status: 'error'; problem: SessionProblem }

/** Whether the browser promised not to evict the vault under storage pressure. */
export type Persistence = 'unknown' | 'asking' | 'granted' | 'not-granted'

/**
 * 'copying': the archive going to the folder chosen for automatic copies. 'switching': another
 * kept vault becoming the open one (Workspaces).
 */
export type SessionTask = 'creating' | 'importing' | 'exporting' | 'copying' | 'switching'

export interface SessionSnapshot {
  state: SessionState
  persistence: Persistence
  /** The last export of the open vault from this device; null when there was none. */
  lastExportAt: Date | null
  /** A task that blocks the others while it runs. */
  task: SessionTask | null
}

export type ActionFailure =
  | { kind: 'busy' }
  | { kind: 'not-ready' }
  | { kind: 'archive'; problem: ArchiveProblem }
  | { kind: 'storage'; code: VaultFsErrorCode }
  /**
   * A vault folder refused: it holds other files ('not-empty'), some text could not be saved
   * before leaving the folder in use ('unsaved'), or there are no folders here ('unsupported').
   */
  | { kind: 'folder'; problem: 'not-empty' | 'unsaved' | 'unsupported' }
  /**
   * The vaults kept in this browser refused the change (nothing changed): `folder` is the kept
   * vault it is about (for 'already-kept', the one that already has the archive's vault).
   */
  | { kind: 'vaults'; refusal: WorkspacesRefusal; folder: string | null }
  | { kind: 'unexpected'; detail: string }

export type ActionResult<T extends object = object> =
  ({ ok: true } & T) | { ok: false; failure: ActionFailure }

/** A vault kept on this device (in this browser, or a folder of this computer), with what it knows of it. */
export interface KeptVaultEntry extends KeptVault {
  /** The name the person gave it on this device; null when none. */
  readonly name: string | null
  /**
   * Whether it is the vault this page has open. It can differ from `active` for a moment: while
   * this page follows a switch made in another tab.
   */
  readonly open: boolean
}

/** What every kind of kept vaults offers; see StorageVaults and FolderVaults. */
interface KeptVaults {
  /**
   * The vaults kept (browser: in the order they were kept; computer: the folder in use first).
   * Rejects WorkspacesError('registry-unreadable') when the record of the vaults kept does not
   * read well, VaultFsError when storage fails.
   */
  list: () => Promise<KeptVaultEntry[]>
  /** Called after each change made through this session (a failed one too: see list). */
  subscribe: (listener: () => void) => () => void
  /**
   * Opens the kept vault `id`, after saving the text the editor holds. Browser: here and in every
   * tab. Computer: the app starts again on that folder.
   */
  switchTo: (id: string) => Promise<ActionResult>
  /** Names the vault `vaultId` on this device; empty or null takes the name away. */
  rename: (vaultId: string, name: string | null) => Promise<ActionResult>
  /**
   * Browser: removes the kept vault `id` for good. Computer: only takes the folder off the list;
   * the folder, its files and this device's name for it stay. Refuses the vault open here.
   */
  forget: (id: string) => Promise<ActionResult>
}

/**
 * The vaults kept in this browser (the web), as the person manages them: every change that opens
 * another vault saves the text the editor holds first, and then this page (and every other tab)
 * opens the vault that is now active. Names are this device's, kept by vaultId outside the vault.
 */
export interface StorageVaults extends KeptVaults {
  readonly kind: 'storage'
  /**
   * A new empty vault, named `name` on this device (null: no name), then opened. `named` is
   * false when the name could not be kept (the vault is there all the same).
   */
  create: (name: string | null) => Promise<ActionResult<{ id: string; named: boolean }>>
  /** The archive as one more vault kept here, then opened; the vaults kept stay as they are. */
  importAsNew: (zip: Uint8Array) => Promise<ActionResult>
  /** The kept vault `id` (open or not) as a zip, handed to `save`. */
  exportKept: (id: string) => Promise<ActionResult<{ fileName: string; at: Date }>>
}

/**
 * The vault folders kept on this computer (the desktop): the folder in use and the others the
 * person keeps to switch to. Only the folder in use is reachable; opening another starts the app
 * again on it. Names are this device's, as in the browser.
 */
export interface FolderVaults extends KeptVaults {
  readonly kind: 'folders'
  /**
   * Keeps a folder picked in the system's dialog, without opening it: an empty folder becomes a
   * new vault, a folder holding one is kept as it is. `id` is how the list names it.
   */
  keep: (folder: PickedVaultFolder) => Promise<ActionResult<{ id: string }>>
}

/** The vaults kept on this device: in the browser's own storage, or folders of a computer. */
export type SessionVaults = StorageVaults | FolderVaults

/**
 * The mounts this device keeps (content of a class, outside every vault), as the session hands
 * them on: read by the index and the reading screens of Cursos and Questões (src/session/mounted.ts),
 * and removed by the person.
 */
export interface SessionMounts extends MountSource {
  /** Removes the mount and what it shows; nothing happens when there is no such mount. */
  remove(id: string): Promise<void>
}

/**
 * Gives the device's mount store, its code loaded the first time it is asked (never with the first
 * page); src/session/mounted.ts calls it, once, and again only after it failed.
 */
export type MountsLoader = () => Promise<SessionMounts>

export interface SessionOptions {
  /** Hands the exported archive to the person (a download on the web). */
  save: (bytes: Uint8Array, fileName: string) => void
  now?: () => Date
  /**
   * Makes the index of an opened vault (a worker on the web, in-process in tests). Without it the
   * session has no index.
   */
  createIndex?: (vault: Vault) => VaultIndexHandle
  /** Waits before recreating an index whose worker or storage failed; see DEFAULT_INDEX_RETRY_DELAYS. */
  indexRetryDelays?: readonly number[]
  /**
   * The device's mounts (src/app picks the store: IndexedDB in the browser and in the desktop's
   * webview, memory in tests). Without it the session shows none. Never part of an export, a copy
   * or the trash: those read the vault itself (vaultFs).
   */
  mounts?: MountsLoader | undefined
}

export interface Session {
  getSnapshot: () => SessionSnapshot
  subscribe: (listener: () => void) => () => void
  /** Opens the vault from scratch, showing the loading state; also the "try again" of error screens. */
  open: () => Promise<void>
  /** First run only: creates the vault, then asks the browser to keep it. */
  create: () => Promise<ActionResult>
  /** Reads an archive without writing anything, to show what an import would bring. */
  inspect: (zip: Uint8Array) => Promise<ActionResult<{ report: ArchiveReport }>>
  /** Replaces the whole vault with the archive; the current one is untouched if anything fails. */
  importArchive: (zip: Uint8Array) => Promise<ActionResult>
  /** Desktop: the vault folder of this computer; null where the platform keeps the vault. */
  vaultFolders: () => VaultFolders | null
  /**
   * The vaults kept on this device: in the browser's own storage (`kind: 'storage'`), or the vault
   * folders of a computer (`kind: 'folders'`); null where the platform keeps only one.
   */
  vaults: () => SessionVaults | null
  /**
   * Desktop: makes a picked folder this computer's vault folder and opens it. An empty folder
   * becomes a new vault; a folder with a vault opens as it is; any other folder is refused.
   * Unsaved text is saved first. The folder used before is left as it is.
   */
  useFolder: (folder: PickedVaultFolder) => Promise<ActionResult>
  /** Desktop: writes an exported vault into a picked empty folder, then uses that folder. */
  importArchiveToFolder: (folder: PickedVaultFolder, zip: Uint8Array) => Promise<ActionResult>
  /** The open vault as a zip, handed to `save`; also works on a vault that opened with a problem. */
  exportArchive: () => Promise<ActionResult<{ fileName: string; at: Date }>>
  /**
   * The open vault's archive, made as exportArchive makes it, handed to `write` (the folder copy)
   * instead of `save`. Counts as the last export once `write` resolves. Only for an open vault, and
   * only when it is the vault `vaultId` names (the copy was decided for it): otherwise not-ready,
   * and `write` is never called.
   */
  copyArchive: (
    vaultId: string,
    write: (bytes: Uint8Array, at: Date) => Promise<void>,
  ) => Promise<ActionResult<{ at: Date }>>
  /** Whether there is a vault to export (open, or found with a problem). */
  canExport: () => boolean
  /** Asks the browser for persistent storage without waiting: Firefox may never answer. */
  requestPersistence: () => void
  /**
   * The open vault's own file system, for features that read it; null unless ready. Never shows
   * the mounts: exporting, copying, the trash, the log and the profile all go through it.
   */
  vaultFs: () => VaultFS | null
  /**
   * Loads the device's mounts, which the index and the reading screens of Cursos and Questões show
   * inside the vault, read-only: read them through src/session/mounted.ts. Null without a store.
   */
  mounts: () => MountsLoader | null
  /**
   * The index of the open vault; null unless ready. It is replaced when the vault is, and when it
   * fails for good reason (its worker or its storage went away): follow subscribeIndex.
   */
  index: () => VaultIndex | null
  subscribeIndex: (listener: () => void) => () => void
  /** This page's recovery store for the open vault; null unless ready. */
  recovery: () => RecoveryStore | null
  /**
   * Registers a buffer holding unsaved text of `path`; `flush` saves it. Until the returned
   * function is called, flushPending(path) runs it.
   */
  registerPendingWrite: (path: VaultPath, flush: PendingFlush) => () => void
  /**
   * Saves what buffers hold for `path` (a folder: everything inside it; or every path) and waits. Call it before writing a
   * file from elsewhere. Resolves false when some of that text could not be saved.
   */
  flushPending: (path?: VaultPath) => Promise<boolean>
  dispose: () => void
}

const lastExportKey = (vaultId: string) => `last-export:${vaultId}`
/** Where this device keeps the name of the vault `vaultId` (never in the vault). */
export const vaultNameKey = (vaultId: string) => `vault-name:${vaultId}`

function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error)
}

function toFailure(error: unknown): ActionFailure {
  if (error instanceof ArchiveError) return { kind: 'archive', problem: error.problem }
  if (isWorkspacesError(error)) {
    return { kind: 'vaults', refusal: error.code, folder: error.folder ?? null }
  }
  if (isVaultFsError(error)) return { kind: 'storage', code: error.code }
  return { kind: 'unexpected', detail: describe(error) }
}

function restoreProblem(error: unknown, folders: boolean): SessionProblem {
  if (folders && isVaultFsError(error, 'not-found')) return { kind: 'folder-missing' }
  if (isVaultFsError(error, 'unavailable'))
    return { kind: folders ? 'folder-missing' : 'unavailable' }
  if (isVaultFsError(error, 'io')) return { kind: 'pointer' }
  return { kind: 'unexpected', detail: describe(error) }
}

function stateOf(result: OpenResult): SessionState {
  switch (result.status) {
    case 'ok':
      return { status: 'ready', vault: result.vault }
    case 'empty':
      return { status: 'first-run' }
    case 'corrupt':
      return { status: 'error', problem: { kind: 'corrupt', reason: result.reason } }
    case 'newer-schema':
      return { status: 'error', problem: { kind: 'newer-schema', found: result.found } }
  }
}

export function createSession(platform: Platform, options: SessionOptions): Session {
  const now = options.now ?? (() => new Date())
  const listeners = new Set<() => void>()
  let snapshot: SessionSnapshot = {
    state: { status: 'loading' },
    persistence: 'unknown',
    lastExportAt: null,
    task: null,
  }
  /** The file system behind 'first-run' or 'ready'. */
  let fs: VaultFS | null = null
  let stopWatching: (() => void) | null = null
  /** Each load gets a number; a load that finishes after a newer one started is dropped. */
  let generation = 0
  let disposed = false
  const pending = createPendingWrites()
  const mounts = options.mounts ?? null
  const folders = platform.vaultFolders
  const indexes =
    options.createIndex === undefined
      ? null
      : createIndexOwner({
          create: options.createIndex,
          ...(options.indexRetryDelays === undefined
            ? {}
            : { retryDelays: options.indexRetryDelays }),
        })

  function update(patch: Partial<SessionSnapshot>): void {
    if (disposed) return
    snapshot = { ...snapshot, ...patch }
    for (const listener of [...listeners]) listener()
  }

  function watch(target: VaultFS, status: 'first-run' | 'ready'): void {
    stopWatching = target.watch((paths) => {
      // Creating, importing and switching reload the vault themselves when they finish.
      const task = snapshot.task
      if (task === 'creating' || task === 'importing' || task === 'switching') return
      // [''] means the whole vault was replaced (an import in another tab): this handle is dead.
      // Before a vault exists, any change means another tab created or imported one.
      if (status === 'first-run' ? paths.length > 0 : paths.includes('')) void load()
    })
  }

  async function loadVaultDetails(vault: Vault, mine: number): Promise<void> {
    const [stored, persisted] = await Promise.all([
      platform.local.get<string>(lastExportKey(vault.info.vaultId)).catch(() => undefined),
      platform.storage.persisted().catch(() => false),
    ])
    if (mine !== generation) return
    const at = typeof stored === 'string' ? new Date(stored) : null
    update({
      lastExportAt: at === null || Number.isNaN(at.getTime()) ? null : at,
      ...(snapshot.persistence === 'asking'
        ? {}
        : { persistence: persisted ? 'granted' : 'not-granted' }),
    })
  }

  /** restoreVault + openVault. Never writes to the vault, whatever it finds. */
  async function load(): Promise<void> {
    const mine = ++generation
    let next: SessionState | undefined
    let nextFs: VaultFS | null = null
    try {
      nextFs = await platform.restoreVault()
    } catch (error) {
      next = { status: 'error', problem: restoreProblem(error, folders !== null) }
    }
    if (nextFs !== null) {
      try {
        next = stateOf(await openVault(nextFs))
      } catch (error) {
        next = { status: 'error', problem: restoreProblem(error, folders !== null) }
      }
    }
    // On a computer, no vault yet means no folder chosen yet: the first run asks for one.
    next ??=
      folders === null
        ? { status: 'error', problem: { kind: 'unavailable' } }
        : { status: 'first-run' }
    if (mine !== generation || disposed) return

    stopWatching?.()
    stopWatching = null
    // Kept for a vault that opened with a problem too, so it can still be exported as it is.
    fs = nextFs
    const sameVault =
      next.status === 'ready' &&
      snapshot.state.status === 'ready' &&
      snapshot.state.vault.info.vaultId === next.vault.info.vaultId
    // Every load opens the vault again (a fresh handle), so its index starts over too.
    if (next.status === 'ready') indexes?.open(next.vault)
    else indexes?.close()
    update({ state: next, ...(sameVault ? {} : { lastExportAt: null }) })
    if (next.status === 'ready') {
      watch(next.vault.fs, 'ready')
      await loadVaultDetails(next.vault, mine)
    } else if (next.status === 'first-run' && nextFs !== null) {
      watch(nextFs, 'first-run')
    }
  }

  function requestPersistence(): void {
    if (snapshot.persistence === 'granted' || snapshot.persistence === 'asking') return
    update({ persistence: 'asking' })
    platform.storage.requestPersist().then(
      (granted) => {
        update({ persistence: granted ? 'granted' : 'not-granted' })
      },
      () => {
        update({ persistence: 'not-granted' })
      },
    )
  }

  /** Remembers the date of a copy that reached the person (a download or the chosen folder). */
  async function rememberExport(vaultId: string, at: Date): Promise<void> {
    update({ lastExportAt: at })
    // The copy already exists; failing to remember its date is not a failed copy.
    await platform.local.set(lastExportKey(vaultId), at.toISOString()).catch(() => undefined)
  }

  async function runTask<T extends object>(
    task: SessionTask,
    work: () => Promise<ActionResult<T>>,
  ): Promise<ActionResult<T>> {
    if (snapshot.task !== null) return { ok: false, failure: { kind: 'busy' } }
    update({ task })
    try {
      return await work()
    } catch (error) {
      return { ok: false, failure: toFailure(error) }
    } finally {
      update({ task: null })
    }
  }

  /**
   * Stages a picked folder, lets `fill` write into it, then makes it the folder in use. Text the
   * editor holds is saved first; a folder that cannot take a vault is refused before anything.
   */
  function switchFolder(
    task: 'creating' | 'importing',
    folder: PickedVaultFolder,
    accepts: (contents: PickedVaultFolder['contents']) => boolean,
    fill: (staged: VaultFS) => Promise<unknown>,
  ): Promise<ActionResult> {
    if (folders === null) {
      return Promise.resolve({ ok: false, failure: { kind: 'folder', problem: 'unsupported' } })
    }
    if (!accepts(folder.contents)) {
      return Promise.resolve({ ok: false, failure: { kind: 'folder', problem: 'not-empty' } })
    }
    return runTask(task, async (): Promise<ActionResult> => {
      if (!(await pending.flush())) {
        return { ok: false, failure: { kind: 'folder', problem: 'unsaved' } }
      }
      const staged = await folders.stage(folder)
      try {
        await fill(staged.fs)
        await staged.commit()
      } catch (error) {
        await staged.discard().catch(() => undefined)
        throw error
      }
      await load()
      return { ok: true }
    })
  }

  /** The vaults kept on this device, managed through this session; see SessionVaults. */
  function createVaults(workspaces: Workspaces): SessionVaults {
    const local = platform.local
    const changes = new Set<() => void>()
    const changed = () => {
      for (const listener of [...changes]) listener()
    }
    /** After a change, whatever came of it: a failure can leave the vaults kept changed too. */
    async function reporting<T extends object>(
      work: () => Promise<ActionResult<T>>,
    ): Promise<ActionResult<T>> {
      try {
        return await work()
      } finally {
        changed()
      }
    }
    /** The vault this page has open (it may no longer be the active one); null when none. */
    const openFolder = () => (fs === null ? null : workspaces.folderOf(fs))
    const nameOf = async (vaultId: string | null): Promise<string | null> => {
      if (vaultId === null) return null
      const stored = await local.get<unknown>(vaultNameKey(vaultId)).catch(() => undefined)
      return typeof stored === 'string' && stored.trim() !== '' ? stored : null
    }
    const unsaved: ActionResult = { ok: false, failure: { kind: 'folder', problem: 'unsaved' } }

    const kept: KeptVaults = {
      async list() {
        const listed = await workspaces.list()
        const open = openFolder()
        return Promise.all(
          listed.map(async (vault) => ({
            ...vault,
            name: await nameOf(vault.vaultId),
            open: vault.id === open,
          })),
        )
      },

      subscribe(listener) {
        changes.add(listener)
        return () => {
          changes.delete(listener)
        }
      },

      switchTo: (id) =>
        reporting(() =>
          runTask('switching', async (): Promise<ActionResult> => {
            if (!(await pending.flush())) return unsaved
            // On a computer the app starts again from here; until it does, this page follows.
            await workspaces.switchTo(id)
            await load()
            return { ok: true }
          }),
        ),

      rename: (vaultId, name) =>
        reporting(async (): Promise<ActionResult> => {
          const wanted = name?.trim() ?? ''
          try {
            if (wanted === '') await local.delete(vaultNameKey(vaultId))
            else await local.set(vaultNameKey(vaultId), wanted)
            return { ok: true }
          } catch (error) {
            return { ok: false, failure: toFailure(error) }
          }
        }),

      // A vault of this browser goes for good, and what this device kept of it goes with it. A
      // folder of a computer only leaves the list: it, and what this device keeps of it (its name,
      // the date of its last copy), are there again when it is kept again.
      forget: (id) =>
        reporting(async (): Promise<ActionResult> => {
          if (id === openFolder()) {
            return { ok: false, failure: { kind: 'vaults', refusal: 'active', folder: id } }
          }
          try {
            const gone =
              workspaces.kind === 'storage'
                ? ((await workspaces.list()).find((vault) => vault.id === id)?.vaultId ?? null)
                : null
            await workspaces.forget(id)
            // A failure here leaves only leftovers.
            if (gone !== null) {
              await Promise.all([
                local.delete(vaultNameKey(gone)),
                local.delete(lastExportKey(gone)),
              ]).catch(() => undefined)
            }
            return { ok: true }
          } catch (error) {
            return { ok: false, failure: toFailure(error) }
          }
        }),
    }

    if (workspaces.kind === 'folders') {
      return {
        ...kept,
        kind: 'folders',
        keep: (folder) =>
          reporting(async (): Promise<ActionResult<{ id: string }>> => {
            if (!isUsableFolder(folder.contents)) {
              return { ok: false, failure: { kind: 'folder', problem: 'not-empty' } }
            }
            try {
              const added = await workspaces.keepFolder(folder)
              return { ok: true, id: added.id }
            } catch (error) {
              if (isVaultFsError(error, 'exists')) {
                return { ok: false, failure: { kind: 'folder', problem: 'not-empty' } }
              }
              return { ok: false, failure: toFailure(error) }
            }
          }),
      }
    }

    return {
      ...kept,
      kind: 'storage',

      create: (name) =>
        reporting(() =>
          runTask('creating', async (): Promise<ActionResult<{ id: string; named: boolean }>> => {
            // Saved before anything is made: a vault is never created only to be refused.
            if (!(await pending.flush())) return unsaved
            const made = await workspaces.create()
            const wanted = name?.trim() ?? ''
            // Kept before the vault opens, so it shows by its name from its first frame.
            const vaultId = made.vaultId
            const named =
              wanted === '' ||
              (vaultId !== null &&
                (await local.set(vaultNameKey(vaultId), wanted).then(
                  () => true,
                  () => false,
                )))
            await workspaces.switchTo(made.id)
            await load()
            return { ok: true, id: made.id, named }
          }),
        ),

      importAsNew: (zip) =>
        reporting(() =>
          runTask('importing', async (): Promise<ActionResult> => {
            if (!(await pending.flush())) return unsaved
            await addVault(workspaces, zip)
            await load()
            requestPersistence()
            return { ok: true }
          }),
        ),

      exportKept: (id) =>
        runTask('exporting', async (): Promise<ActionResult<{ fileName: string; at: Date }>> => {
          const state = snapshot.state
          const here = id === openFolder() ? fs : null
          const source = here ?? (await workspaces.open(id))
          const bytes = await exportVault(source)
          const at = now()
          const fileName = exportFileName(at)
          options.save(bytes, fileName)
          if (here !== null && state.status === 'ready') {
            await rememberExport(state.vault.info.vaultId, at)
          } else {
            const vault = (await workspaces.list().catch(() => [])).find((one) => one.id === id)
            if (vault?.vaultId != null) {
              await local.set(lastExportKey(vault.vaultId), at.toISOString()).catch(() => undefined)
            }
          }
          return { ok: true, fileName, at }
        }),
    }
  }
  // Where the platform keeps several vaults: the browser's own storage, or a computer's folders.
  const workspaces = platform.workspaces
  const vaults = workspaces === null ? null : createVaults(workspaces)

  return {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    async open() {
      indexes?.close()
      update({ state: { status: 'loading' } })
      await load()
    },

    create() {
      return runTask('creating', async (): Promise<ActionResult> => {
        const target = fs
        if (snapshot.state.status !== 'first-run' || target === null) {
          return { ok: false, failure: { kind: 'not-ready' } }
        }
        try {
          await createVault(target, now())
        } catch (error) {
          // Another tab created it a moment ago: open that one.
          if (!isVaultFsError(error, 'exists')) throw error
        }
        await load()
        requestPersistence()
        return { ok: true }
      })
    },

    vaultFolders: () => folders,

    vaults: () => vaults,

    useFolder: (folder) =>
      switchFolder('creating', folder, isUsableFolder, async (staged) => {
        if (folder.contents === 'empty') await createVault(staged, now())
      }),

    importArchiveToFolder: (folder, zip) =>
      switchFolder(
        'importing',
        folder,
        (contents) => contents === 'empty',
        (staged) => importVault(staged, zip),
      ),

    async inspect(zip) {
      try {
        return { ok: true, report: await inspectArchive(zip) }
      } catch (error) {
        return { ok: false, failure: toFailure(error) }
      }
    },

    importArchive(zip) {
      return runTask('importing', async (): Promise<ActionResult> => {
        await replaceVault(platform, zip)
        await load()
        requestPersistence()
        return { ok: true }
      })
    },

    exportArchive() {
      return runTask(
        'exporting',
        async (): Promise<ActionResult<{ fileName: string; at: Date }>> => {
          const state = snapshot.state
          const source = fs
          // A damaged vault can be exported as it is, to repair it or keep it before replacing it.
          if (source === null || (state.status !== 'ready' && state.status !== 'error')) {
            return { ok: false, failure: { kind: 'not-ready' } }
          }
          const bytes = await exportVault(source)
          const at = now()
          const fileName = exportFileName(at)
          options.save(bytes, fileName)
          if (state.status === 'ready') await rememberExport(state.vault.info.vaultId, at)
          return { ok: true, fileName, at }
        },
      )
    },

    copyArchive(vaultId, write) {
      return runTask('copying', async (): Promise<ActionResult<{ at: Date }>> => {
        const state = snapshot.state
        const source = fs
        if (source === null || state.status !== 'ready' || state.vault.info.vaultId !== vaultId) {
          return { ok: false, failure: { kind: 'not-ready' } }
        }
        const bytes = await exportVault(source)
        const at = now()
        await write(bytes, at)
        // Still the same vault: an import meanwhile waits for this task.
        await rememberExport(state.vault.info.vaultId, at)
        return { ok: true, at }
      })
    },

    requestPersistence,

    canExport: () =>
      fs !== null && (snapshot.state.status === 'ready' || snapshot.state.status === 'error'),

    vaultFs: () => (snapshot.state.status === 'ready' ? fs : null),

    mounts: () => mounts,

    // The owner opens an index only for a ready vault and closes it when the vault goes.
    index: () => indexes?.current() ?? null,

    subscribeIndex: (listener) => indexes?.subscribe(listener) ?? (() => undefined),

    recovery: () =>
      snapshot.state.status === 'ready'
        ? platform.recovery(snapshot.state.vault.info.vaultId)
        : null,

    registerPendingWrite: (path, flush) => pending.register(path, flush),

    flushPending: (path) => pending.flush(path),

    dispose() {
      disposed = true
      generation++
      stopWatching?.()
      stopWatching = null
      indexes?.close()
      listeners.clear()
    },
  }
}
