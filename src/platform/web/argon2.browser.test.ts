import { describe, expect, it } from 'vitest'
import { derivePasswordKey } from './argon2'

// The Argon2id derivation in a real engine, through its worker: the key is the one Node's own
// Argon2id gives (crypto.argon2Sync, Node 26, computed once and written here), the password passed
// is zeroed, a memory past what WebAssembly can hold comes back as the engine's RangeError, and a
// cancelled derivation rejects with the reason given.

const salt = Uint8Array.from({ length: 16 }, (_, index) => index + 1)
const password = () => new TextEncoder().encode('senha de teste')
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

describe('derivePasswordKey', { timeout: 60_000 }, () => {
  it.each([
    {
      m: 64,
      t: 2,
      p: 1,
      key: '9352175c49efe823bbb5b49c158b63cf0f92a4aef4f725e6dcf20a43854be2c1',
    },
    {
      m: 256,
      t: 3,
      p: 4,
      key: '9e4faa06069d845bd9ef562dbd13dfd52f70cfe6e387c52a76018a8d27e373f3',
    },
    {
      m: 19_456,
      t: 2,
      p: 1,
      key: '4b43c368f7739b640ae556aa88ab0a1b533a34ee3fecb6f881c1ed037e35d572',
    },
  ])('gives the key Node gives for m=$m t=$t p=$p', async ({ m, t, p, key }) => {
    const given = password()
    const derived = await derivePasswordKey(given, { salt, m, t, p, length: 32 })
    expect(hex(derived)).toBe(key)
    expect(given.every((byte) => byte === 0)).toBe(true)
  })

  it('rejects with the engine RangeError for a memory WebAssembly cannot hold', async () => {
    const given = password()
    const refused = derivePasswordKey(given, { salt, m: 4_194_304, t: 1, p: 1, length: 32 })
    await expect(refused).rejects.toMatchObject({ name: 'RangeError' })
    expect(given.every((byte) => byte === 0)).toBe(true)
  })

  it('rejects with the reason when cancelled in flight', async () => {
    const controller = new AbortController()
    const reason = new Error('cancelado')
    // Long enough to be still running when cancelled.
    const running = derivePasswordKey(
      password(),
      { salt, m: 65_536, t: 50, p: 1, length: 32 },
      { signal: controller.signal },
    )
    setTimeout(() => {
      controller.abort(reason)
    }, 50)
    await expect(running).rejects.toBe(reason)
  })
})
