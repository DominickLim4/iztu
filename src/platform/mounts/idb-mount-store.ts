import { ChangeListeners } from '@/platform/change-listeners'
import { VaultFsError } from '@/platform/types'
import {
  checkMount,
  MOUNT_LIMITS,
  MountError,
  mountFolderKey,
  type MountLimits,
  type MountManifest,
} from '@/vault/mounts'
import type { MountStore } from './mount-store'

// The device's mounts in IndexedDB, in a database of their own:
//
//   mounts  id → { manifest }                 the current version of each mount
//   files   [id, storedAt, path] → bytes      the files of each version
//
// A mount is replaced in one transaction over both stores (new files, new manifest, old files
// removed), and every read takes the manifest and the files in one transaction too: IndexedDB
// runs transactions over the same stores one after the other, so a read sees one version whole.
// The name stays study-dom, like the other stores of the device.

const DEFAULT_DATABASE = 'study-dom-mounts'
const VERSION = 1
const MOUNTS = 'mounts'
const FILES = 'files'

interface MountRecord {
  id: string
  manifest: MountManifest
}

/** The database of the mounts of a namespace (tests use their own, as the index cache does). */
export function createMountStoreName(namespace?: string): string {
  return namespace === undefined ? DEFAULT_DATABASE : `${namespace}-mounts`
}

export interface IndexedDbMountStoreOptions {
  databaseName?: string
  limits?: MountLimits
  /** Defaults to the global indexedDB; undefined: the browser has none. */
  indexedDB?: IDBFactory | undefined
  now?: () => number
}

export interface IndexedDbMountStore extends MountStore {
  readonly databaseName: string
  /** Lets go of the database and stops hearing other tabs (tests, before deleting the database). */
  close(): void
}

function errorName(error: unknown): string {
  return error instanceof Error || error instanceof DOMException ? error.name : ''
}

function toStoreError(error: unknown): Error {
  if (error instanceof MountError || error instanceof VaultFsError) return error
  const name = errorName(error)
  if (name === 'QuotaExceededError') return new VaultFsError('quota', undefined, { cause: error })
  if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'NotAllowedError') {
    return new VaultFsError('unavailable', undefined, { detail: 'device storage', cause: error })
  }
  return new VaultFsError('io', undefined, { detail: 'mount storage', cause: error })
}

/** Every file key of one version of a mount, or of every version with `storedAt` undefined. */
function filesOf(id: string, storedAt?: number): IDBKeyRange {
  return storedAt === undefined
    ? IDBKeyRange.bound([id], [id, []])
    : IDBKeyRange.bound([id, storedAt], [id, storedAt, []])
}

function freeze(manifest: MountManifest): MountManifest {
  return Object.freeze({
    ...manifest,
    origin: Object.freeze({ ...manifest.origin }),
    files: Object.freeze(manifest.files.map((file) => Object.freeze({ ...file }))),
  })
}

/**
 * Runs `body` in one transaction and settles once the transaction has committed (its result) or
 * aborted (its error, or the one `body` set). `body` uses requests and their callbacks only, so
 * the transaction stays open until it is done.
 */
function transact<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  body: (tx: IDBTransaction, done: (value: T) => void, fail: (error: unknown) => void) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let result: { value: T } | undefined
    let failure: { error: unknown } | undefined
    const tx = db.transaction([MOUNTS, FILES], mode)
    tx.oncomplete = () => {
      if (failure !== undefined) reject(toStoreError(failure.error))
      else if (result !== undefined) resolve(result.value)
      else reject(new VaultFsError('io', undefined, { detail: 'mount storage: no answer' }))
    }
    tx.onabort = () => {
      reject(toStoreError(failure?.error ?? tx.error))
    }
    tx.onerror = (event) => {
      // Recorded; onabort follows and rejects.
      failure ??= { error: tx.error ?? (event.target as IDBRequest | null)?.error }
    }
    try {
      body(
        tx,
        (value) => {
          result = { value }
        },
        (error) => {
          failure = { error }
          tx.abort()
        },
      )
    } catch (error) {
      failure = { error }
      tx.abort()
    }
  })
}

function request<T>(
  req: IDBRequest<T>,
  then: (value: T) => void,
  fail: (error: unknown) => void,
): void {
  req.onsuccess = () => {
    try {
      then(req.result)
    } catch (error) {
      fail(error)
    }
  }
}

