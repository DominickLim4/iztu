import type { VaultPath } from '@/platform/types'

// Where Fontes lives in the address bar: '#/fontes' is the page of every guide, '#/fontes/<name>'
// one guide, by the name of its file in fontes/ (without '.md'). Light: the definition imports it.

export const SOURCES_ID = 'references'
export const SOURCES_SLUG = 'fontes'
/** SOURCES_DIR of '@/vault/sources-format', written out: that file brings the guide reader. */
export const SOURCES_FOLDER = 'fontes'

/** A guide, by its file's name; null for the page of every guide. */
export interface SourcesLocation {
  guide: string | null
}

export const SOURCES_HOME: SourcesLocation = { guide: null }

function isGuideName(name: string): boolean {
  return name.trim() !== '' && !/[/\\]/u.test(name) && name !== '.' && name !== '..'
}

export function parseSourcesPlace(path: readonly string[]): SourcesLocation {
  const [name, ...rest] = path
  if (name === undefined || rest.length > 0 || !isGuideName(name)) return SOURCES_HOME
  return { guide: name.normalize('NFC') }
}

export function formatSourcesPlace(location: SourcesLocation): {
  path: readonly string[]
  query: ''
} {
  return { path: location.guide === null ? [] : [location.guide], query: '' }
}

/** The guide's file. */
export function guidePath(name: string): VaultPath {
  return `${SOURCES_FOLDER}/${name}.md`
}

/** The guide a file of fontes/ is, by its name; null for any other file. */
export function sourcesOfPath(path: VaultPath): SourcesLocation | null {
  const slash = path.indexOf('/')
  if (slash === -1 || path.slice(0, slash).toLowerCase() !== SOURCES_FOLDER) return null
  const name = path.slice(slash + 1)
  if (name.includes('/') || !/\.md$/iu.test(name)) return null
  const stem = name.slice(0, -'.md'.length)
  return isGuideName(stem) ? { guide: stem } : null
}
