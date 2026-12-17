import { z } from 'zod'

// A plugin's package, as it sits in the vault: `.studydom/plugins/<id>/plugin.json` and `main.js`.
// Pure checks, no I/O: the caller reads the two files and hands their bytes here. Everything in
// them was written by someone else and may have been changed by sync or another program, so every
// rule is checked before anything runs; a package that breaks one is refused with a reason the
// person can read (in Portuguese, as the app's interface).

export const MANIFEST_LIMITS = {
  /** plugin.json, in bytes. */
  manifestBytes: 16 * 1024,
  /** main.js, in bytes. */
  codeBytes: 1024 * 1024,
  pluginsPerVault: 20,
  name: 60,
  description: 280,
  /** Folders in one of notesRead and notesWrite. */
  folders: 50,
  folderLength: 200,
  blocks: 20,
} as const

/** The folder name of a plugin, and its id. */
export const PLUGIN_ID = /^[a-z][a-z0-9-]{1,39}$/u

/** The folder of the app's own files in a vault, never reachable by a plugin. */
const APP_FOLDER = '.studydom'

const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u

// eslint-disable-next-line no-control-regex -- control characters are what it looks for
const CONTROL = /[\u0000-\u001f\u007f]/u

// eslint-disable-next-line no-control-regex -- control characters are what it looks for
const DESCRIPTION_CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/u

/** The language word of a fenced block a plugin may draw (```contagem). */
export const BLOCK_LANGUAGE = /^[a-z0-9][a-z0-9_+#.-]{0,31}$/u

/**
 * What a plugin may do, as its manifest declares it. Anything not declared is refused. P1:
 * commands, panel, notesRead; P2: notesWrite, log, settings, home, blocks. A folder is a path
 * inside the vault; "" is the whole vault (never its .studydom folder).
 */
export interface PluginPermissions {
  commands?: true
  panel?: true
  notesRead?: string[]
  notesWrite?: string[]
  log?: true
  settings?: true
  home?: true
  blocks?: string[]
}

export interface PluginManifest {
  id: string
  name: string
  version: string
  apiVersion: 1
  description?: string
  permissions: PluginPermissions
}

export type ManifestCheck = { ok: true; manifest: PluginManifest } | { ok: false; reason: string }
export type CodeCheck = { ok: true; code: string } | { ok: false; reason: string }

/**
 * A folder of the vault as a plugin may name it: relative, segments without '.' or '..', no
 * backslash or drive, never the app's own folder (in any letter case: the file systems of a Mac
 * and of Windows do not tell them apart). "" is the whole vault.
 */
export function isPluginFolder(folder: string): boolean {
  if (folder === '') return true
  if (folder.length > MANIFEST_LIMITS.folderLength || CONTROL.test(folder)) return false
  if (/[\\:]/u.test(folder)) return false
  const segments = folder.split('/')
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    return false
  }
  return segments[0]?.toLowerCase() !== APP_FOLDER
}

/**
 * Whether a vault path lies in one of `folders` (a manifest's notesRead or notesWrite). The path
 * must be a plain vault path; the app's own folder is never inside.
 */
export function withinFolders(path: string, folders: readonly string[]): boolean {
  if (path === '' || !isPluginFolder(path)) return false
  return folders.some(
    (folder) =>
      isPluginFolder(folder) && (folder === '' || path === folder || path.startsWith(`${folder}/`)),
  )
}

const flag = z.boolean()
const folders = z.array(z.string().refine(isPluginFolder)).max(MANIFEST_LIMITS.folders)

const permissionsSchema = z.strictObject({
  commands: flag.optional(),
  panel: flag.optional(),
  notesRead: folders.optional(),
  notesWrite: folders.optional(),
  log: flag.optional(),
  settings: flag.optional(),
  home: flag.optional(),
  blocks: z.array(z.string().regex(BLOCK_LANGUAGE)).max(MANIFEST_LIMITS.blocks).optional(),
})

const manifestSchema = z.strictObject({
  id: z.string().regex(PLUGIN_ID),
  name: z
    .string()
    .max(MANIFEST_LIMITS.name)
    .refine((name) => name.trim() !== '' && !CONTROL.test(name)),
  version: z.string().max(64).regex(SEMVER),
  apiVersion: z.literal(1),
  description: z
    .string()
    .max(MANIFEST_LIMITS.description)
    .refine((text) => !DESCRIPTION_CONTROL.test(text))
    .optional(),
  permissions: permissionsSchema,
})

const FLAG_NAMES = ['commands', 'panel', 'log', 'settings', 'home'] as const