export function createIndexedDbMountStore(
  options: IndexedDbMountStoreOptions = {},
): IndexedDbMountStore {
  const databaseName = options.databaseName ?? DEFAULT_DATABASE
  const limits = options.limits ?? MOUNT_LIMITS
  const now = options.now ?? Date.now
  const factory = 'indexedDB' in options ? options.indexedDB : globalThis.indexedDB
  const listeners = new ChangeListeners()
  let channel: BroadcastChannel | null = null
  let opening: Promise<IDBDatabase> | null = null
  let closed = false

  function listen(): void {
    if (channel !== null || closed || typeof BroadcastChannel !== 'function') return
    channel = new BroadcastChannel(`${databaseName}:changes`)
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const ids = (event.data as { ids?: unknown } | null)?.ids
      if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) {
        listeners.emit(ids)
      }
    }
  }

  function changed(ids: string[]): void {
    listeners.emit(ids)
    listen()
    channel?.postMessage({ ids })
  }

  function database(): Promise<IDBDatabase> {
    if (closed) {
      return Promise.reject(new VaultFsError('unavailable', undefined, { detail: 'store closed' }))
    }
    if (opening !== null) return opening
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      if (factory === undefined) {
        reject(new VaultFsError('unavailable', undefined, { detail: 'no IndexedDB' }))
        return
      }
      let open: IDBOpenDBRequest
      try {
        open = factory.open(databaseName, VERSION)
      } catch (error) {
        reject(toStoreError(error))
        return
      }
      open.onupgradeneeded = () => {
        const db = open.result
        if (!db.objectStoreNames.contains(MOUNTS)) db.createObjectStore(MOUNTS, { keyPath: 'id' })
        if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES)
      }
      open.onsuccess = () => {
        const db = open.result
        // A newer version of the app wants the database: let go of it.
        db.onversionchange = () => {
          db.close()
          opening = null
        }
        resolve(db)
      }
      open.onerror = () => {
        reject(toStoreError(open.error))
      }
    })
    const pending = opening
    // A failed opening is tried again on the next call.
    pending.catch(() => {
      if (opening === pending) opening = null
    })
    return pending
  }

  async function run<T>(
    mode: IDBTransactionMode,
    body: (tx: IDBTransaction, done: (value: T) => void, fail: (error: unknown) => void) => void,
  ): Promise<T> {
    const db = await database()
    try {
      return await transact(db, mode, body)
    } catch (error) {
      throw toStoreError(error)
    }
  }

  return {
    databaseName,

    list: () =>
      run<MountManifest[]>('readonly', (tx, done, fail) => {
        request(
          tx.objectStore(MOUNTS).getAll() as IDBRequest<MountRecord[]>,
          (records) => {
            done(
              records
                .map((record) => freeze(record.manifest))
                .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
            )
          },
          fail,
        )
      }),

    read: (id) =>
      run<{ manifest: MountManifest; files: Map<string, Uint8Array> } | null>(
        'readonly',
        (tx, done, fail) => {
          request(
            tx.objectStore(MOUNTS).get(id) as IDBRequest<MountRecord | undefined>,
            (record) => {
              if (record === undefined) {
                done(null)
                return
              }
              const manifest = record.manifest
              const files = new Map<string, Uint8Array>()
              const cursor = tx.objectStore(FILES).openCursor(filesOf(id, manifest.storedAt))
              request(
                cursor,
                (at) => {
                  if (at === null) {
                    done({ manifest: freeze(manifest), files })
                    return
                  }
                  const key = at.key as [string, number, string]
                  files.set(key[2], new Uint8Array(at.value as ArrayBuffer))
                  at.continue()
                },
                fail,
              )
            },
            fail,
          )
        },
      ),

    readFile: (id, path) =>
      run<{ bytes: Uint8Array; storedAt: number } | null>('readonly', (tx, done, fail) => {
        request(
          tx.objectStore(MOUNTS).get(id) as IDBRequest<MountRecord | undefined>,
          (record) => {
            if (record === undefined) {
              done(null)
              return
            }
            const storedAt = record.manifest.storedAt
            request(
              tx.objectStore(FILES).get([id, storedAt, path]) as IDBRequest<
                ArrayBuffer | undefined
              >,
              (value) => {
                done(value === undefined ? null : { bytes: new Uint8Array(value), storedAt })
              },
              fail,
            )
          },
          fail,
        )
      }),

    async put(input) {
      // Checked before anything is touched: a refused mount keeps nothing.
      const checked = checkMount(input, limits)
      const key = mountFolderKey(checked.folder)
      const manifest = await run<MountManifest>('readwrite', (tx, done, fail) => {
        const mounts = tx.objectStore(MOUNTS)
        request(
          mounts.getAll() as IDBRequest<MountRecord[]>,
          (records) => {
            const taken = records.find(
              (record) =>
                record.id !== checked.id && mountFolderKey(record.manifest.folder) === key,
            )
            if (taken !== undefined) {
              fail(new MountError({ kind: 'folder-taken', folder: input.folder, by: taken.id }))
              return
            }
            const before = records.find((record) => record.id === checked.id)?.manifest.storedAt
            const storedAt = before === undefined ? now() : Math.max(now(), before + 1)
            const next: MountManifest = {
              id: checked.id,
              origin: checked.origin,
              publication: checked.publication,
              folder: checked.folder,
              storedAt,
              files: checked.files.map((file) => ({
                path: file.path,
                size: file.bytes.byteLength,
              })),
            }
            const files = tx.objectStore(FILES)
            if (before !== undefined) files.delete(filesOf(checked.id, before))
            for (const file of checked.files) {
              // An ArrayBuffer of its own: the stored bytes share nothing with the caller's.
              files.put(file.bytes.slice().buffer, [checked.id, storedAt, file.path])
            }
            mounts.put({ id: checked.id, manifest: next } satisfies MountRecord)
            done(next)
          },
          fail,
        )
      })
      changed([checked.id])
      return freeze(manifest)
    },

    async remove(id) {
      const removed = await run<boolean>('readwrite', (tx, done, fail) => {
        const mounts = tx.objectStore(MOUNTS)
        request(
          mounts.getKey(id),
          (found) => {
            if (found === undefined) {
              done(false)
              return
            }
            mounts.delete(id)
            tx.objectStore(FILES).delete(filesOf(id))
            done(true)
          },
          fail,
        )
      })
      if (removed) changed([id])
    },

    watch(onChange) {
      listen()
      return listeners.add(onChange)
    },

    close() {
      closed = true
      channel?.close()
      channel = null
      void opening?.then((db) => {
        db.close()
      })
      opening = null
    },
  }
}
