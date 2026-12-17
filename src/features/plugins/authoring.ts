import { MANIFEST_LIMITS, PLUGIN_ID, pluginHash, readManifest, readPluginCode } from '@/plugins'
import { isVaultFsError, type LocalStore, type Stat, type VaultFS } from '@/platform/types'
import { joinPath } from '@/vault'
import { putConsent, readConsents, samePermissions } from './consent'
import { PLUGINS_DIR } from './ids'
import { listPackages } from './packages'

// Writing a plugin in the app. "Novo plugin" makes the skeleton of a package in the vault (with the
// API's types beside it), off until the person turns it on. The app's editor reads the two files of
// a package and saves them back, each only if nobody changed it since it was read.
//
// Plan decision 5's exception: the person who saves in the app's own editor, on this device, is
// the author of the code. When the plugin was on for exactly the code the editor opened, and the
// permissions stay the same, saving renews the consent for the code saved, without asking. In
// every other case nothing is renewed: permissions changed, the plugin was never turned on, its
// code had changed from outside before (the person has not looked at it), or a file changed from
// outside while it was open (then nothing is saved). The consent is bound to the hash of what the
// editor wrote, so any change from outside after the save asks again.

const MANIFEST_FILE = 'plugin.json'
const CODE_FILE = 'main.js'
const TYPES_FILE = 'api.d.ts'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

/**
 * An id for a plugin named `name`: its words in lower case without accents, joined by '-', not
 * one of `taken` (a number is added when it is).
 */
export function pluginIdFor(name: string, taken: readonly string[]): string {
  let base = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
  if (!/^[a-z]/u.test(base) || base.length < 2) base = base === '' ? 'plugin' : `plugin-${base}`
  base = base.slice(0, 36).replace(/-+$/u, '')
  const used = new Set(taken.map((id) => id.toLowerCase()))
  if (!used.has(base) && PLUGIN_ID.test(base)) return base
  for (let count = 2; ; count++) {
    const id = `${base}-${String(count)}`
    if (!used.has(id)) return id
  }
}

/** The two files of a new plugin: the smallest permission, and a command that says hello. */
export function skeletonFiles(id: string, name: string): { manifest: string; code: string } {
  const manifest = {
    id,
    name,
    version: '0.1.0',
    apiVersion: 1,
    description: 'Um plugin feito por você.',
    permissions: { commands: true },
  }
  const code = `// ${name}: um plugin do Iztu (API versão 1; os tipos estão em api.d.ts, ao lado deste arquivo).
//
// Este arquivo roda isolado do app: sem internet, sem os dados guardados no aparelho e sem acesso
// à página. Tudo o que ele alcança está no objeto global \`iztu\`, e cada chamada respeita as
// permissões declaradas em plugin.json ("permissions").
//
// Para pedir mais, acrescente a permissão no plugin.json e salve; o app pergunta antes de ligar:
//   "notesRead": [""]          ler suas notas (iztu.notes.read, list, query)
//   "panel": true              um painel próprio (iztu.ui.show)
//   "home": true               um bloco no Início (iztu.home.show)
//   "blocks": ["minha-lingua"] desenhar blocos \`\`\`minha-lingua nas notas (iztu.blocks.render)
//
// Depois de salvar, use "Recarregar plugin" para rodar o código novo.

iztu.commands.register({
  name: 'ola',
  title: 'Dizer olá',
  async run() {
    await iztu.ui.notify('Olá! O seu plugin está funcionando.')
  },
})
`
  return { manifest: `${JSON.stringify(manifest, null, 2)}\n`, code }
}

export type CreateResult = { ok: true; id: string } | { ok: false; reason: string }

/** Makes a new plugin named `name` in the vault, with `apiTypes` (api.d.ts) beside its code. */
export async function createPlugin(
  fs: VaultFS,
  { name, apiTypes }: { name: string; apiTypes: string },
): Promise<CreateResult> {
  const clean = name.trim().replace(/\s+/gu, ' ')
  if (clean === '' || clean.length > MANIFEST_LIMITS.name) {
    return {
      ok: false,
      reason: `Dê ao plugin um nome de até ${String(MANIFEST_LIMITS.name)} caracteres.`,
    }
  }
  const packages = await listPackages(fs)
  if (packages.length >= MANIFEST_LIMITS.pluginsPerVault) {
    return {
      ok: false,
      reason: `O cofre já tem ${String(MANIFEST_LIMITS.pluginsPerVault)} plugins, o limite. Remova um antes.`,
    }
  }
  const id = pluginIdFor(
    clean,
    packages.map((found) => found.id),
  )
  const dir = joinPath(PLUGINS_DIR, id)
  const files = skeletonFiles(id, clean)
  try {
    // Only where nothing is: a folder that appeared meanwhile is never written over.
    await fs.write(joinPath(dir, CODE_FILE), files.code, { ifUnchanged: null })
    await fs.write(joinPath(dir, TYPES_FILE), apiTypes, { ifUnchanged: null })
    await fs.write(joinPath(dir, MANIFEST_FILE), files.manifest, { ifUnchanged: null })
  } catch (error) {
    if (isVaultFsError(error, 'changed') || isVaultFsError(error, 'exists')) {
      return { ok: false, reason: 'Já existe um plugin com esse nome. Tente outro.' }
    }
    throw error
  }
  return { ok: true, id }
}

