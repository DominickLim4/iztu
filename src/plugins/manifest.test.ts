import { describe, expect, it } from 'vitest'
import {
  MANIFEST_LIMITS,
  pluginHash,
  readManifest,
  readPluginCode,
  withinFolders,
  type PluginManifest,
} from './manifest'

// plugin.json is written by whoever made the plugin, and may have been changed by sync or another
// program: every rule is checked before anything runs, and a package that breaks one is refused
// with a reason the person can read.

const encoder = new TextEncoder()
const bytes = (text: string) => encoder.encode(text)

const VALID = {
  id: 'contador-de-palavras',
  name: 'Contador de palavras',
  version: '1.0.0',
  apiVersion: 1,
  description: 'Conta as palavras da nota aberta.',
  permissions: { commands: true, panel: true, notesRead: [''] },
}

function read(manifest: unknown, folder = 'contador-de-palavras') {
  return readManifest(bytes(JSON.stringify(manifest)), { folder })
}

function refused(manifest: unknown, folder?: string): string {
  const result = read(manifest, folder)
  if (result.ok) throw new Error(`accepted: ${JSON.stringify(manifest)}`)
  return result.reason
}

function withPermissions(permissions: unknown) {
  return { ...VALID, permissions }
}

describe('readManifest', () => {
  it('accepts a valid manifest and keeps only what it declares', () => {
    const result = read(VALID)
    const expected: PluginManifest = {
      ...VALID,
      apiVersion: 1,
      permissions: { commands: true, panel: true, notesRead: [''] },
    }
    expect(result).toEqual({ ok: true, manifest: expected })
  })

  it('accepts a manifest without description and with every permission of both phases', () => {
    const manifest = {
      id: 'ab',
      name: 'A',
      version: '0.1.0-beta.2+build.7',
      apiVersion: 1,
      permissions: {
        commands: true,
        panel: true,
        notesRead: ['Estudos', 'Projetos/Rust'],
        notesWrite: ['Estudos/Resumos'],
        log: true,
        settings: true,
        home: true,
        blocks: ['mermaid', 'c++'],
      },
    }
    expect(read(manifest, 'ab')).toEqual({ ok: true, manifest })
  })

  it('drops permissions declared as false: only what is granted is kept', () => {
    const result = read(withPermissions({ commands: false, panel: true }))
    expect(result).toEqual({ ok: true, manifest: { ...VALID, permissions: { panel: true } } })
  })

  it('refuses text that is not JSON, not UTF-8 or not an object', () => {
    expect(readManifest(bytes('{ id: '), { folder: 'x' })).toMatchObject({ ok: false })
    expect(readManifest(new Uint8Array([0x7b, 0xff, 0x7d]), { folder: 'x' })).toMatchObject({
      ok: false,
    })
    expect(readManifest(bytes('[]'), { folder: 'x' })).toMatchObject({ ok: false })
    expect(readManifest(bytes('null'), { folder: 'x' })).toMatchObject({ ok: false })
  })

  it('refuses a plugin.json above its size limit', () => {
    const big = { ...VALID, description: 'x'.repeat(10) }
    const text = JSON.stringify(big) + ' '.repeat(MANIFEST_LIMITS.manifestBytes)
    expect(readManifest(bytes(text), { folder: VALID.id })).toMatchObject({ ok: false })
  })

  it.each([
    ['empty', ''],
    ['one letter', 'a'],
    ['upper case', 'Contador'],
    ['starts with a digit', '1plugin'],
    ['starts with a hyphen', '-plugin'],
    ['a dot', 'a.b'],
    ['a slash', 'a/b'],
    ['too long', `a${'b'.repeat(40)}`],
    ['not a string', 12],
  ])('refuses an id that is %s', (_label, id) => {
    expect(refused({ ...VALID, id }, String(id))).toMatch(/id/u)
  })

  it('refuses an id that differs from its folder', () => {
    expect(refused(VALID, 'outro-plugin')).toMatch(/pasta/u)
  })

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['blank', '   '],
    ['too long', 'x'.repeat(MANIFEST_LIMITS.name + 1)],
    ['with a control character', 'Nome\u0007'],
  ])('refuses a name that is %s', (_label, name) => {
    expect(refused({ ...VALID, name })).toMatch(/nome/iu)
  })

  it.each(['1', '1.0', 'v1.0.0', '01.0.0', '1.0.0-', 1])('refuses version %s', (version) => {
    expect(refused({ ...VALID, version })).toMatch(/versão/iu)
  })

  it.each([0, 2, '1', undefined])('refuses apiVersion %s', (apiVersion) => {
    expect(refused({ ...VALID, apiVersion })).toMatch(/apiVersion/u)
  })

  it('refuses a description above its limit', () => {
    expect(refused({ ...VALID, description: 'x'.repeat(MANIFEST_LIMITS.description + 1) })).toMatch(
      /descrição/iu,
    )
  })

  it('refuses keys it does not know, at the top and among the permissions', () => {
    expect(refused({ ...VALID, network: true })).toMatch(/network/u)
    expect(refused(withPermissions({ commands: true, network: ['*'] }))).toMatch(/network/u)
    expect(refused({ ...VALID, ['__proto__']: { polluted: true } })).toMatch(/__proto__/u)
  })

  it('refuses a manifest without permissions or with permissions of the wrong kind', () => {
    const noPermissions: Record<string, unknown> = { ...VALID }
    delete noPermissions['permissions']
    expect(refused(noPermissions)).toMatch(/permiss/iu)
    expect(refused(withPermissions({ commands: 'yes' }))).toMatch(/commands/u)
    expect(refused(withPermissions({ notesRead: 'Estudos' }))).toMatch(/notesRead/u)
    expect(refused(withPermissions({ blocks: [''] }))).toMatch(/blocks/u)
    expect(refused(withPermissions({ blocks: ['<script>'] }))).toMatch(/blocks/u)
  })

  it.each([
    ['a parent segment', '../fora'],
    ['a parent segment inside', 'Estudos/../../fora'],
    ['a current segment', './Estudos'],
    ['an absolute path', '/Estudos'],
    ['a trailing slash', 'Estudos/'],
    ['an empty segment', 'Estudos//Rust'],
    ['a backslash', 'Estudos\\Rust'],
    ['a drive', 'C:/Estudos'],
    ['the app folder', '.studydom'],
    ['inside the app folder', '.studydom/plugins'],
    ['the app folder in other case', '.StudyDom/x'],
    ['a control character', 'Estu\u0000dos'],
    ['too long', 'x'.repeat(MANIFEST_LIMITS.folderLength + 1)],
  ])('refuses a folder with %s, to read and to write', (_label, folder) => {
    expect(refused(withPermissions({ notesRead: [folder] }))).toMatch(/notesRead/u)
    expect(refused(withPermissions({ notesWrite: [folder] }))).toMatch(/notesWrite/u)
  })

  it('refuses more folders than the limit', () => {
    const folders = Array.from(
      { length: MANIFEST_LIMITS.folders + 1 },
      (_, index) => `p${String(index)}`,
    )
    expect(refused(withPermissions({ notesRead: folders }))).toMatch(/notesRead/u)
  })
})

