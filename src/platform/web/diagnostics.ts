// The device diagnostics of Configurações › Sobre: what this browser offers the app, measured on
// the device itself (a tablet, a phone, the installed app) for the plans that only real hardware
// answers: persistent storage, the origin private file system, IndexedDB, the WebCrypto
// primitives an account would use, a key that must survive a restart, the CPU's speed, the time
// and memory of Argon2id (the account's password) and the service worker.
//
// Rules: no network call, nothing in the vault. Everything kept lives under one name of its own,
// outside the app's namespace folder: an IndexedDB database (the test key) and a folder at the
// root of the origin private file system that the OPFS measure deletes itself. Every measure has a
// deadline and never rejects: a failure comes back described. Loaded on demand, never in the
// first page.

import type {
  DeviceDiagnostics,
  DiagnosticId,
  DiagnosticResult,
  DiagnosticValue,
  PasswordKeyParams,
} from '@/platform/types'
import { derivePasswordKey, type DerivePasswordKeyOptions } from './argon2'
import type { SyncProbeReply, SyncProbeRequest } from './diagnostics-probe'

/** The database and the folder the measures keep, both under this name. */
export const DIAGNOSTICS_NAME = 'study-dom-diagnostics'

/** The parts of navigator.storage the measures call. */
export type DiagnosticsStorage = Partial<
  Pick<StorageManager, 'persisted' | 'persist' | 'estimate' | 'getDirectory'>
>

/** The derivation the Argon2id measure times; tests give one of their own. */
export type PasswordKeyDerivation = (
  password: Uint8Array,
  params: PasswordKeyParams,
  options?: DerivePasswordKeyOptions,
) => Promise<Uint8Array>

/** One set of Argon2id costs to time: `m` in KiB. `name` prefixes its facts (aFirstMs, aMs, …). */
export interface Argon2Set {
  name: string
  m: number
  t: number
  p: number
}

/**
 * The sets the device is measured with (RFC 9106 §4 and the OWASP minimum): A, the floor the account
 * never goes under; B, the centre; C, whether 256 MiB can be had on a phone at all.
 */
export const ARGON2_SETS: readonly Argon2Set[] = [
  { name: 'a', m: 19_456, t: 2, p: 1 },
  { name: 'b', m: 65_536, t: 3, p: 4 },
  { name: 'c', m: 262_144, t: 2, p: 4 },
]

export interface DiagnosticsOptions {
  /** Defaults to navigator.storage; undefined: the browser has none. */
  storage?: DiagnosticsStorage | undefined
  /** Defaults to the global indexedDB; undefined: the browser has none. */
  indexedDB?: IDBFactory | undefined
  /** The database and folder name; tests use one of their own. */
  name?: string
  /** Milliseconds per measure, over the defaults. */
  deadlines?: Partial<Record<DiagnosticId, number>>
  /** The Argon2id measure: smaller sets, a shorter deadline per call, a derivation of its own. */
  argon2?: {
    sets?: readonly Argon2Set[]
    /** Milliseconds per derivation; a call past it is cancelled and its set described as failed. */
    callDeadline?: number
    derive?: PasswordKeyDerivation
  }
}

const DEADLINES: Record<DiagnosticId, number> = {
  env: 2_000,
  'storage.persisted': 5_000,
  // Chrome answers without asking; Firefox asks the person and waits for them.
  'storage.persist': 10_000,
  'storage.estimate': 5_000,
  opfs: 20_000,
  idb: 5_000,
  'crypto.primitives': 15_000,
  'crypto.key-kept': 10_000,
  pbkdf2: 60_000,
  // Twelve derivations, up to 256 MiB each: seconds apiece on a phone.
  argon2: 300_000,
  sw: 5_000,
}

const CLEAR_DEADLINE = 10_000
/** The sync access handle's part of the OPFS measure, inside its own worker. */
const SYNC_PROBE_DEADLINE = 8_000
const PROBE_BYTES = 1024 * 1024
const PBKDF2_COUNTS = [100_000, 600_000] as const
const PBKDF2_RUNS = 3
/** Timed runs per Argon2id set, after the first call (timed apart). */
const ARGON2_RUNS = 3
/** One Argon2id derivation; a set at 256 MiB can take seconds on a phone. */
const ARGON2_CALL_DEADLINE = 60_000
const ARGON2_SALT_BYTES = 16
const ARGON2_KEY_BYTES = 32
const KEY_RECORD = 'device-key'
const PROBE_RECORD = 'probe'
/** The only thing the test key ever encrypts. */
const TEST_TEXT = 'study-dom: texto de teste do diagnóstico'

