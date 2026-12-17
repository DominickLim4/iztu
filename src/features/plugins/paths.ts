import { PluginCallError, withinFolders } from '@/plugins'
import type { VaultPath } from '@/platform/types'
import { isValidName, pathKey } from '@/vault'

// The paths a plugin names, checked before anything is read. A plugin's path is text it chose: it
// is read as a plain vault path (relative, '/' between names, each name one the vault accepts) and
// refused when it climbs ('..'), starts at a root ('/', 'C:'), names the app's own folder
// (.studydom, in any case) or lies outside the folders the plugin may read. Only notes ('.md') are
// read. The checks come first; the vault is touched only with a path that passed them.

const APP_FOLDER = '.studydom'

/** The path, as the vault writes it (NFC); throws PluginCallError when it is not a plain path. */
function plainPath(raw: string, what: string): VaultPath {
  if (raw.startsWith('/') || raw.includes('\\') || /^[A-Za-z]:/u.test(raw)) {
    throw new PluginCallError('invalid', `${what} deve ser relativo à pasta do cofre: "${raw}".`)
  }
  const path = raw.normalize('NFC')
  const names = path.split('/')
  if (names.some((name) => name === '..' || name === '.')) {
    throw new PluginCallError('invalid', `${what} não pode ter "." nem "..": "${raw}".`)
  }
  if (!names.every((name) => isValidName(name))) {
    throw new PluginCallError('invalid', `${what} não é um caminho válido do cofre: "${raw}".`)
  }
  if (pathKey(names[0] ?? '') === APP_FOLDER) {
    throw new PluginCallError(
      'not-allowed',
      `A pasta ${APP_FOLDER} é do app: nenhum plugin a lê nem grava.`,
    )
  }
  return path
}

/** A note the plugin may read, by its notesRead folders; throws PluginCallError otherwise. */
export function readableNote(raw: string, notesRead: readonly string[]): VaultPath {
  const path = plainPath(raw, 'O caminho')
  if (!/\.md$/iu.test(path)) {
    throw new PluginCallError('invalid', `Só notas (.md) são lidas: "${raw}".`)
  }
  if (!withinFolders(path, notesRead)) {
    throw new PluginCallError('not-allowed', `"${raw}" fica fora das pastas que o plugin pode ler.`)
  }
  return path
}

/**
 * A folder the plugin may list or search: "" (the whole vault) or a folder inside one it may read;
 * throws PluginCallError otherwise.
 */
export function readableFolder(raw: string, notesRead: readonly string[]): VaultPath {
  if (raw === '') {
    if (notesRead.includes('')) return ''
    throw new PluginCallError('not-allowed', 'O plugin não pode ler o cofre inteiro.')
  }
  const folder = plainPath(raw.replace(/\/+$/u, ''), 'A pasta')
  if (!withinFolders(folder, notesRead)) {
    throw new PluginCallError('not-allowed', `"${raw}" fica fora das pastas que o plugin pode ler.`)
  }
  return folder
}

/** Whether a note found in the vault is one the plugin may see, inside `folder` ("" for all). */
export function isReadable(path: VaultPath, folder: VaultPath, notesRead: readonly string[]) {
  return (
    /\.md$/iu.test(path) &&
    withinFolders(path, notesRead) &&
    (folder === '' || path.startsWith(`${folder}/`))
  )
}

/**
 * A note the plugin may create or change, by its notesWrite folders; throws PluginCallError
 * otherwise. Reading a folder never lets a plugin write it.
 */
export function writableNote(raw: string, notesWrite: readonly string[]): VaultPath {
  const path = plainPath(raw, 'O caminho')
  if (!/\.md$/iu.test(path)) {
    throw new PluginCallError('invalid', `Só notas (.md) são gravadas: "${raw}".`)
  }
  if (!withinFolders(path, notesWrite)) {
    throw new PluginCallError(
      'not-allowed',
      `"${raw}" fica fora das pastas em que o plugin pode gravar.`,
    )
  }
  return path
}
