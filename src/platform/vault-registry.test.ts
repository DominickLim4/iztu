import { ulid } from 'ulid'
import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import {
  addToRegistry,
  EMPTY_REGISTRY,
  keptWithVaultId,
  needsVaultId,
  parseRegistry,
  readVaultId,
  readVaultInfo,
  removeFromRegistry,
  replaceInRegistry,
  serializeRegistry,
  settleRegistry,
  sparedFolders,
  type VaultRegistry,
} from './vault-registry'

const [A, B, C] = [ulid(), ulid(), ulid()]
const V = ulid()

describe('vault registry', () => {
  it('reads back what it writes', () => {
    const registry: VaultRegistry = {
      v: 1,
      vaults: [
        { id: A, vaultId: V, since: 5 },
        { id: B, vaultId: null },
      ],
      replacing: { from: A, to: B },
    }

    expect(parseRegistry(serializeRegistry(registry))).toEqual({ status: 'ok', registry })
  })

  it('tells an empty file from an unreadable one', () => {
    expect(parseRegistry('')).toEqual({ status: 'blank' })
    expect(parseRegistry('  \n')).toEqual({ status: 'blank' })
    for (const text of [
      'null',
      '[]',
      '{"v":1}',
      '{"v":"1","vaults":[]}',
      `{"v":1,"vaults":[{"id":"${A}"}]}`,
      `{"v":1,"vaults":[{"id":"${A}","vaultId":"not-a-ulid"}]}`,
      `{"v":1,"vaults":[{"id":"${A}","vaultId":null,"name":"x"}]}`,
      `{"v":1,"vaults":[],"replacing":{"from":"${A}"}}`,
    ]) {
      expect(parseRegistry(text).status, text).toBe('unreadable')
    }
  })

  it('finishes a replacing commit that stopped after the pointer switched', () => {
    const stopped: VaultRegistry = {
      v: 1,
      vaults: [
        { id: A, vaultId: null },
        { id: C, vaultId: null },
        { id: B, vaultId: V },
      ],
      replacing: { from: A, to: B },
    }

    expect(settleRegistry(stopped, B, new Set([A, B, C]), null, 9)).toEqual({
      v: 1,
      vaults: [
        { id: C, vaultId: null },
        { id: B, vaultId: V },
      ],
    })
  })

  it('undoes a replacing commit that stopped before the pointer switched', () => {
    const stopped: VaultRegistry = {
      v: 1,
      vaults: [
        { id: A, vaultId: null },
        { id: B, vaultId: V },
      ],
      replacing: { from: A, to: B },
    }

    expect(settleRegistry(stopped, A, new Set([A, B]), null, 9)).toEqual({
      v: 1,
      vaults: [{ id: A, vaultId: null }],
    })
  })

  it('keeps both sides when the pointer names neither', () => {
    const stopped: VaultRegistry = {
      v: 1,
      vaults: [
        { id: A, vaultId: null },
        { id: B, vaultId: null },
      ],
      replacing: { from: A, to: B },
    }

    expect(settleRegistry(stopped, C, new Set([A, B, C]), null, 9).vaults.map((e) => e.id)).toEqual(
      [A, B, C],
    )
  })

  it('lists the active vault, fills its vaultId once and drops folders that are gone', () => {
    const first = settleRegistry(EMPTY_REGISTRY, A, new Set([A]), null, 7)
    expect(first).toEqual({ v: 1, vaults: [{ id: A, vaultId: null, since: 7 }] })
    expect(needsVaultId(first, A)).toBe(true)

    const filled = settleRegistry(first, A, new Set([A]), V, 8)
    expect(filled).toEqual({ v: 1, vaults: [{ id: A, vaultId: V, since: 7 }] })
    expect(needsVaultId(filled, A)).toBe(false)
    expect(settleRegistry(filled, A, new Set([A]), null, 9)).toEqual(filled)

    const withGone = { v: 1 as const, vaults: [{ id: B, vaultId: null }, ...filled.vaults] }
    expect(settleRegistry(withGone, A, new Set([A]), null, 9)).toEqual(filled)
  })

  it('replaces in two steps: both listed with the switch marked, then only the new one', () => {
    const settled: VaultRegistry = {
      v: 1,
      vaults: [
        { id: A, vaultId: null },
        { id: C, vaultId: null },
      ],
    }

    const { during, after } = replaceInRegistry(settled, A, B, V, 3)

    expect(during).toEqual({
      v: 1,
      vaults: [
        { id: A, vaultId: null },
        { id: C, vaultId: null },
        { id: B, vaultId: V, since: 3 },
      ],
      replacing: { from: A, to: B },
    })
    expect(after).toEqual({
      v: 1,
      vaults: [
        { id: C, vaultId: null },
        { id: B, vaultId: V, since: 3 },
      ],
    })
    expect([...sparedFolders(after, B)].sort()).toEqual([B, C].sort())
  })

  it('reads the vaultId of a vault.json, and null for anything else', async () => {
    const fs = createMemoryVaultFS()
    expect(await readVaultId(fs)).toBeNull()

    await fs.write('.studydom/vault.json', '{"schemaVersion":1}')
    expect(await readVaultId(fs)).toBeNull()

    await fs.write(
      '.studydom/vault.json',
      JSON.stringify({ schemaVersion: 1, vaultId: V, createdAt: '2026-12-13T10:00:00.000Z' }),
    )
    expect(await readVaultId(fs)).toBe(V)
  })

  it('adds a vault once, removes one, and finds the vault kept under a vaultId', () => {
    const one: VaultRegistry = { v: 1, vaults: [{ id: A, vaultId: V }] }

    const two = addToRegistry(one, B, null, 7)
    expect(two).toEqual({
      v: 1,
      vaults: [
        { id: A, vaultId: V },
        { id: B, vaultId: null, since: 7 },
      ],
    })
    expect(addToRegistry(two, B, V, 8).vaults.map((entry) => entry.id)).toEqual([A, B])
    expect(parseRegistry(serializeRegistry(two)).status).toBe('ok')

    expect(keptWithVaultId(two, V)).toEqual({ id: A, vaultId: V })
    expect(keptWithVaultId(two, V, new Set([A]))).toBeUndefined()
    // A vault without a vaultId yet matches nothing, not even another without one.
    expect(keptWithVaultId(two, null)).toBeUndefined()
    expect(keptWithVaultId(two, ulid())).toBeUndefined()

    expect(removeFromRegistry(two, A)).toEqual({
      v: 1,
      vaults: [{ id: B, vaultId: null, since: 7 }],
    })
    expect(removeFromRegistry(two, C)).toEqual(two)
  })

  it('reads the whole vault.json for the list of vaults', async () => {
    const fs = createMemoryVaultFS()
    expect(await readVaultInfo(fs)).toBeNull()
    const info = { schemaVersion: 1, vaultId: V, createdAt: '2026-12-13T10:00:00.000Z' }
    await fs.write('.studydom/vault.json', JSON.stringify(info))
    expect(await readVaultInfo(fs)).toEqual(info)
  })
})