class DeadlineError extends Error {
  constructor(ms: number) {
    super(`prazo de ${String(ms)} ms esgotado`)
    this.name = 'DeadlineError'
  }
}

/** A failure the measure found itself (a value read back different, a key that does not decrypt). */
class MeasureError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MeasureError'
  }
}

/** Name and message, never a stack; long messages cut. */
export function describeError(error: unknown): string {
  if (error instanceof DeadlineError || error instanceof MeasureError) return error.message
  const named =
    error instanceof Error || error instanceof DOMException
      ? `${error.name}: ${error.message}`
      : String(error)
  return named.length > 200 ? `${named.slice(0, 199)}…` : named
}

/** `promise`, or DeadlineError at `ms`; `controller`, when given, is aborted with that error. */
function withDeadline<T>(
  promise: Promise<T>,
  ms: number,
  controller?: AbortController,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new DeadlineError(ms)
      controller?.abort(error)
      reject(error)
    }, ms)
  })
  return Promise.race([promise, deadline]).finally(() => {
    clearTimeout(timer)
  })
}

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now())
const elapsed = (since: number) => Math.round(now() - since)

type Facts = Record<string, DiagnosticValue>

/**
 * Runs `body` within `ms`; whatever it throws, or the deadline, becomes the described error. At
 * the deadline `body`'s signal is aborted, for a body with work to cancel (a worker to end).
 */
async function measure(
  id: DiagnosticId,
  ms: number,
  body: (facts: Facts, signal: AbortSignal) => Promise<void>,
): Promise<DiagnosticResult> {
  const facts: Facts = {}
  const started = now()
  const controller = new AbortController()
  try {
    // Started inside the promise chain, so a body that throws before its first await is caught.
    await withDeadline(
      Promise.resolve().then(() => body(facts, controller.signal)),
      ms,
      controller,
    )
    return { id, ok: true, value: { ...facts }, ms: elapsed(started) }
  } catch (error) {
    return {
      id,
      ok: false,
      error: describeError(error),
      value: { ...facts },
      ms: elapsed(started),
    }
  }
}

/** true when `run` works, else its error described: one fact per capability. */
async function capability(run: () => Promise<unknown>): Promise<true | string> {
  try {
    await run()
    return true
  } catch (error) {
    return describeError(error)
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false
  return true
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length)
  // getRandomValues fills at most 65 536 bytes per call.
  for (let offset = 0; offset < length; offset += 65_536) {
    crypto.getRandomValues(bytes.subarray(offset, Math.min(offset + 65_536, length)))
  }
  return bytes
}

function isMissing(error: unknown): boolean {
  return (error instanceof DOMException || error instanceof Error) && error.name === 'NotFoundError'
}

// ---- IndexedDB, by hand: the measure is of IndexedDB itself -----------------------------------

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result)
    }
    req.onerror = () => {
      reject(req.error ?? new Error('IndexedDB request failed'))
    }
  })
}

function openDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = factory.open(name, 1)
    open.onupgradeneeded = () => {
      const db = open.result
      if (!db.objectStoreNames.contains('records')) db.createObjectStore('records')
    }
    open.onsuccess = () => {
      const db = open.result
      // Another page deleting the database (Apagar dados do diagnóstico) is never blocked by us.
      db.onversionchange = () => {
        db.close()
      }
      resolve(db)
    }
    open.onerror = () => {
      reject(open.error ?? new Error('IndexedDB open failed'))
    }
    open.onblocked = () => {
      reject(new MeasureError('IndexedDB: a abertura foi bloqueada por outra aba'))
    }
  })
}

async function readRecord(db: IDBDatabase, key: string): Promise<unknown> {
  return request(db.transaction('records', 'readonly').objectStore('records').get(key))
}

