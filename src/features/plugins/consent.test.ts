import { describe, expect, it } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { PluginManifest } from '@/plugins'
import {
  consentState,
  droppedPermissions,
  grantConsent,
  permissionChanges,
  readConsents,
  revokeConsent,
} from './consent'
import { consentKey } from './ids'

// Consent per device, bound to the code (plan decision 5): a plugin runs only with the code the
// person accepted, for the vault it was accepted in.

const A = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const B = '01JE5Z1AXRQ2N4V6B8D0F2H4K7'
const HASH = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)

const manifest: PluginManifest = {
  id: 'contador',
  name: 'Contador',
  version: '1.0.0',
  apiVersion: 1,
  permissions: { commands: true, notesRead: ['Estudos'] },
}

describe('consent on the device', () => {
  it('is given for one hash, in one vault, and asks again when the code changes', async () => {
    const { local } = createMemoryPlatform()
    await grantConsent(local, A, manifest, HASH, new Date('2026-12-16T10:00:00Z'))

    const consents = await readConsents(local, A)
    expect(consents['contador']).toEqual({
      hash: HASH,
      permissions: manifest.permissions,
      at: '2026-12-16T10:00:00.000Z',
    })
    expect(consentState(consents['contador'], HASH)).toBe('given')
    expect(consentState(consents['contador'], OTHER)).toBe('changed')
    expect(consentState((await readConsents(local, B))['contador'], HASH)).toBe('none')
  })

  it('is forgotten when revoked, and the key goes when none is left', async () => {
    const { local } = createMemoryPlatform()
    await grantConsent(local, A, manifest, HASH)
    await revokeConsent(local, A, 'contador')

    expect(await readConsents(local, A)).toEqual({})
    expect(await local.get(consentKey(A))).toBeUndefined()
  })

  it('leaves out what was not written by the app, so that it asks again', async () => {
    const { local } = createMemoryPlatform()
    await local.set(consentKey(A), {
      contador: { hash: 'curto', permissions: {}, at: 'x' },
      outro: { hash: HASH, permissions: { notesRead: 'tudo' }, at: 'x' },
      bom: { hash: HASH, permissions: { commands: true, panel: 'sim' }, at: 'x' },
    })

    expect(await readConsents(local, A)).toEqual({
      bom: { hash: HASH, permissions: { commands: true }, at: 'x' },
    })
    await local.set(consentKey(A), ['não', 'é', 'um', 'mapa'])
    expect(await readConsents(local, A)).toEqual({})
  })
})

describe('what the consent shows', () => {
  it('marks the permissions the plugin did not have before', () => {
    const changes = permissionChanges(
      { commands: true, panel: true, notesRead: ['Estudos', 'Diário'] },
      { commands: true, notesRead: ['Estudos'] },
    )

    expect(changes).toEqual([
      { key: 'commands', items: [], added: false },
      { key: 'panel', items: [], added: true },
      { key: 'notesRead', items: ['Estudos', 'Diário'], added: true },
    ])
    expect(droppedPermissions({ commands: true }, { commands: true, panel: true })).toEqual([
      'panel',
    ])
  })

  it('marks nothing as new the first time', () => {
    expect(permissionChanges({ panel: true }, null)).toEqual([
      { key: 'panel', items: [], added: false },
    ])
  })
})
