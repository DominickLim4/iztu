import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { listTrash } from '@/vault'
import { writeZip } from '@/vault/zip'
import {
  installPackage,
  listPackages,
  pickPackage,
  removePackage,
  zipFiles,
  type PickedFile,
} from './packages'

// Packages in the vault and packages the person picks (plan decision 3): only plugin.json and
// main.js, within their limits, land in the folder the id names; anything that breaks a rule is
// listed (or refused) with the reason, and never runs.

const encoder = new TextEncoder()

const manifest = (id = 'contador', extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    id,
    name: 'Contador',
    version: '1.0.0',
    apiVersion: 1,
    permissions: { commands: true },
    ...extra,
  })

async function vault(files: Record<string, string | Uint8Array>): Promise<VaultFS> {
  const fs = createMemoryVaultFS()
  for (const [path, content] of Object.entries(files)) await fs.write(path, content)
  return fs
}

function picked(files: Record<string, string | Uint8Array>): PickedFile[] {
  return Object.entries(files).map(([path, content]) => {
    const bytes = typeof content === 'string' ? encoder.encode(content) : content
    return { path, size: bytes.byteLength, read: () => Promise.resolve(bytes) }
  })
}

function zip(files: Record<string, string | Uint8Array>): Uint8Array {
  return writeZip(
    Object.entries(files).map(([path, content]) => ({
      path,
      bytes: typeof content === 'string' ? encoder.encode(content) : content,
      mtime: 0,
    })),
  )
}

describe('the plugins of the vault', () => {
  it('lists a valid package with its hash, and each invalid one with the reason', async () => {
    const fs = await vault({
      '.studydom/plugins/contador/plugin.json': manifest(),
      '.studydom/plugins/contador/main.js': 'iztu',
      '.studydom/plugins/quebrado/plugin.json': '{',
      '.studydom/plugins/quebrado/main.js': 'x',
      '.studydom/plugins/sem-codigo/plugin.json': manifest('sem-codigo'),
      '.studydom/plugins/outro-nome/plugin.json': manifest('contador'),
      '.studydom/plugins/outro-nome/main.js': 'x',
      '.studydom/plugins/Pasta Ruim/plugin.json': manifest(),
      '.studydom/plugins/grande/plugin.json': manifest('grande'),
      '.studydom/plugins/grande/main.js': new Uint8Array(1024 * 1024 + 1),
    })

    const packages = await listPackages(fs)
    const byId = Object.fromEntries(packages.map((found) => [found.id, found]))
    expect(byId['contador']).toMatchObject({ ok: true, code: 'iztu' })
    expect(byId['contador']?.ok === true && byId['contador'].hash).toMatch(/^[0-9a-f]{64}$/u)
    expect(byId['quebrado']).toEqual({
      id: 'quebrado',
      ok: false,
      reason: 'O plugin.json não é um JSON válido.',
    })
    expect(byId['sem-codigo']).toMatchObject({ ok: false, reason: 'Falta o arquivo main.js.' })
    expect(byId['outro-nome']).toMatchObject({ ok: false })
    expect(byId['Pasta Ruim']).toMatchObject({ ok: false })
    expect(byId['grande']).toMatchObject({ ok: false, reason: 'O main.js passa de 1 MB.' })
  })

  it('lists nothing when the vault has no plugins folder', async () => {
    expect(await listPackages(await vault({ 'a.md': 'a' }))).toEqual([])
  })

  it('runs none past the twentieth', async () => {
    const files: Record<string, string> = {}
    for (let n = 0; n < 21; n++) {
      const id = `p${String(n).padStart(2, '0')}`
      files[`.studydom/plugins/${id}/plugin.json`] = manifest(id)
      files[`.studydom/plugins/${id}/main.js`] = 'x'
    }
    const packages = await listPackages(await vault(files))

    expect(packages.filter((found) => found.ok)).toHaveLength(20)
    expect(packages.at(-1)).toMatchObject({ id: 'p20', ok: false })
  })
})