/** One file of a package as the editor opened it; `stat` null when it is not there. */
export interface SourceFile {
  text: string
  bytes: Uint8Array
  stat: Stat | null
}

/** The two files of a package as the editor opened them, and the hash of the two (or null). */
export interface PluginSources {
  id: string
  manifest: SourceFile
  code: SourceFile
  hash: string | null
}

async function readFile(fs: VaultFS, path: string, limit: number): Promise<SourceFile> {
  try {
    const { bytes, stat } = await fs.readBytes(path)
    if (bytes.byteLength > limit) throw new Error(`${path} is past its limit`)
    return { text: decoder.decode(bytes), bytes, stat }
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return { text: '', bytes: new Uint8Array(), stat: null }
    throw error
  }
}

/** Reads the two files of the plugin `id` for the editor. */
export async function readSources(fs: VaultFS, id: string): Promise<PluginSources> {
  if (!PLUGIN_ID.test(id)) throw new Error(`not a plugin id: ${id}`)
  const dir = joinPath(PLUGINS_DIR, id)
  const [manifest, code] = await Promise.all([
    readFile(fs, joinPath(dir, MANIFEST_FILE), MANIFEST_LIMITS.manifestBytes),
    readFile(fs, joinPath(dir, CODE_FILE), MANIFEST_LIMITS.codeBytes),
  ])
  const hash =
    manifest.stat === null || code.stat === null
      ? null
      : await pluginHash(manifest.bytes, code.bytes)
  return { id, manifest, code, hash }
}

export type SaveResult =
  | {
      ok: true
      /** The files as saved, to save over next time. */
      sources: PluginSources
      /** Whether the consent was renewed for the code saved (it keeps running without asking). */
      renewed: boolean
    }
  /** 'changed': a file changed from outside since it was opened; nothing was saved. */
  | { ok: false; reason: 'changed' }

export interface SaveRequest {
  fs: VaultFS
  local: LocalStore
  vaultId: string
  /** The files as the editor opened them (or last saved them). */
  loaded: PluginSources
  /** The texts to save. */
  manifest: string
  code: string
}

/** Saves the two files of a plugin from the app's editor (see the top of this file). */
export async function saveSources(request: SaveRequest): Promise<SaveResult> {
  const { fs, local, vaultId, loaded } = request
  const { id } = loaded
  const dir = joinPath(PLUGINS_DIR, id)
  const manifestBytes = encoder.encode(request.manifest)
  const codeBytes = encoder.encode(request.code)

  const before = (await readConsents(local, vaultId))[id]
  const manifest = readManifest(manifestBytes, { folder: id })
  const renewing =
    before !== undefined &&
    loaded.hash !== null &&
    before.hash === loaded.hash &&
    manifest.ok &&
    samePermissions(manifest.manifest.permissions, before.permissions) &&
    readPluginCode(codeBytes).ok
  if (renewing) {
    // Before the files, so the plugin never reads as changed in between.
    await putConsent(local, vaultId, id, {
      hash: await pluginHash(manifestBytes, codeBytes),
      permissions: manifest.manifest.permissions,
      at: new Date().toISOString(),
      by: 'editor',
    })
  }

  const write = async (name: string, file: SourceFile, bytes: Uint8Array): Promise<Stat | null> => {
    if (file.stat !== null && file.text === decoder.decode(bytes)) return file.stat
    return fs.write(joinPath(dir, name), bytes, { ifUnchanged: file.stat })
  }
  let codeStat: Stat | null
  let manifestStat: Stat | null
  try {
    // The code first, as installing does: a save cut in between never pairs the new manifest with
    // the old code.
    codeStat = await write(CODE_FILE, loaded.code, codeBytes)
    manifestStat = await write(MANIFEST_FILE, loaded.manifest, manifestBytes)
  } catch (error) {
    if (renewing) await putConsent(local, vaultId, id, before)
    if (isVaultFsError(error, 'changed') || isVaultFsError(error, 'exists')) {
      return { ok: false, reason: 'changed' }
    }
    throw error
  }
  return {
    ok: true,
    renewed: renewing,
    sources: {
      id,
      manifest: { text: request.manifest, bytes: manifestBytes, stat: manifestStat },
      code: { text: request.code, bytes: codeBytes, stat: codeStat },
      hash: await pluginHash(manifestBytes, codeBytes),
    },
  }
}