async function writeRecord(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  const transaction = db.transaction('records', 'readwrite')
  transaction.objectStore('records').put(value, key)
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => {
      resolve()
    }
    transaction.onerror = () => {
      reject(transaction.error ?? new Error('IndexedDB write failed'))
    }
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('IndexedDB write aborted'))
    }
  })
}

function deleteDatabase(factory: IDBFactory, name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const deletion = factory.deleteDatabase(name)
    deletion.onsuccess = () => {
      resolve()
    }
    deletion.onerror = () => {
      reject(deletion.error ?? new Error('IndexedDB delete failed'))
    }
    // Blocked: a connection still open elsewhere; the deletion goes on once it closes (ours close
    // on versionchange), and the deadline of clear() bounds the wait.
  })
}

interface StoredKey {
  key: CryptoKey
  createdAt: number
  iv: Uint8Array
  sealed: ArrayBuffer
}

function isStoredKey(value: unknown): value is StoredKey {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<StoredKey>
  return (
    typeof CryptoKey !== 'undefined' &&
    record.key instanceof CryptoKey &&
    typeof record.createdAt === 'number' &&
    record.iv instanceof Uint8Array &&
    record.sealed instanceof ArrayBuffer
  )
}

// ---- the sync access handle, in a worker of its own --------------------------------------------

function syncProbe(folder: string, file: string): Promise<SyncProbeReply> {
  if (typeof Worker === 'undefined') {
    return Promise.resolve({ ok: false, error: 'Worker ausente' })
  }
  let worker: Worker
  try {
    worker = new Worker(new URL('./diagnostics-probe.worker.ts', import.meta.url), {
      type: 'module',
      name: 'study-dom-diagnostics',
    })
  } catch (error) {
    return Promise.resolve({ ok: false, error: describeError(error) })
  }
  const reply = new Promise<SyncProbeReply>((resolve) => {
    worker.onmessage = (event: MessageEvent<SyncProbeReply>) => {
      resolve(event.data)
    }
    worker.onerror = (event) => {
      event.preventDefault()
      resolve({ ok: false, error: `o worker falhou: ${event.message || 'sem mensagem'}` })
    }
  })
  const message: SyncProbeRequest = { folder, file, bytes: PROBE_BYTES }
  worker.postMessage(message)
  return withDeadline(reply, SYNC_PROBE_DEADLINE)
    .catch((error: unknown) => ({ ok: false, error: describeError(error) }) as const)
    .finally(() => {
      worker.terminate()
    })
}

// ---- the measures -----------------------------------------------------------------------------

