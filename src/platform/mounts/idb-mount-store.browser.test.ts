import { ulid } from 'ulid'
import { afterEach, describe, expect, it } from 'vitest'
import { mountInput, mountStoreContract } from '@/platform/testing/mount-store-contract'
import { isVaultFsError } from '@/platform/types'
import { createIndexedDbMountStore, type IndexedDbMountStore } from './idb-mount-store'

const opened: IndexedDbMountStore[] = []
const databases: string[] = []

function freshDatabase(): string {
  const name = `test-mounts-${ulid()}`
  databases.push(name)
  return name
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => {
      resolve()
    }
    request.onerror = () => {
      reject(request.error ?? new Error('deleteDatabase failed'))
    }
    request.onblocked = () => {
      resolve()
    }
  })
}

afterEach(async () => {
  for (const store of opened.splice(0)) store.close()
  await Promise.all(databases.splice(0).map(deleteDatabase))
})

mountStoreContract('IndexedDB', (limits) => {
  const databaseName = freshDatabase()
  return Promise.resolve({
    open: () => {
      const store = createIndexedDbMountStore({ databaseName, limits })
      opened.push(store)
      return store
    },
  })
})

describe('IndexedDB mount store', () => {
  it('keeps the mounts after the store is closed and opened again', async () => {
    const databaseName = freshDatabase()
    const first = createIndexedDbMountStore({ databaseName })
    await first.put(mountInput('m1', 'turma', { 'courses/course.md': 'fica' }))
    first.close()

    const again = createIndexedDbMountStore({ databaseName })
    opened.push(again)
    const file = await again.readFile('m1', 'courses/course.md')
    expect(file && new TextDecoder().decode(file.bytes)).toBe('fica')
  })

  it('fails as unavailable where the browser keeps no IndexedDB', async () => {
    const store = createIndexedDbMountStore({ databaseName: freshDatabase(), indexedDB: undefined })

    const error = await store.list().then(
      () => null,
      (reason: unknown) => reason,
    )
    expect(isVaultFsError(error, 'unavailable')).toBe(true)
  })

  it('is named study-dom-mounts by default', () => {
    const store = createIndexedDbMountStore()
    opened.push(store)
    expect(store.databaseName).toBe('study-dom-mounts')
  })
})