describe('picking a package', () => {
  it('takes plugin.json and main.js at the top or inside one folder, and nothing else', async () => {
    const top = await pickPackage(
      picked({ 'plugin.json': manifest(), 'main.js': 'x', 'LEIA.md': 'y' }),
    )
    expect(top).toMatchObject({ ok: true, manifest: { id: 'contador' } })

    const inside = await pickPackage(
      picked({
        'contador/plugin.json': manifest(),
        'contador/main.js': 'x',
        '__MACOSX/contador/._plugin.json': 'lixo',
        'contador/.DS_Store': 'lixo',
      }),
    )
    expect(inside).toMatchObject({ ok: true })
  })

  it.each([
    ['no plugin.json', { 'main.js': 'x' }, 'Não há um plugin aqui'],
    ['two plugins', { 'a/plugin.json': manifest(), 'b/plugin.json': manifest() }, 'mais de um'],
    ['plugin.json too deep', { 'a/b/plugin.json': manifest(), 'a/b/main.js': 'x' }, 'Não há'],
    ['no main.js beside it', { 'a/plugin.json': manifest(), 'main.js': 'x' }, 'Falta o main.js'],
    ['an invalid manifest', { 'plugin.json': manifest('X'), 'main.js': 'x' }, 'O "id"'],
    [
      'an unknown permission',
      { 'plugin.json': manifest('contador', { permissions: { rede: true } }), 'main.js': 'x' },
      'Permissão desconhecida',
    ],
    [
      'a main.js past its limit',
      { 'plugin.json': manifest(), 'main.js': new Uint8Array(1024 * 1024 + 1) },
      'passa de 1 MB',
    ],
    [
      'a plugin.json past its limit',
      { 'plugin.json': `${manifest()}${' '.repeat(16 * 1024)}`, 'main.js': 'x' },
      'passa de 16 KB',
    ],
  ])('refuses %s', async (_, files, reason) => {
    const result = await pickPackage(picked(files))

    expect(result.ok).toBe(false)
    expect(!result.ok && result.reason).toContain(reason)
  })

  it('reads a .zip with the app’s reader, refusing one that is not', async () => {
    const files = zipFiles(zip({ 'contador/plugin.json': manifest(), 'contador/main.js': 'x' }))
    expect(Array.isArray(files) && (await pickPackage(files))).toMatchObject({ ok: true })

    expect(zipFiles(encoder.encode('não é zip'))).toEqual({
      reason: 'O arquivo não é um .zip que o app consiga ler.',
    })
    expect(zipFiles(zip({ '../fora/plugin.json': manifest() }))).toHaveProperty('reason')
    const many: Record<string, string> = {}
    for (let n = 0; n < 65; n++) many[`f${String(n)}.txt`] = 'x'
    expect(zipFiles(zip(many))).toEqual({ reason: 'O .zip tem arquivos demais para um plugin.' })
    expect(zipFiles(new Uint8Array(3 * 1024 * 1024))).toEqual({
      reason: 'O .zip é grande demais para um plugin.',
    })
  })
})

describe('installing and removing', () => {
  it('writes the two files where the id says, and says when it replaced one', async () => {
    const fs = await vault({})
    const pick = await pickPackage(picked({ 'x/plugin.json': manifest(), 'x/main.js': 'v1' }))

    expect(await installPackage(fs, pick)).toEqual({
      ok: true,
      id: 'contador',
      name: 'Contador',
      replaced: false,
    })
    expect((await fs.readText('.studydom/plugins/contador/main.js')).text).toBe('v1')
    const again = await pickPackage(picked({ 'plugin.json': manifest(), 'main.js': 'v2' }))
    expect(await installPackage(fs, again)).toMatchObject({ ok: true, replaced: true })
    expect((await fs.readText('.studydom/plugins/contador/main.js')).text).toBe('v2')
  })

  it('refuses a twenty-first plugin', async () => {
    const files: Record<string, string> = {}
    for (let n = 0; n < 20; n++) {
      const id = `p${String(n).padStart(2, '0')}`
      files[`.studydom/plugins/${id}/plugin.json`] = manifest(id)
      files[`.studydom/plugins/${id}/main.js`] = 'x'
    }
    const fs = await vault(files)
    const pick = await pickPackage(picked({ 'plugin.json': manifest(), 'main.js': 'x' }))

    expect(await installPackage(fs, pick)).toMatchObject({ ok: false })
    expect(await fs.stat('.studydom/plugins/contador')).toBeNull()
  })

  it('moves a removed plugin to the trash, where it can be restored', async () => {
    const fs = await vault({
      '.studydom/plugins/contador/plugin.json': manifest(),
      '.studydom/plugins/contador/main.js': 'x',
    })
    await removePackage(fs, 'contador')

    expect(await listPackages(fs)).toEqual([])
    expect(await listTrash(fs)).toMatchObject([{ originalPath: '.studydom/plugins/contador' }])
    await expect(removePackage(fs, '../notas')).rejects.toThrow()
  })
})
