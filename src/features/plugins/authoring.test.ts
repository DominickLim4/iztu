import { describe, expect, it } from 'vitest'
import { createMemoryPlatform, createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { MANIFEST_LIMITS } from '@/plugins'
import {
  createPlugin,
  pluginIdFor,
  readSources,
  saveSources,
  type PluginSources,
} from './authoring'
import { consentState, grantConsent, readConsents } from './consent'
import { listPackages } from './packages'

// Writing a plugin in the app (plan decision 5's exception): "Novo plugin" makes a package that
// reads as valid, and saving it from the app's editor, on this device, keeps the person's consent
// when the permissions stay the same. Anything else (other permissions, a change from outside
// before or after the save, a plugin never turned on) asks again.

const VAULT = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const API = '// api.d.ts\n'

async function fresh() {
  const fs = createMemoryVaultFS()
  const { local } = createMemoryPlatform()
  const made = await createPlugin(fs, { name: 'Meu plugin', apiTypes: API })
  if (!made.ok) throw new Error(made.reason)
  return { fs, local, id: made.id }
}

/** Turns the plugin on as the consent dialog does: for the code it has now. */
async function turnOn(fs: VaultFS, local: Parameters<typeof grantConsent>[0], id: string) {
  const [pkg] = (await listPackages(fs)).filter((found) => found.id === id)
  if (pkg?.ok !== true) throw new Error('invalid package')
  await grantConsent(local, VAULT, pkg.manifest, pkg.hash)
}

async function stateOf(fs: VaultFS, local: Parameters<typeof grantConsent>[0], id: string) {
  const [pkg] = (await listPackages(fs)).filter((found) => found.id === id)
  if (pkg?.ok !== true) throw new Error('invalid package')
  return consentState((await readConsents(local, VAULT))[id], pkg.hash)
}

function withPermissions(sources: PluginSources, permissions: object): string {
  const manifest = JSON.parse(sources.manifest.text) as Record<string, unknown>
  return JSON.stringify({ ...manifest, permissions }, null, 2)
}

describe('pluginIdFor', () => {
  it('makes an id from the name, free among the ids there are', () => {
    expect(pluginIdFor('Meu Plugin Ótimo!', [])).toBe('meu-plugin-otimo')
    expect(pluginIdFor('Meu plugin', ['meu-plugin'])).toBe('meu-plugin-2')
    expect(pluginIdFor('Meu plugin', ['meu-plugin', 'meu-plugin-2'])).toBe('meu-plugin-3')
    expect(pluginIdFor('2026', [])).toBe('plugin-2026')
    expect(pluginIdFor('x', [])).toBe('plugin-x')
    expect(pluginIdFor('   ', [])).toBe('plugin')
    const long = pluginIdFor('a'.repeat(80), [])
    expect(long).toMatch(/^[a-z][a-z0-9-]{1,39}$/u)
  })
})

describe('createPlugin', () => {
  it('writes a package that reads as valid, off until the person turns it on', async () => {
    const { fs, id } = await fresh()
    expect(id).toBe('meu-plugin')
    const [pkg] = await listPackages(fs)
    expect(pkg).toMatchObject({
      id: 'meu-plugin',
      ok: true,
      manifest: { name: 'Meu plugin', version: '0.1.0', permissions: { commands: true } },
    })
    expect((await fs.readText('.studydom/plugins/meu-plugin/api.d.ts')).text).toBe(API)
    const code = (await fs.readText('.studydom/plugins/meu-plugin/main.js')).text
    expect(code).toContain('iztu.commands.register')
  })

  it('never writes over a plugin there is, and keeps to the limit of a vault', async () => {
    const { fs } = await fresh()
    const second = await createPlugin(fs, { name: 'Meu plugin', apiTypes: API })
    expect(second).toEqual({ ok: true, id: 'meu-plugin-2' })
    for (let index = 0; index < MANIFEST_LIMITS.pluginsPerVault - 2; index++) {
      await createPlugin(fs, { name: `Outro ${String(index)}`, apiTypes: API })
    }
    expect(await createPlugin(fs, { name: 'Um a mais', apiTypes: API })).toMatchObject({
      ok: false,
    })
  })
})

describe('saveSources', () => {
  it('keeps the consent when the editor saves new code with the same permissions', async () => {
    const { fs, local, id } = await fresh()
    await turnOn(fs, local, id)
    const loaded = await readSources(fs, id)
    const saved = await saveSources({
      fs,
      local,
      vaultId: VAULT,
      loaded,
      manifest: loaded.manifest.text,
      code: `${loaded.code.text}\n// mudou\n`,
    })
    expect(saved).toMatchObject({ ok: true, renewed: true })
    expect(await stateOf(fs, local, id)).toBe('given')
    expect((await readConsents(local, VAULT))[id]).toMatchObject({ by: 'editor' })
  })

  it('asks again when a change from outside comes right after the save', async () => {
    const { fs, local, id } = await fresh()
    await turnOn(fs, local, id)
    const loaded = await readSources(fs, id)
    await saveSources({
      fs,
      local,
      vaultId: VAULT,
      loaded,
      manifest: loaded.manifest.text,
      code: `${loaded.code.text}\n// pelo editor\n`,
    })
    await fs.write(`.studydom/plugins/${id}/main.js`, 'iztu.ui.notify("de fora")')
    expect(await stateOf(fs, local, id)).toBe('changed')
  })

  it('asks again when the editor changes the permissions', async () => {
    const { fs, local, id } = await fresh()
    await turnOn(fs, local, id)
    const loaded = await readSources(fs, id)
    const saved = await saveSources({
      fs,
      local,
      vaultId: VAULT,
      loaded,
      manifest: withPermissions(loaded, { commands: true, notesRead: [''] }),
      code: loaded.code.text,
    })
    expect(saved).toMatchObject({ ok: true, renewed: false })
    expect(await stateOf(fs, local, id)).toBe('changed')
  })

  it('never turns on a plugin the person did not turn on', async () => {
    const { fs, local, id } = await fresh()
    const loaded = await readSources(fs, id)
    const saved = await saveSources({
      fs,
      local,
      vaultId: VAULT,
      loaded,
      manifest: loaded.manifest.text,
      code: `${loaded.code.text}\n`,
    })
    expect(saved).toMatchObject({ ok: true, renewed: false })
    expect(await readConsents(local, VAULT)).toEqual({})
  })

  it('does not take over a change from outside the person has not looked at yet', async () => {
    const { fs, local, id } = await fresh()
    await turnOn(fs, local, id)
    // Sync brings other code: the plugin waits for the person to look at it.
    await fs.write(`.studydom/plugins/${id}/main.js`, 'iztu.ui.notify("sincronizado")')
    expect(await stateOf(fs, local, id)).toBe('changed')
    const loaded = await readSources(fs, id)
    const saved = await saveSources({
      fs,
      local,
      vaultId: VAULT,
      loaded,
      manifest: loaded.manifest.text,
      code: `${loaded.code.text}\n// e mais isto\n`,
    })
    expect(saved).toMatchObject({ ok: true, renewed: false })
    expect(await stateOf(fs, local, id)).toBe('changed')
  })

  it('refuses to save over a file changed from outside since it was opened', async () => {
    const { fs, local, id } = await fresh()
    await turnOn(fs, local, id)
    const before = (await readConsents(local, VAULT))[id]
    const loaded = await readSources(fs, id)
    await fs.write(`.studydom/plugins/${id}/main.js`, '// outro programa')
    const saved = await saveSources({
      fs,
      local,
      vaultId: VAULT,
      loaded,
      manifest: loaded.manifest.text,
      code: '// pelo editor',
    })
    expect(saved).toEqual({ ok: false, reason: 'changed' })
    expect((await fs.readText(`.studydom/plugins/${id}/main.js`)).text).toBe('// outro programa')
    expect((await readConsents(local, VAULT))[id]).toEqual(before)
  })
})