describe('readPluginCode', () => {
  it('accepts UTF-8 code up to the limit', () => {
    expect(readPluginCode(bytes('iztu.ui.notify("oi")'))).toEqual({
      ok: true,
      code: 'iztu.ui.notify("oi")',
    })
  })

  it('refuses code above the limit or that is not UTF-8', () => {
    expect(readPluginCode(new Uint8Array(MANIFEST_LIMITS.codeBytes + 1))).toMatchObject({
      ok: false,
    })
    expect(readPluginCode(new Uint8Array([0xc3, 0x28]))).toMatchObject({ ok: false })
  })
})

describe('pluginHash', () => {
  it('is the SHA-256 of both files, in hexadecimal, and changes with either', async () => {
    const manifest = bytes(JSON.stringify(VALID))
    const code = bytes('iztu.ui.notify("oi")')
    const hash = await pluginHash(manifest, code)
    expect(hash).toMatch(/^[0-9a-f]{64}$/u)
    expect(await pluginHash(manifest, code)).toBe(hash)
    expect(await pluginHash(manifest, bytes('iztu.ui.notify("oi!")'))).not.toBe(hash)
    expect(await pluginHash(bytes(JSON.stringify({ ...VALID, name: 'B' })), code)).not.toBe(hash)
  })

  it('does not let bytes move from one file to the other under the same hash', async () => {
    const before = await pluginHash(bytes('{"a":1}\n'), bytes('run()'))
    const after = await pluginHash(bytes('{"a":1}'), bytes('\nrun()'))
    expect(after).not.toBe(before)
  })
})

describe('withinFolders', () => {
  it('takes "" as the whole vault, except the app folder', () => {
    expect(withinFolders('Nota.md', [''])).toBe(true)
    expect(withinFolders('Estudos/Rust/Nota.md', [''])).toBe(true)
    expect(withinFolders('.studydom/plugins/x/main.js', [''])).toBe(false)
    expect(withinFolders('.STUDYDOM/log.jsonl', [''])).toBe(false)
  })

  it('matches a folder and what is inside it, never a sibling with the same start', () => {
    expect(withinFolders('Estudos/Nota.md', ['Estudos'])).toBe(true)
    expect(withinFolders('Estudos/Rust/Nota.md', ['Estudos'])).toBe(true)
    expect(withinFolders('Estudos antigos/Nota.md', ['Estudos'])).toBe(false)
    expect(withinFolders('EstudosX/Nota.md', ['Estudos'])).toBe(false)
    expect(withinFolders('Outros/Nota.md', ['Estudos', 'Projetos'])).toBe(false)
    expect(withinFolders('Projetos/Nota.md', ['Estudos', 'Projetos'])).toBe(true)
  })

  it('refuses paths that are not plain vault paths', () => {
    expect(withinFolders('Estudos/../Segredo.md', ['Estudos'])).toBe(false)
    expect(withinFolders('/Estudos/Nota.md', ['Estudos'])).toBe(false)
    expect(withinFolders('Estudos\\..\\Segredo.md', ['Estudos'])).toBe(false)
    expect(withinFolders('', [''])).toBe(false)
    expect(withinFolders('Estudos/Nota.md', [])).toBe(false)
  })
})
