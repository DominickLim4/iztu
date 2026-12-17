import {
  MANIFEST_LIMITS,
  PLUGIN_ID,
  pluginHash,
  readManifest,
  readPluginCode,
  type PluginManifest,
} from '@/plugins'
import { isVaultFsError, type VaultFS } from '@/platform/types'
import { joinPath, moveToTrash, pathKey } from '@/vault'
import { ZipFormatError, extractEntry, readZipEntries } from '@/vault/zip'
import { PLUGINS_DIR } from './ids'

// The plugins in the vault, as packages (plan decision 3): `.studydom/plugins/<id>/plugin.json`
// and `main.js`, read and checked before anything runs; a package that breaks a rule is listed
// with the reason and never runs. Installing takes a package from a folder or a .zip the person
// picked (both written by someone else): only plugin.json and main.js are taken from it, each
// within its limit, and it lands in the folder its id names. Removing moves the package to the
// vault's trash, from where it can be restored.

export type PluginPackage =
  | {
      id: string
      ok: true
      manifest: PluginManifest
      code: string
      /** SHA-256 of the package (pluginHash): what consent is bound to. */
      hash: string
    }
  | { id: string; ok: false; reason: string }

const MANIFEST_FILE = 'plugin.json'
const CODE_FILE = 'main.js'
/** A plugin's settings, written by the app for it (./write): never part of its package. */
export const SETTINGS_FILE = 'data.json'

/** Where the settings of the plugin `id` are kept. */
export const settingsPath = (id: string): string => joinPath(PLUGINS_DIR, id, SETTINGS_FILE)

/** A .zip larger than this is not read at all: the two files and room for a few others. */
export const ZIP_LIMIT_BYTES =
  MANIFEST_LIMITS.codeBytes + MANIFEST_LIMITS.manifestBytes + 512 * 1024
/** Entries a .zip may list; a plugin's has two. */
const ZIP_ENTRIES = 64

async function readSized(
  fs: VaultFS,
  path: string,
  limit: number,
  tooLarge: string,
): Promise<Uint8Array | string> {
  const stat = await fs.stat(path)
  if (stat === null) return `Falta o arquivo ${path.slice(path.lastIndexOf('/') + 1)}.`
  if (stat.size > limit) return tooLarge
  return (await fs.readBytes(path)).bytes
}

async function readPackage(fs: VaultFS, id: string): Promise<PluginPackage> {
  if (!PLUGIN_ID.test(id)) {
    return {
      id,
      ok: false,
      reason:
        'O nome da pasta não é um id de plugin (2 a 40 letras minúsculas, números ou hífens, começando por uma letra).',
    }
  }
  const dir = joinPath(PLUGINS_DIR, id)
  try {
    const manifestBytes = await readSized(
      fs,
      joinPath(dir, MANIFEST_FILE),
      MANIFEST_LIMITS.manifestBytes,
      `O plugin.json passa de ${String(MANIFEST_LIMITS.manifestBytes / 1024)} KB.`,
    )
    if (typeof manifestBytes === 'string') return { id, ok: false, reason: manifestBytes }
    const manifest = readManifest(manifestBytes, { folder: id })
    if (!manifest.ok) return { id, ok: false, reason: manifest.reason }
    const codeBytes = await readSized(
      fs,
      joinPath(dir, CODE_FILE),
      MANIFEST_LIMITS.codeBytes,
      `O main.js passa de ${String(MANIFEST_LIMITS.codeBytes / 1024 / 1024)} MB.`,
    )
    if (typeof codeBytes === 'string') return { id, ok: false, reason: codeBytes }
    const code = readPluginCode(codeBytes)
    if (!code.ok) return { id, ok: false, reason: code.reason }
    return {
      id,
      ok: true,
      manifest: manifest.manifest,
      code: code.code,
      hash: await pluginHash(manifestBytes, codeBytes),
    }
  } catch (error) {
    if (isVaultFsError(error)) {
      return { id, ok: false, reason: 'Os arquivos do plugin não puderam ser lidos.' }
    }
    throw error
  }
}

/**
 * The plugins of the vault, by id. Past the limit of a vault, the others are listed as invalid
 * and none of them runs.
 */
export async function listPackages(fs: VaultFS): Promise<PluginPackage[]> {
  let entries
  try {
    entries = await fs.list(PLUGINS_DIR)
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return []
    throw error
  }
  const ids = entries
    .filter((entry) => entry.kind === 'dir')
    .map((entry) => entry.path.slice(PLUGINS_DIR.length + 1))
    .sort((a, b) => a.localeCompare(b))
  const packages: PluginPackage[] = []
  for (const [position, id] of ids.entries()) {
    if (position >= MANIFEST_LIMITS.pluginsPerVault) {
      packages.push({
        id,
        ok: false,
        reason: `O cofre tem mais de ${String(MANIFEST_LIMITS.pluginsPerVault)} plugins; este não roda.`,
      })
      continue
    }
    packages.push(await readPackage(fs, id))
  }
  return packages
}

/** A file of a package the person picked, by its path inside what they picked. */
export interface PickedFile {
  path: string
  size: number
  read(): Promise<Uint8Array>
}

/** The two files of a package, read and checked; or why the pick is not a plugin. */
export type PickedPackage =
  | { ok: true; manifest: PluginManifest; manifestBytes: Uint8Array; codeBytes: Uint8Array }
  | { ok: false; reason: string }

const NOT_A_PLUGIN =
  'Não há um plugin aqui: escolha a pasta do plugin, com plugin.json e main.js, ou um .zip dela.'

/** Junk an archiver or a system adds: never part of a package. */
function isClutter(path: string): boolean {
  const names = path.split('/')
  return names.some((name) => name === '__MACOSX' || name === '.DS_Store' || name.startsWith('._'))
}