export function createDeviceDiagnostics(options: DiagnosticsOptions = {}): DeviceDiagnostics {
  const global = globalThis as {
    navigator?: Navigator & {
      userAgentData?: {
        brands?: { brand: string; version: string }[]
        mobile?: boolean
        platform?: string
      }
    }
    indexedDB?: IDBFactory
    matchMedia?: (query: string) => MediaQueryList
    innerWidth?: number
    innerHeight?: number
    devicePixelRatio?: number
    isSecureContext?: boolean
  }
  const storage = 'storage' in options ? options.storage : global.navigator?.storage
  const idb = 'indexedDB' in options ? options.indexedDB : global.indexedDB
  const name = options.name ?? DIAGNOSTICS_NAME
  const deadline = (id: DiagnosticId) => options.deadlines?.[id] ?? DEADLINES[id]

  const needStorage = (): DiagnosticsStorage => {
    if (storage === undefined) throw new MeasureError('navigator.storage ausente')
    return storage
  }
  const needIdb = (): IDBFactory => {
    if (idb === undefined) throw new MeasureError('IndexedDB ausente')
    return idb
  }
  const media = (query: string): boolean | null =>
    typeof global.matchMedia === 'function' ? global.matchMedia(query).matches : null

  const argon2Sets = options.argon2?.sets ?? ARGON2_SETS
  const argon2CallDeadline = options.argon2?.callDeadline ?? ARGON2_CALL_DEADLINE
  const derive = options.argon2?.derive ?? derivePasswordKey

  /** One derivation's time, cut at its own deadline (the worker ended), or at the measure's. */
  async function timedDerivation(set: Argon2Set, salt: Uint8Array, signal: AbortSignal) {
    if (signal.aborted) throw signal.reason
    const call = new AbortController()
    const onAbort = () => {
      call.abort(signal.reason)
    }
    signal.addEventListener('abort', onAbort, { once: true })
    const started = now()
    try {
      const key = await withDeadline(
        derive(
          new TextEncoder().encode(TEST_TEXT),
          { salt, m: set.m, t: set.t, p: set.p, length: ARGON2_KEY_BYTES },
          { signal: call.signal },
        ),
        argon2CallDeadline,
        call,
      )
      // The key of a fixed test password: nothing to keep.
      key.fill(0)
      return now() - started
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
  }

  const bodies: Record<DiagnosticId, (facts: Facts, signal: AbortSignal) => Promise<void>> = {
    env: async (facts) => {
      const navigator = global.navigator
      const data = navigator?.userAgentData
      facts['appVersion'] = __APP_VERSION__
      facts['userAgent'] = navigator?.userAgent ?? null
      facts['brands'] =
        data?.brands === undefined
          ? null
          : data.brands.map(({ brand, version }) => `${brand}/${version}`).join(', ')
      facts['mobile'] = data?.mobile ?? null
      facts['platform'] = data?.platform ?? null
      facts['standalone'] = media('(display-mode: standalone)')
      facts['window'] =
        global.innerWidth === undefined || global.innerHeight === undefined
          ? null
          : `${String(global.innerWidth)}x${String(global.innerHeight)}`
      facts['dpr'] = global.devicePixelRatio ?? null
      facts['pointerCoarse'] = media('(pointer: coarse)')
      facts['hoverNone'] = media('(hover: none)')
      facts['reducedMotion'] = media('(prefers-reduced-motion: reduce)')
      facts['secureContext'] = global.isSecureContext ?? null
      await Promise.resolve()
    },

    'storage.persisted': async (facts) => {
      const { persisted } = needStorage()
      if (persisted === undefined) throw new MeasureError('navigator.storage.persisted ausente')
      facts['persisted'] = await persisted.call(storage)
    },

    'storage.persist': async (facts) => {
      const { persist } = needStorage()
      if (persist === undefined) throw new MeasureError('navigator.storage.persist ausente')
      facts['granted'] = await persist.call(storage)
    },

    'storage.estimate': async (facts) => {
      const { estimate } = needStorage()
      if (estimate === undefined) throw new MeasureError('navigator.storage.estimate ausente')
      const found = await estimate.call(storage)
      facts['usage'] = found.usage ?? null
      facts['quota'] = found.quota ?? null
    },

    opfs: async (facts) => {
      const { getDirectory } = needStorage()
      if (getDirectory === undefined) throw new MeasureError('getDirectory ausente')
      const root = await getDirectory.call(storage)
      const folder = await root.getDirectoryHandle(name, { create: true })
      try {
        const handle = await folder.getFileHandle('probe.bin', { create: true })
        facts['writable'] = typeof handle.createWritable === 'function'
        if (typeof handle.createWritable !== 'function') {
          throw new MeasureError('createWritable ausente: o app não consegue gravar aqui')
        }
        const bytes = randomBytes(PROBE_BYTES)
        let started = now()
        const writable = await handle.createWritable()
        await writable.write(bytes)
        await writable.close()
        facts['writeMs'] = elapsed(started)
        started = now()
        const read = new Uint8Array(await (await handle.getFile()).arrayBuffer())
        facts['readMs'] = elapsed(started)
        const same = sameBytes(bytes, read)
        facts['same'] = same
        const sync = await syncProbe(name, 'probe-sync.bin')
        facts['syncHandle'] = sync.ok ? true : sync.error
        facts['syncMs'] = sync.ok ? sync.ms : null
        if (!same) throw new MeasureError('o que foi relido não é o que foi gravado')
      } finally {
        await root.removeEntry(name, { recursive: true }).then(
          () => {
            facts['removed'] = true
          },
          (error: unknown) => {
            facts['removed'] = describeError(error)
          },
        )
      }
    },

    idb: async (facts) => {
      const db = await openDatabase(needIdb(), name)
      try {
        const written = { at: Date.now(), bytes: randomBytes(64) }
        await writeRecord(db, PROBE_RECORD, written)
        const read = (await readRecord(db, PROBE_RECORD)) as typeof written | undefined
        const same = read?.at === written.at && sameBytes(read.bytes, written.bytes)
        facts['same'] = same
        if (!same) throw new MeasureError('o registro relido não é o gravado')
      } finally {
        db.close()
      }
    },

    'crypto.primitives': async (facts) => {
      const subtle = globalThis.crypto.subtle as SubtleCrypto | undefined
      if (subtle === undefined) throw new MeasureError('crypto.subtle ausente (página sem HTTPS?)')
      const data = new TextEncoder().encode(TEST_TEXT)
      facts['ecdsaP256'] = await capability(async () => {
        const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
          'sign',
          'verify',
        ])
        const algorithm = { name: 'ECDSA', hash: 'SHA-256' }
        const signature = await subtle.sign(algorithm, pair.privateKey, data)
        if (!(await subtle.verify(algorithm, pair.publicKey, signature, data))) {
          throw new MeasureError('a assinatura não confere')
        }
      })
      facts['ecdhP256'] = await capability(async () => {
        const algorithm = { name: 'ECDH', namedCurve: 'P-256' }
        const a = await subtle.generateKey(algorithm, false, ['deriveBits'])
        const b = await subtle.generateKey(algorithm, false, ['deriveBits'])
        const ab = await subtle.deriveBits({ name: 'ECDH', public: b.publicKey }, a.privateKey, 256)
        const ba = await subtle.deriveBits({ name: 'ECDH', public: a.publicKey }, b.privateKey, 256)
        if (!sameBytes(new Uint8Array(ab), new Uint8Array(ba))) {
          throw new MeasureError('os dois lados derivaram segredos diferentes')
        }
      })
      facts['aesGcm256'] = await capability(async () => {
        const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
          'encrypt',
          'decrypt',
        ])
        const iv = randomBytes(12)
        const sealed = await subtle.encrypt({ name: 'AES-GCM', iv }, key, data)
        const opened = await subtle.decrypt({ name: 'AES-GCM', iv }, key, sealed)
        if (!sameBytes(new Uint8Array(opened), data)) throw new MeasureError('não decifrou')
      })
      facts['hkdfSha256'] = await capability(async () => {
        const base = await subtle.importKey('raw', randomBytes(32), 'HKDF', false, ['deriveKey'])
        await subtle.deriveKey(
          { name: 'HKDF', hash: 'SHA-256', salt: randomBytes(16), info: data },
          base,
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt'],
        )
      })
      facts['ed25519'] = await capability(() =>
        subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']),
      )
      facts['x25519'] = await capability(() =>
        subtle.generateKey({ name: 'X25519' }, false, ['deriveBits']),
      )
      const required = ['ecdsaP256', 'ecdhP256', 'aesGcm256', 'hkdfSha256'] as const
      const missing = required.filter((key) => facts[key] !== true)
      if (missing.length > 0) throw new MeasureError(`falhou: ${missing.join(', ')}`)
    },

    'crypto.key-kept': async (facts) => {
      const subtle = globalThis.crypto.subtle as SubtleCrypto | undefined
      if (subtle === undefined) throw new MeasureError('crypto.subtle ausente (página sem HTTPS?)')
      const db = await openDatabase(needIdb(), name)
      try {
        const stored = await readRecord(db, KEY_RECORD)
        let record: StoredKey
        if (stored === undefined) {
          const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
            'encrypt',
            'decrypt',
          ])
          const iv = randomBytes(12)
          const sealed = await subtle.encrypt(
            { name: 'AES-GCM', iv },
            key,
            new TextEncoder().encode(TEST_TEXT),
          )
          record = { key, createdAt: Date.now(), iv, sealed }
          await writeRecord(db, KEY_RECORD, record)
          facts['state'] = 'criada'
        } else if (isStoredKey(stored)) {
          record = stored
          facts['state'] = 'relida'
        } else {
          throw new MeasureError('o registro da chave existe, mas não é uma chave')
        }
        facts['createdAt'] = new Date(record.createdAt).toISOString()
        facts['extractable'] = record.key.extractable
        const exportRefused = await subtle.exportKey('raw', record.key).then(
          () => false,
          () => true,
        )
        facts['exportRefused'] = exportRefused
        const opened = await subtle
          .decrypt({ name: 'AES-GCM', iv: new Uint8Array(record.iv) }, record.key, record.sealed)
          .then(
            (plain) => new TextDecoder().decode(plain) === TEST_TEXT,
            () => false,
          )
        facts['decrypted'] = opened
        if (!opened) throw new MeasureError('a chave guardada não decifrou o texto de teste')
        if (record.key.extractable || !exportRefused) {
          throw new MeasureError('a chave guardada pode ser exportada')
        }
      } finally {
        db.close()
      }
    },

    pbkdf2: async (facts) => {
      const subtle = globalThis.crypto.subtle as SubtleCrypto | undefined
      if (subtle === undefined) throw new MeasureError('crypto.subtle ausente (página sem HTTPS?)')
      const password = await subtle.importKey(
        'raw',
        new TextEncoder().encode(TEST_TEXT),
        'PBKDF2',
        false,
        ['deriveBits'],
      )
      const salt = randomBytes(16)
      facts['runs'] = PBKDF2_RUNS
      for (const iterations of PBKDF2_COUNTS) {
        const times: number[] = []
        for (let run = 0; run < PBKDF2_RUNS; run++) {
          const started = now()
          await subtle.deriveBits(
            { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
            password,
            256,
          )
          times.push(now() - started)
        }
        facts[`it${String(iterations)}Ms`] = Math.round(median(times))
      }
    },

    argon2: async (facts, signal) => {
      // Chromium's rough figure in GB (0.25 to 8); Safari and Firefox say nothing.
      const deviceMemory = (global.navigator as { deviceMemory?: unknown } | undefined)
        ?.deviceMemory
      facts['deviceMemory'] = typeof deviceMemory === 'number' ? deviceMemory : null
      facts['runs'] = ARGON2_RUNS
      const failed: string[] = []
      for (const set of argon2Sets) {
        facts[set.name] = `m=${String(set.m)} t=${String(set.t)} p=${String(set.p)}`
        const salt = randomBytes(ARGON2_SALT_BYTES)
        try {
          // The first call apart: the worker's script, compiling the WebAssembly, the first
          // allocation. Every call has a fresh worker, as the account's derivation will.
          facts[`${set.name}FirstMs`] = Math.round(await timedDerivation(set, salt, signal))
          const times: number[] = []
          for (let run = 0; run < ARGON2_RUNS; run++) {
            times.push(await timedDerivation(set, salt, signal))
          }
          facts[`${set.name}Ms`] = Math.round(median(times))
        } catch (error) {
          // The measure's own deadline ends it all; any other failure is this set's alone.
          if (signal.aborted) throw error
          facts[`${set.name}Error`] = describeError(error)
          failed.push(set.name)
        }
      }
      const floor = argon2Sets[0]
      if (floor !== undefined && failed.includes(floor.name)) {
        throw new MeasureError(
          `o conjunto ${floor.name} não rodou: ${String(facts[`${floor.name}Error`])}`,
        )
      }
    },

    sw: async (facts) => {
      // Absent in Node, in a page without HTTPS and in some webviews, whatever the types say.
      const container: ServiceWorkerContainer | undefined = global.navigator?.serviceWorker
      facts['supported'] = container !== undefined
      if (container === undefined) return
      facts['controlled'] = container.controller !== null
      const registration = await container.getRegistration()
      facts['registered'] = registration !== undefined
      facts['active'] = registration?.active?.state ?? null
      facts['waiting'] = (registration?.waiting ?? null) !== null
      facts['installing'] = (registration?.installing ?? null) !== null
    },
  }

  return {
    run: (id) => measure(id, deadline(id), bodies[id]),

    clear: async () => {
      try {
        await withDeadline(
          (async () => {
            if (idb !== undefined) await deleteDatabase(idb, name)
            if (storage?.getDirectory !== undefined) {
              const root = await storage.getDirectory()
              await root.removeEntry(name, { recursive: true }).catch((error: unknown) => {
                if (!isMissing(error)) throw error
              })
            }
          })(),
          CLEAR_DEADLINE,
        )
        return { ok: true }
      } catch (error) {
        return { ok: false, error: describeError(error) }
      }
    },
  }
}
