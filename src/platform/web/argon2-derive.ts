// The Argon2id derivation, as the Argon2id worker runs it (argon2.worker.ts): the request the page
// sends, checked; the key, or the failure described (name and message, never a stack, never the
// password). hash-wasm (WebAssembly embedded in its JavaScript) does the work. Only the worker
// imports this module with its values; the page imports its types alone, so hash-wasm never
// reaches the page (scripts/perf/budget.json forbids it in the first load).

import { argon2id } from 'hash-wasm'

/** What the page sends: the password and the costs. `m` in KiB, `length` in bytes of key. */
export interface Argon2Request {
  password: Uint8Array
  salt: Uint8Array
  m: number
  t: number
  p: number
  length: number
}

export type Argon2Reply =
  { ok: true; key: Uint8Array<ArrayBuffer> } | { ok: false; name: string; message: string }

// RFC 9106 §3.1 bounds, but the key: 4 bytes to 1 KiB, as hash-wasm and any use here need.
const MAX_32 = 2 ** 32 - 1
const MAX_LANES = 2 ** 24 - 1
const MAX_KEY = 1024
/** hash-wasm refuses shorter salts; RFC 9106 asks for 16 bytes. */
const MIN_SALT = 8

const integerIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

/** The request's problem in words, or null when it can run. */
function problemOf(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return 'o pedido não é um objeto'
  const request = value as Partial<Record<keyof Argon2Request, unknown>>
  if (!(request.password instanceof Uint8Array) || request.password.length === 0) {
    return 'a senha precisa de pelo menos 1 byte'
  }
  if (!(request.salt instanceof Uint8Array) || request.salt.length < MIN_SALT) {
    return `o sal precisa de pelo menos ${String(MIN_SALT)} bytes`
  }
  if (!integerIn(request.p, 1, MAX_LANES)) return 'p precisa ser um inteiro a partir de 1'
  if (!integerIn(request.t, 1, MAX_32)) return 't precisa ser um inteiro a partir de 1'
  if (!integerIn(request.m, 8 * request.p, MAX_32)) {
    return 'm precisa ser um inteiro de pelo menos 8 KiB por faixa (8 × p)'
  }
  if (!integerIn(request.length, 4, MAX_KEY)) {
    return `a chave precisa ter de 4 a ${String(MAX_KEY)} bytes`
  }
  return null
}

function described(error: unknown): { ok: false; name: string; message: string } {
  const name = error instanceof Error ? error.name : 'Error'
  const message = error instanceof Error ? error.message : String(error)
  return { ok: false, name, message: message.length > 200 ? `${message.slice(0, 199)}…` : message }
}

/**
 * Derives the key of `request`; never rejects. The password's bytes are zeroed once used, whether
 * the derivation worked or not (hash-wasm's own copies live in WebAssembly memory, which goes with
 * the worker).
 */
export async function deriveArgon2id(request: unknown): Promise<Argon2Reply> {
  const problem = problemOf(request)
  if (problem !== null) {
    if (typeof request === 'object' && request !== null) {
      const password = (request as { password?: unknown }).password
      if (password instanceof Uint8Array) password.fill(0)
    }
    return { ok: false, name: 'TypeError', message: problem }
  }
  const { password, salt, m, t, p, length } = request as Argon2Request
  try {
    const derived = await argon2id({
      password,
      salt,
      memorySize: m,
      iterations: t,
      parallelism: p,
      hashLength: length,
      outputType: 'binary',
    })
    // A copy of its own: the reply transfers its buffer, which must hold the key and nothing else.
    const key = new Uint8Array(derived)
    derived.fill(0)
    return { ok: true, key }
  } catch (error) {
    return described(error)
  } finally {
    password.fill(0)
  }
}