const FIELD_REASONS: Record<string, string> = {
  id: 'O "id" deve ter de 2 a 40 letras minúsculas, números ou hífens, começando por uma letra.',
  name: `O nome é obrigatório e tem até ${String(MANIFEST_LIMITS.name)} caracteres, sem caracteres de controle.`,
  version: 'A versão deve seguir o formato 1.2.3 (versão semântica).',
  apiVersion: 'O "apiVersion" deve ser 1.',
  description: `A descrição tem até ${String(MANIFEST_LIMITS.description)} caracteres.`,
  permissions: 'As permissões ("permissions") são obrigatórias e formam um objeto.',
}

function permissionReason(key: string): string {
  if ((FLAG_NAMES as readonly string[]).includes(key)) {
    return `A permissão "${key}" deve ser true ou false.`
  }
  if (key === 'notesRead' || key === 'notesWrite') {
    return (
      `A permissão "${key}" é uma lista de até ${String(MANIFEST_LIMITS.folders)} pastas do cofre: ` +
      'caminhos relativos, sem "." nem "..", sem barra invertida e fora de .studydom ("" é o cofre inteiro).'
    )
  }
  return (
    `A permissão "blocks" é uma lista de até ${String(MANIFEST_LIMITS.blocks)} linguagens de bloco ` +
    '(letras minúsculas, números e os sinais + # . _ -).'
  )
}

function reasonOf(issue: z.core.$ZodIssue): string {
  const [first, second] = issue.path
  if (issue.code === 'unrecognized_keys') {
    const keys = issue.keys.map((key) => `"${key}"`).join(', ')
    return first === 'permissions'
      ? `Permissão desconhecida: ${keys}.`
      : `Chave desconhecida no plugin.json: ${keys}.`
  }
  if (first === 'permissions' && typeof second === 'string') return permissionReason(second)
  return (typeof first === 'string' ? FIELD_REASONS[first] : undefined) ?? 'plugin.json inválido.'
}

function decode(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** Reads plugin.json; `folder` is the name of the plugin's folder, which must be its id. */
export function readManifest(bytes: Uint8Array, { folder }: { folder: string }): ManifestCheck {
  if (bytes.byteLength > MANIFEST_LIMITS.manifestBytes) {
    return {
      ok: false,
      reason: `O plugin.json passa de ${String(MANIFEST_LIMITS.manifestBytes / 1024)} KB.`,
    }
  }
  const text = decode(bytes)
  if (text === null) return { ok: false, reason: 'O plugin.json não está em UTF-8.' }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'O plugin.json não é um JSON válido.' }
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return { ok: false, reason: 'O plugin.json deve ser um objeto.' }
  }
  const parsed = manifestSchema.safeParse(json)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return { ok: false, reason: issue === undefined ? 'plugin.json inválido.' : reasonOf(issue) }
  }
  const { data } = parsed
  if (data.id !== folder) {
    return {
      ok: false,
      reason: `O "id" do plugin (${data.id}) deve ser igual ao nome da pasta dele.`,
    }
  }
  const permissions: PluginPermissions = {}
  for (const name of FLAG_NAMES) if (data.permissions[name] === true) permissions[name] = true
  for (const name of ['notesRead', 'notesWrite', 'blocks'] as const) {
    const list = data.permissions[name]
    if (list !== undefined) permissions[name] = [...new Set(list)]
  }
  const manifest: PluginManifest = {
    id: data.id,
    name: data.name,
    version: data.version,
    apiVersion: 1,
    permissions,
  }
  if (data.description !== undefined) manifest.description = data.description
  return { ok: true, manifest }
}

/** Reads main.js: within its size limit and valid UTF-8. */
export function readPluginCode(bytes: Uint8Array): CodeCheck {
  if (bytes.byteLength > MANIFEST_LIMITS.codeBytes) {
    return {
      ok: false,
      reason: `O main.js passa de ${String(MANIFEST_LIMITS.codeBytes / 1024 / 1024)} MB.`,
    }
  }
  const code = decode(bytes)
  return code === null ? { ok: false, reason: 'O main.js não está em UTF-8.' } : { ok: true, code }
}

/**
 * The hash consent is bound to: SHA-256 over plugin.json and main.js, in lower-case hexadecimal.
 * The length of plugin.json comes first (8 bytes, big-endian), so the boundary between the two
 * files is part of what is hashed and no byte can move from one to the other unnoticed.
 */
export async function pluginHash(
  manifestBytes: Uint8Array,
  codeBytes: Uint8Array,
): Promise<string> {
  const joined = new Uint8Array(8 + manifestBytes.byteLength + codeBytes.byteLength)
  new DataView(joined.buffer).setBigUint64(0, BigInt(manifestBytes.byteLength))
  joined.set(manifestBytes, 8)
  joined.set(codeBytes, 8 + manifestBytes.byteLength)
  const digest = await crypto.subtle.digest('SHA-256', joined)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
