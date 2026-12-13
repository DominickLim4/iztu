import { describe, expect, it } from 'vitest'
import { derivePasswordKey } from './argon2'

// The page side of the Argon2id derivation, where no worker can start (Node): it still never keeps
// the password, and a cancelled derivation rejects with the reason given. The derivation itself
// runs in a real engine in argon2.browser.test.ts.

const params = { salt: new Uint8Array(16).fill(3), m: 64, t: 1, p: 1, length: 32 }

describe('derivePasswordKey without a worker', () => {
  it('rejects, described, and leaves the password passed zeroed', async () => {
    const password = new TextEncoder().encode('senha')
    await expect(derivePasswordKey(password, params)).rejects.toThrow('Worker ausente')
    expect(password.every((byte) => byte === 0)).toBe(true)
  })

  it('rejects with the reason of a signal already aborted, before anything starts', async () => {
    const controller = new AbortController()
    const reason = new Error('cancelado')
    controller.abort(reason)
    const password = new TextEncoder().encode('senha')
    await expect(derivePasswordKey(password, params, { signal: controller.signal })).rejects.toBe(
      reason,
    )
    expect(password.every((byte) => byte === 0)).toBe(true)
  })
})