/**
 * Picks plugin.json and main.js out of the files of a folder or a .zip: at the top, or inside one
 * folder at the top (a .zip of the plugin's folder). Anything else in it is left behind.
 */
export async function pickPackage(files: readonly PickedFile[]): Promise<PickedPackage> {
  const useful = files.filter((file) => !isClutter(file.path))
  const manifests = useful.filter((file) => {
    const names = file.path.split('/')
    return names.length <= 2 && names.at(-1) === MANIFEST_FILE
  })
  if (manifests.length !== 1) {
    return {
      ok: false,
      reason:
        manifests.length === 0
          ? NOT_A_PLUGIN
          : 'Há mais de um plugin.json: escolha um plugin por vez.',
    }
  }
  const [manifestFile] = manifests
  if (manifestFile === undefined) return { ok: false, reason: NOT_A_PLUGIN }
  const base = manifestFile.path.slice(0, -MANIFEST_FILE.length)
  const codeFile = useful.find((file) => file.path === `${base}${CODE_FILE}`)
  if (codeFile === undefined)
    return { ok: false, reason: 'Falta o main.js ao lado do plugin.json.' }
  if (manifestFile.size > MANIFEST_LIMITS.manifestBytes) {
    return {
      ok: false,
      reason: `O plugin.json passa de ${String(MANIFEST_LIMITS.manifestBytes / 1024)} KB.`,
    }
  }
  if (codeFile.size > MANIFEST_LIMITS.codeBytes) {
    return {
      ok: false,
      reason: `O main.js passa de ${String(MANIFEST_LIMITS.codeBytes / 1024 / 1024)} MB.`,
    }
  }
  const manifestBytes = await manifestFile.read()
  const id = idOf(manifestBytes)
  const manifest = readManifest(manifestBytes, { folder: id ?? '' })
  if (!manifest.ok) return { ok: false, reason: manifest.reason }
  const codeBytes = await codeFile.read()
  const code = readPluginCode(codeBytes)
  if (!code.ok) return { ok: false, reason: code.reason }
  return { ok: true, manifest: manifest.manifest, manifestBytes, codeBytes }
}

/** The id a plugin.json declares, read loosely: readManifest checks it right after. */
function idOf(bytes: Uint8Array): string | null {
  try {
    const value = JSON.parse(new TextDecoder().decode(bytes)) as unknown
    if (typeof value !== 'object' || value === null) return null
    const { id } = value as { id?: unknown }
    return typeof id === 'string' && PLUGIN_ID.test(id) ? id : null
  } catch {
    return null
  }
}

/** The files of a .zip, read with the app's strict reader and its limits; or why it is refused. */
export function zipFiles(bytes: Uint8Array): PickedFile[] | { reason: string } {
  if (bytes.byteLength > ZIP_LIMIT_BYTES) {
    return { reason: 'O .zip é grande demais para um plugin.' }
  }
  let entries
  try {
    entries = readZipEntries(bytes, ZIP_ENTRIES)
  } catch (error) {
    if (error instanceof ZipFormatError) {
      return {
        reason:
          error.problem === 'too-large'
            ? 'O .zip tem arquivos demais para um plugin.'
            : 'O arquivo não é um .zip que o app consiga ler.',
      }
    }
    throw error
  }
  return entries
    .filter((entry) => entry.kind === 'file')
    .map((entry) => ({
      path: entry.path,
      size: entry.size,
      read: () => {
        // The real size is checked as it inflates, whatever the archive claims.
        const chunks: Uint8Array[] = []
        const size = extractEntry(bytes, entry, entry.size, (chunk) => chunks.push(chunk.slice()))
        const out = new Uint8Array(size)
        let offset = 0
        for (const chunk of chunks) {
          out.set(chunk, offset)
          offset += chunk.byteLength
        }
        return Promise.resolve(out)
      },
    }))
}

export type InstallResult =
  { ok: true; id: string; name: string; replaced: boolean } | { ok: false; reason: string }

/** Whether a plugin with this id is in the vault (any spelling of its folder). */
export async function hasPackage(fs: VaultFS, id: string): Promise<boolean> {
  const packages = await listPackages(fs)
  return packages.some((found) => pathKey(found.id) === pathKey(id))
}

/**
 * Writes a picked package into `.studydom/plugins/<id>/`, over the one with that id when there is
 * one (the person confirmed it: its consent then asks again, the hash being another).
 */
export async function installPackage(fs: VaultFS, picked: PickedPackage): Promise<InstallResult> {
  if (!picked.ok) return picked
  const { id, name } = picked.manifest
  const packages = await listPackages(fs)
  const replaced = packages.some((found) => found.id === id)
  if (!replaced && packages.length >= MANIFEST_LIMITS.pluginsPerVault) {
    return {
      ok: false,
      reason: `O cofre já tem ${String(MANIFEST_LIMITS.pluginsPerVault)} plugins, o limite. Remova um antes.`,
    }
  }
  const dir = joinPath(PLUGINS_DIR, id)
  // The code first: a package cut in between is listed without its manifest (invalid), never with
  // the new manifest over the old code.
  await fs.write(joinPath(dir, CODE_FILE), picked.codeBytes)
  await fs.write(joinPath(dir, MANIFEST_FILE), picked.manifestBytes)
  return { ok: true, id, name, replaced }
}

/** Moves the plugin's package to the vault's trash. */
export async function removePackage(fs: VaultFS, id: string): Promise<void> {
  if (!PLUGIN_ID.test(id)) throw new Error(`not a plugin id: ${id}`)
  await moveToTrash(fs, joinPath(PLUGINS_DIR, id))
}
