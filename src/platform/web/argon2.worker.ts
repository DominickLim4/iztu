// Dedicated worker of the Argon2id derivation (src/platform/web/argon2.ts): receives one request
// (the password's buffer transferred, not copied), answers once with the key (its buffer
// transferred back) or the failure described, and is terminated by the page. A worker per
// derivation: WebAssembly memory never shrinks, and the password's traces go with the worker.
// Nothing is logged here.
import { deriveArgon2id, type Argon2Reply } from './argon2-derive'

interface Scope {
  postMessage(message: Argon2Reply, transfer: Transferable[]): void
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void
}

const scope = globalThis as unknown as Scope

scope.addEventListener('message', (event) => {
  void deriveArgon2id(event.data).then((reply) => {
    scope.postMessage(reply, reply.ok ? [reply.key.buffer] : [])
  })
})
