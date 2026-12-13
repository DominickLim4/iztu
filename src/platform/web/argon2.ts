// Turning a password into a key with Argon2id, in the browser (and in the desktop app's window).
// Every derivation runs in a worker of its own (argon2.worker.ts), terminated as soon as it
// answers or is cancelled: the WebAssembly memory of a derivation (up to several times `m`) never
// shrinks, and the password's traces inside it go with the worker. The page keeps no copy of the
// password: its bytes travel in a buffer of their own, transferred, and the array the caller
// passed is zeroed. Nothing here logs. hash-wasm only ever loads inside the worker.

import type { PasswordKeyParams } from '@/platform/types'
import type { Argon2Reply, Argon2Request } from './argon2-derive'

export interface DerivePasswordKeyOptions {
  /** Cancels the derivation: the worker is terminated and the promise rejects with the reason. */
  signal?: AbortSignal
}

function named(name: string, message: string): Error {
  const error = new Error(message)
  error.name = name
  return error
}

/**
 * The Argon2id key of `password` under `params`. Takes the password over: once this returns, the
 * array passed holds only zeros. Rejects with the derivation's error as the engine named it (a
 * memory the device refuses is a RangeError), or with the signal's reason when cancelled.
 */
export function derivePasswordKey(
  password: Uint8Array,
  params: PasswordKeyParams,
  { signal }: DerivePasswordKeyOptions = {},
): Promise<Uint8Array> {
  const sent = new Uint8Array(password)
  password.fill(0)
  return new Promise<Uint8Array>((resolve, reject) => {
    const fail = (error: unknown) => {
      reject(error instanceof Error ? error : new Error(String(error)))
      // Once transferred the buffer is detached (length 0) and filling it would throw.
      if (sent.length > 0) sent.fill(0)
    }
    if (signal?.aborted === true) {
      fail(signal.reason)
      return
    }
    if (typeof Worker === 'undefined') {
      fail(new Error('Worker ausente'))
      return
    }
    let worker: Worker
    try {
      worker = new Worker(new URL('./argon2.worker.ts', import.meta.url), {
        type: 'module',
        name: 'study-dom-argon2',
      })
    } catch (error) {
      fail(error)
      return
    }
    const onAbort = () => {
      finish()
      fail(signal?.reason)
    }
    const finish = () => {
      worker.terminate()
      signal?.removeEventListener('abort', onAbort)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    worker.onmessage = (event: MessageEvent<Argon2Reply>) => {
      finish()
      const reply = event.data
      if (!reply.ok) {
        fail(named(reply.name, reply.message))
      } else if (reply.key instanceof Uint8Array && reply.key.length === params.length) {
        resolve(reply.key)
      } else {
        if (reply.key instanceof Uint8Array) reply.key.fill(0)
        fail(new Error('o worker devolveu uma chave do tamanho errado'))
      }
    }
    worker.onerror = (event) => {
      event.preventDefault()
      finish()
      fail(new Error(`o worker falhou: ${event.message || 'sem mensagem'}`))
    }
    worker.onmessageerror = () => {
      finish()
      fail(new Error('a resposta do worker não pôde ser lida'))
    }
    const request: Argon2Request = {
      password: sent,
      salt: new Uint8Array(params.salt),
      m: params.m,
      t: params.t,
      p: params.p,
      length: params.length,
    }
    try {
      // Transferred: after this the page's buffer is empty (detached).
      worker.postMessage(request, [sent.buffer])
    } catch (error) {
      finish()
      fail(error)
    }
  })
}
