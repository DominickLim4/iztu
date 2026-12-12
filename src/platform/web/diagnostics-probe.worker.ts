// Dedicated worker of the device diagnostics: writes, flushes and reads back a file through a
// synchronous access handle (FileSystemSyncAccessHandle, worker-only), in the diagnostics' own
// folder, and answers once. The page deletes the folder afterwards.
import type { SyncProbeReply, SyncProbeRequest } from './diagnostics-probe'

interface SyncHandle {
  write(buffer: Uint8Array, options: { at: number }): number
  read(buffer: Uint8Array, options: { at: number }): number
  flush(): void
  close(): void
}

interface Scope {
  postMessage(message: SyncProbeReply): void
  addEventListener(type: 'message', listener: (event: MessageEvent<SyncProbeRequest>) => void): void
}

const scope = globalThis as unknown as Scope

function describe(error: unknown): string {
  const named =
    error instanceof Error || error instanceof DOMException
      ? `${error.name}: ${error.message}`
      : String(error)
  return named.length > 200 ? `${named.slice(0, 199)}…` : named
}

async function probe({ folder, file, bytes }: SyncProbeRequest): Promise<SyncProbeReply> {
  const root = await navigator.storage.getDirectory()
  const dir = await root.getDirectoryHandle(folder, { create: true })
  const handle = (await dir.getFileHandle(file, { create: true })) as FileSystemFileHandle & {
    createSyncAccessHandle?: () => Promise<SyncHandle>
  }
  if (typeof handle.createSyncAccessHandle !== 'function') {
    return { ok: false, error: 'createSyncAccessHandle ausente' }
  }
  const written = new Uint8Array(bytes)
  for (let offset = 0; offset < bytes; offset += 65_536) {
    crypto.getRandomValues(written.subarray(offset, Math.min(offset + 65_536, bytes)))
  }
  const started = performance.now()
  const access = await handle.createSyncAccessHandle()
  try {
    access.write(written, { at: 0 })
    access.flush()
    const read = new Uint8Array(bytes)
    access.read(read, { at: 0 })
    for (let index = 0; index < bytes; index++) {
      if (read[index] !== written[index]) {
        return { ok: false, error: 'o que foi relido não é o que foi gravado' }
      }
    }
  } finally {
    access.close()
  }
  return { ok: true, ms: Math.round(performance.now() - started) }
}

scope.addEventListener('message', (event) => {
  probe(event.data).then(
    (reply) => {
      scope.postMessage(reply)
    },
    (error: unknown) => {
      scope.postMessage({ ok: false, error: describe(error) })
    },
  )
})
