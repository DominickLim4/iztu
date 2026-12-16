import { createStore, del, get, set, type UseStore } from 'idb-keyval'
import { VaultFsError, type LocalStore } from '@/platform/types'
import { localJournal, withWriteAhead } from './write-ahead'

function toLocalStoreError(error: unknown): VaultFsError {
  const name = error instanceof Error || error instanceof DOMException ? error.name : ''
  if (name === 'QuotaExceededError') return new VaultFsError('quota', undefined, { cause: error })
  if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'ReferenceError') {
    return new VaultFsError('unavailable', undefined, { detail: 'device storage', cause: error })
  }
  return new VaultFsError('io', undefined, { detail: 'device storage', cause: error })
}

/**
 * Device state in IndexedDB, in a database of its own so other stores can version theirs freely.
 * Each change is noted ahead in localStorage until IndexedDB has it (./write-ahead): one asked for
 * right before the page goes away is still there for the next page.
 */
export function createIndexedDbLocalStore(databaseName: string): LocalStore {
  return withWriteAhead(indexedDbStore(databaseName), localJournal(), `${databaseName}:pending:`)
}

function indexedDbStore(databaseName: string): LocalStore {
  let store: UseStore | undefined
  const useStore = () => (store ??= createStore(databaseName, 'values'))
  const guarded = async <T>(operation: () => Promise<T>): Promise<T> => {
    try {
      return await operation()
    } catch (error) {
      throw toLocalStoreError(error)
    }
  }
  return {
    get: <T>(key: string) => guarded(() => get<T>(key, useStore())),
    set: (key, value) => guarded(() => set(key, value, useStore())),
    delete: (key) => guarded(() => del(key, useStore())),
  }
}
