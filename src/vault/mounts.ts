import {
  VaultFsError,
  type Entry,
  type Stat,
  type VaultFS,
  type VaultPath,
  type WriteOptions,
} from '@/platform/types'
import { COURSES_DIR } from './course-format'
import { normalizeNewPath, normalizePath, pathKey } from './paths'
import { QUESTIONS_DIR } from './question-format'

// Content mounted from elsewhere (a class's publication) shown inside the vault's own folders,
// read-only, without ever being written into the vault.
//
//   a mount's file 'courses/<rest>'    appears as 'courses/<mount folder>/<rest>'
//   a mount's file 'questions/<rest>'  appears as 'questions/<mount folder>/<rest>'
//
// A course is only found at courses/<folder>/course.md (course-format.ts), so a mount carries at
// most one course: its course.md is 'courses/course.md'. Its question topics sit under
// questions/<mount folder>/, which the bank shows as a subject. Nothing else of a mount shows:
// not .studydom, not other folders. The vault's own folder of the same name wins.

/** The folders a mount's files may go in, as the vault names them. */
export const MOUNT_AREAS = [COURSES_DIR, QUESTIONS_DIR] as const

export type MountArea = (typeof MOUNT_AREAS)[number]

/** Bounds on one mount, counted on the bytes it holds. */
export interface MountLimits {
  maxFiles: number
  maxFileBytes: number
  maxTotalBytes: number
}

export const MOUNT_LIMITS: MountLimits = {
  maxFiles: 5000,
  maxFileBytes: 16 * 1024 * 1024,
  maxTotalBytes: 256 * 1024 * 1024,
}

const MAX_ID_LENGTH = 128
const MAX_ORIGIN_LENGTH = 200
const ID_PATTERN = /^[A-Za-z0-9._-]+$/u
const VAULT_DATA_KEY = '.studydom'

/** Who a mount came from: texts the app does not read yet (organization and class ids). */
export interface MountOrigin {
  readonly organization: string
  readonly turma: string
}

export interface MountFileInfo {
  /** Relative to the mount: 'courses/…' or 'questions/…', NFC. */
  readonly path: string
  readonly size: number
}

/** A mount as stored, without its bytes. */
export interface MountManifest {
  readonly id: string
  readonly origin: MountOrigin
  /** The number of the class's publication this mount holds. */
  readonly publication: number
  /** The folder it shows as under courses/ and questions/. */
  readonly folder: string
  /**
   * When this version was stored (ms since the epoch); a new version always gets a larger one.
   * The mtime of everything the mount shows, so a stat stays the same until the mount changes.
   */
  readonly storedAt: number
  /** Sorted by path. */
  readonly files: readonly MountFileInfo[]
}

/** What a mount is given as, to be stored. */
export interface MountInput {
  readonly id: string
  readonly origin: MountOrigin
  readonly publication: number
  readonly folder: string
  /** Relative path → bytes. */
  readonly files: ReadonlyMap<string, Uint8Array>
}

/**
 * The mounts as the composition reads them; the device's mount store (src/platform/mounts) is
 * one. Each answer describes one version of a mount, whole.
 */
export interface MountSource {
  list(): Promise<MountManifest[]>
  /** The bytes of a file of the mount's current version, with that version's storedAt. */
  readFile(id: string, path: string): Promise<{ bytes: Uint8Array; storedAt: number } | null>
  /** Reports the ids of mounts stored, replaced or removed, here and in other tabs. */
  watch(onChange: (ids: string[]) => void): () => void
}

/** A source with no mount: a vault composed with it shows only itself. */
export const NO_MOUNTS: MountSource = {
  list: () => Promise.resolve([]),
  readFile: () => Promise.resolve(null),
  watch: () => () => undefined,
}

/**
 * `source` as the app reads it: a store that cannot answer shows no mounts (or not that file)
 * instead of failing, so the person's own vault never depends on a class's content being readable.
 */
export function mountsOrNone(source: MountSource): MountSource {
  return {
    list: () => source.list().catch(() => []),
    readFile: (id, path) => source.readFile(id, path).catch(() => null),
    watch(onChange) {
      try {
        return source.watch(onChange)
      } catch {
        return () => undefined
      }
    },
  }
}

/** Why a mount was refused: nothing of it was kept. */
export type MountProblem =
  | { kind: 'invalid'; field: 'id' | 'origin' | 'publication' | 'folder' }
  | { kind: 'unsafe-path'; path: string; detail: string }
  | { kind: 'too-many-files'; limit: number }
  /** `path` null: the files together. */
  | { kind: 'too-large'; path: string | null; limit: number }
  /** Another mount already shows a folder of that name (by case and Unicode form too). */
  | { kind: 'folder-taken'; folder: string; by: string }

export class MountError extends Error {
  readonly problem: MountProblem

  constructor(problem: MountProblem) {
    super(`mount refused: ${problem.kind}`)
    this.name = 'MountError'
    this.problem = problem
  }
}

/** The folder name, NFC, or null when the vault could not hold a folder of that name. */
function mountFolder(folder: string): string | null {
  try {
    const path = normalizeNewPath(folder)
    if (path === '' || path.includes('/') || pathKey(path) === VAULT_DATA_KEY) return null
    return path
  } catch {
    return null
  }
}

/**
 * Where a mount's file goes: its area and the rest of its path (NFC), or why it cannot be shown.
 * The rest is checked as a new vault path would be, so it can never leave the mount's folder.
 */
function placeOf(file: string): { area: MountArea; rest: string } | { refused: string } {
  let path: VaultPath
  try {
    path = normalizeNewPath(file)
  } catch (error) {
    return { refused: error instanceof Error ? error.message : 'invalid path' }
  }
  const names = path.split('/')
  const area = MOUNT_AREAS.find((name) => name === pathKey(names[0] ?? ''))
  if (area === undefined || names.length < 2) {
    return { refused: 'outside courses/ and questions/' }
  }
  if (names.some((name) => pathKey(name) === VAULT_DATA_KEY)) {
    return { refused: 'the vault’s own data folder' }
  }
  return { area, rest: names.slice(1).join('/') }
}

/**
 * The files of a mount that can be shown, by their path in the mount, and the paths that cannot:
 * unsafe or outside the areas, or two that would collide in a vault (by case, by Unicode form, a
 * file where a folder is). Both of a colliding pair are left out: neither is the right one.
 */
function sortFiles(paths: readonly string[]): {
  kept: Map<string, { area: MountArea; rest: string }>
  refused: Map<string, string>
} {
  const placed = new Map<string, { area: MountArea; rest: string }>()
  const refused = new Map<string, string>()
  for (const file of paths) {
    const place = placeOf(file)
    if ('refused' in place) refused.set(file, place.refused)
    else placed.set(file, place)
  }
  const byKey = new Map<string, string[]>()
  for (const [file, place] of placed) {
    const key = pathKey(`${place.area}/${place.rest}`)
    byKey.set(key, [...(byKey.get(key) ?? []), file])
  }
  for (const [file, place] of placed) {
    const key = pathKey(`${place.area}/${place.rest}`)
    if ((byKey.get(key)?.length ?? 0) > 1) {
      refused.set(file, 'another file differs only by case or Unicode form')
      continue
    }
    const names = key.split('/')
    for (let end = 1; end < names.length; end += 1) {
      const folder = names.slice(0, end).join('/')
      const blocker = byKey.get(folder)?.[0]
      if (blocker !== undefined) {
        refused.set(file, 'a file is where its folder would be')
        refused.set(blocker, 'a file where a folder is')
      }
    }
  }
  const kept = new Map([...placed].filter(([file]) => !refused.has(file)))
  return { kept, refused }
}

function fieldProblem(input: MountInput): MountProblem | null {
  if (
    typeof input.id !== 'string' ||
    input.id.length > MAX_ID_LENGTH ||
    !ID_PATTERN.test(input.id)
  ) {
    return { kind: 'invalid', field: 'id' }
  }
  const origin = [input.origin.organization, input.origin.turma]
  if (
    origin.some(
      (text) => typeof text !== 'string' || text === '' || text.length > MAX_ORIGIN_LENGTH,
    )
  ) {
    return { kind: 'invalid', field: 'origin' }
  }
  if (!Number.isSafeInteger(input.publication) || input.publication < 0) {
    return { kind: 'invalid', field: 'publication' }
  }
  if (mountFolder(input.folder) === null) return { kind: 'invalid', field: 'folder' }
  return null
}

/** A mount ready to keep: its folder and file paths in NFC, files sorted by path. */
export interface CheckedMount {
  readonly id: string
  readonly origin: MountOrigin
  readonly publication: number
  readonly folder: string
  readonly files: readonly { readonly path: string; readonly bytes: Uint8Array }[]
}

/**
 * Checks a mount before anything of it is kept, as every store must: its facts, every path (a
 * mount that would show anything outside its folder, or two files that would collide, is refused
 * whole) and the limits. Throws MountError.
 */
export function checkMount(input: MountInput, limits: MountLimits = MOUNT_LIMITS): CheckedMount {
  const field = fieldProblem(input)
  if (field !== null) throw new MountError(field)
  if (input.files.size > limits.maxFiles) {
    throw new MountError({ kind: 'too-many-files', limit: limits.maxFiles })
  }
  let total = 0
  for (const [path, bytes] of input.files) {
    if (bytes.byteLength > limits.maxFileBytes) {
      throw new MountError({ kind: 'too-large', path, limit: limits.maxFileBytes })
    }
    total += bytes.byteLength
  }
  if (total > limits.maxTotalBytes) {
    throw new MountError({ kind: 'too-large', path: null, limit: limits.maxTotalBytes })
  }
  const paths = [...input.files.keys()]
  const { refused } = sortFiles(paths)
  const first = paths.find((path) => refused.has(path))
  if (first !== undefined) {
    throw new MountError({ kind: 'unsafe-path', path: first, detail: refused.get(first) ?? '' })
  }
  const files = [...input.files]
    .map(([path, bytes]) => ({ path: path.normalize('NFC'), bytes: new Uint8Array(bytes) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  return {
    id: input.id,
    origin: { organization: input.origin.organization, turma: input.origin.turma },
    publication: input.publication,
    folder: input.folder.normalize('NFC'),
    files,
  }
}

/** The key two mount folders collide by, as two folders of a vault would. */
export function mountFolderKey(folder: string): string {
  return pathKey(folder)
}

/** Why something of a mount does not show. */
export type MountConflict =
  /** A folder (or file) of the vault holds the place: the vault's own wins. */
  | { kind: 'vault'; mount: string; path: VaultPath }
  /** Another mount (`other`) already shows a folder of that name. */
  | { kind: 'mount'; mount: string; path: VaultPath; other: string }
  /** A file the composition will not show; `file` null: the mount's folder name itself. */
  | { kind: 'refused'; mount: string; file: string | null }

/** Where a mounted path comes from. */
export interface MountPlace {
  readonly id: string
  readonly origin: MountOrigin
  readonly publication: number
  readonly folder: string
}

/** What the mounts show at one moment (see MountedVaultFS.shown). */
export interface MountsShown {
  /** The folders the mounts show ('courses/<folder>', 'questions/<folder>'), each with its mount. */
  readonly roots: ReadonlyMap<VaultPath, MountPlace>
  /**
   * The ids and versions of the mounts kept: it changes whenever one is stored, replaced or
   * removed (also one that shows nothing). '' when there is none.
   */
  readonly fingerprint: string
}

/**
 * The vault with the mounts shown inside it: VaultFS for reading both, writing the vault only.
 * Every change under a mounted path fails with VaultFsError('read-only').
 */
export interface MountedVaultFS extends VaultFS {
  /** What of the mounts does not show right now, and why. */
  conflicts(): Promise<MountConflict[]>
  /** The mount that shows `path`, or null for the vault's own paths. */
  mountAt(path: VaultPath): Promise<MountPlace | null>
  /** The folders the mounts show now, and a fingerprint of their versions, from one reading. */
  shown(): Promise<MountsShown>
}

type MountedNode =
  | { kind: 'dir'; path: VaultPath; stat: Stat; mount: MountManifest }
  | { kind: 'file'; path: VaultPath; stat: Stat; mount: MountManifest; source: string }

interface Layout {
  /** Every mounted path that shows, by its exact path. */
  nodes: Map<VaultPath, MountedNode>
  /** The keys of the folders each mount shows as ('courses/<folder>'), to guard their subtrees. */
  roots: Map<string, MountManifest>
  /** The area folders that hold mounted content, by their exact path, and whether the vault has them. */
  areas: Map<VaultPath, { real: boolean }>
  conflicts: MountConflict[]
  /** The mounts it was made from. */
  manifests: readonly MountManifest[]
}

const AREA_STAT: Stat = { size: 0, mtime: 0 }

function placeOfManifest(manifest: MountManifest): MountPlace {
  return {
    id: manifest.id,
    origin: manifest.origin,
    publication: manifest.publication,
    folder: manifest.folder,
  }
}

function byPath(a: { path: string }, b: { path: string }): number {
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0
}

function isUnder(key: string, root: string): boolean {
  return key === root || key.startsWith(`${root}/`)
}

function readOnly(path: VaultPath): VaultFsError {
  return new VaultFsError('read-only', path, { detail: 'mounted content' })
}

function readOnlyArea(path: VaultPath): VaultFsError {
  return new VaultFsError('read-only', path, { detail: 'it holds mounted content' })
}

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

/** The area a vault path is in or is, by its first name; null for the rest of the vault. */
function areaOf(path: VaultPath): MountArea | null {
  const first = pathKey(path.split('/')[0] ?? '')
  return MOUNT_AREAS.find((area) => area === first) ?? null
}

/**
 * Shows the mounts of `source` inside `fs`, and writes only what is asked of the vault, so it may
 * wrap any vault (the index's, a reading screen's). Each call reads the mounts and the vault's area
 * folders afresh, except while someone watches the view (the index does): then the layout is kept
 * between calls and dropped at every change the watch reports (of the vault or of the mounts) and
 * at every change made through the view, so a scan of many mounted files reads the layout once
 * instead of once per file.
 */
export function composeMounts(fs: VaultFS, source: MountSource): MountedVaultFS {
  /** How many watch this view: while some do, `kept` holds the layout until a change. */
  let watching = 0
  let kept: Promise<Layout | null> | null = null
  const forget = () => {
    kept = null
  }

  async function layout(manifests: readonly MountManifest[]): Promise<Layout> {
    const result: Layout = {
      nodes: new Map(),
      roots: new Map(),
      areas: new Map(),
      conflicts: [],
      manifests,
    }
    const root = await fs.list('')
    const shown = new Map<string, string>()
    const areaNames = new Map<MountArea, { name: VaultPath; real: 'dir' | 'file' | null }>()
    const childKeys = new Map<MountArea, Set<string>>()
    for (const area of MOUNT_AREAS) {
      const entry = root.find((item) => pathKey(item.path) === area)
      areaNames.set(area, { name: entry?.path ?? area, real: entry?.kind ?? null })
    }
    const ordered = [...manifests].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    for (const manifest of ordered) {
      const folder = mountFolder(manifest.folder)
      if (folder === null) {
        result.conflicts.push({ kind: 'refused', mount: manifest.id, file: null })
        continue
      }
      const { kept, refused } = sortFiles(manifest.files.map((file) => file.path))
      for (const file of refused.keys()) {
        result.conflicts.push({ kind: 'refused', mount: manifest.id, file })
      }
      const sizes = new Map(manifest.files.map((file) => [file.path, file.size]))
      for (const area of MOUNT_AREAS) {
        const files = [...kept].filter(([, place]) => place.area === area)
        if (files.length === 0) continue
        const areaFolder = areaNames.get(area) ?? { name: area, real: null }
        const top = `${areaFolder.name}/${folder}`
        const topKey = pathKey(top)
        if (areaFolder.real === 'file') {
          result.conflicts.push({ kind: 'vault', mount: manifest.id, path: top })
          continue
        }
        if (areaFolder.real === 'dir' && !childKeys.has(area)) {
          const children = await fs.list(areaFolder.name)
          childKeys.set(area, new Set(children.map((child) => pathKey(child.path))))
        }
        if (childKeys.get(area)?.has(topKey) === true) {
          result.conflicts.push({ kind: 'vault', mount: manifest.id, path: top })
          continue
        }
        const other = shown.get(topKey)
        if (other !== undefined) {
          result.conflicts.push({ kind: 'mount', mount: manifest.id, path: top, other })
          continue
        }
        shown.set(topKey, manifest.id)
        result.roots.set(topKey, manifest)
        result.areas.set(areaFolder.name, { real: areaFolder.real === 'dir' })
        // Folders have size 0 and mtime 0, as every VaultFS gives them (the index tells a folder
        // from a file by that).
        const dirStat: Stat = AREA_STAT
        result.nodes.set(top, { kind: 'dir', path: top, stat: dirStat, mount: manifest })
        for (const [file, place] of files) {
          const names = place.rest.split('/')
          for (let end = 1; end < names.length; end += 1) {
            const dir = `${top}/${names.slice(0, end).join('/')}`
            if (!result.nodes.has(dir)) {
              result.nodes.set(dir, { kind: 'dir', path: dir, stat: dirStat, mount: manifest })
            }
          }
          const path = `${top}/${place.rest}`
          const stat = { size: sizes.get(file) ?? 0, mtime: manifest.storedAt }
          result.nodes.set(path, { kind: 'file', path, stat, mount: manifest, source: file })
        }
      }
    }
    return result
  }

  /** The layout now: kept while the view is watched (see composeMounts), read afresh otherwise. */
  function current(): Promise<Layout | null> {
    if (kept !== null) return kept
    const reading = source
      .list()
      .then((manifests) => (manifests.length === 0 ? null : layout(manifests)))
    if (watching > 0) {
      kept = reading
      // A layout that could not be read is not kept: the next call tries again.
      reading.catch(() => {
        if (kept === reading) kept = null
      })
    }
    return reading
  }

  /** The layout when `path` may touch a mount; null when it is the vault's alone. */
  function layoutFor(path: VaultPath): Promise<Layout | null> {
    if (path !== '' && areaOf(path) === null) return Promise.resolve(null)
    return current()
  }

  /** Runs a change of the vault made through the view; the kept layout goes with it. */
  async function changing<T>(change: () => Promise<T>): Promise<T> {
    try {
      return await change()
    } finally {
      forget()
    }
  }

  function mountedRoot(found: Layout, path: VaultPath): MountManifest | null {
    const key = pathKey(path)
    for (const [root, manifest] of found.roots) if (isUnder(key, root)) return manifest
    return null
  }

  /**
   * Throws when a change would touch mounted content. `from`: what is moved or removed; an area
   * folder holding mounts is refused too, since the mounted content would not go along. `to`: what
   * is created; an area folder only the mounts make is a folder in the way, as in a vault.
   */
  function guardChange(found: Layout | null, path: VaultPath, role: 'from' | 'to'): void {
    if (found === null) return
    if (mountedRoot(found, path) !== null) throw readOnly(path)
    const key = pathKey(path)
    for (const [area, info] of found.areas) {
      if (pathKey(area) !== key) continue
      if (role === 'from') throw readOnlyArea(path)
      if (!info.real) throw new VaultFsError('exists', path, { detail: 'a folder' })
    }
  }

  function entryOf(node: MountedNode | { path: VaultPath; kind: 'dir'; stat: Stat }): Entry {
    return { path: node.path, kind: node.kind, ...node.stat }
  }

  async function list(dir: VaultPath, opts?: { recursive?: boolean }): Promise<Entry[]> {
    const path = normalizePath(dir)
    const found = await layoutFor(path)
    if (found === null) return fs.list(dir, opts)
    const recursive = opts?.recursive === true
    const within = (candidate: VaultPath) => (path === '' ? true : candidate.startsWith(`${path}/`))
    const depth = path === '' ? 1 : path.split('/').length + 1
    const fits = (candidate: VaultPath) =>
      within(candidate) && (recursive || candidate.split('/').length === depth)

    const node = found.nodes.get(path)
    if (node !== undefined) {
      if (node.kind === 'file') throw new VaultFsError('not-found', path)
      return [...found.nodes.values()]
        .filter((item) => fits(item.path))
        .map(entryOf)
        .sort(byPath)
    }
    const area = found.areas.get(path)
    if (path !== '' && area === undefined) return fs.list(dir, opts)

    const real = area?.real === false ? [] : await fs.list(dir, opts)
    const extra: Entry[] = []
    if (path === '') {
      for (const [name, info] of found.areas) {
        if (!info.real) extra.push({ path: name, kind: 'dir', ...AREA_STAT })
      }
    }
    for (const item of found.nodes.values()) if (fits(item.path)) extra.push(entryOf(item))
    return [...real, ...extra.filter((item) => fits(item.path))].sort(byPath)
  }

  async function stat(path: VaultPath): Promise<Stat | null> {
    const normalized = normalizePath(path)
    const found = await layoutFor(normalized)
    const node = found?.nodes.get(normalized)
    if (node !== undefined) return node.stat
    if (found?.areas.get(normalized)?.real === false) return AREA_STAT
    return fs.stat(path)
  }

  async function readBytes(path: VaultPath): Promise<{ bytes: Uint8Array; stat: Stat }> {
    const normalized = normalizePath(path)
    const found = await layoutFor(normalized)
    const node = found?.nodes.get(normalized)
    if (node === undefined) {
      if (found?.areas.get(normalized)?.real === false) {
        throw new VaultFsError('not-found', normalized)
      }
      return fs.readBytes(path)
    }
    if (node.kind === 'dir') throw new VaultFsError('not-found', normalized)
    // One read of the store: the bytes and their stat come from the same version.
    const file = await source.readFile(node.mount.id, node.source)
    if (file === null) throw new VaultFsError('not-found', normalized)
    return {
      bytes: new Uint8Array(file.bytes),
      stat: { size: file.bytes.byteLength, mtime: file.storedAt },
    }
  }

  return {
    list,
    stat,
    readBytes,

    async readText(path) {
      const { bytes, stat: found } = await readBytes(path)
      try {
        return { text: decoder.decode(bytes), stat: found }
      } catch (error) {
        throw new VaultFsError('io', normalizePath(path), {
          detail: 'the file is not UTF-8 text',
          cause: error,
        })
      }
    },

    async write(path: VaultPath, data: string | Uint8Array, opts?: WriteOptions) {
      const normalized = normalizePath(path)
      guardChange(await layoutFor(normalized), normalized, 'to')
      return changing(() => fs.write(path, data, opts))
    },

    async rename(from, to) {
      const moved = normalizePath(from)
      const target = normalizePath(to)
      const [fromLayout, toLayout] = await Promise.all([layoutFor(moved), layoutFor(target)])
      guardChange(fromLayout, moved, 'from')
      guardChange(toLayout, target, 'to')
      return changing(() => fs.rename(from, to))
    },

    async remove(path) {
      const normalized = normalizePath(path)
      guardChange(await layoutFor(normalized), normalized, 'from')
      return changing(() => fs.remove(path))
    },

    watch(onChange) {
      watching += 1
      // The kept layout goes before anyone hears of the change, so what they read next is new.
      const stopVault = fs.watch((paths) => {
        forget()
        onChange(paths)
      })
      const stopMounts = source.watch(() => {
        forget()
        onChange([...MOUNT_AREAS])
      })
      let stopped = false
      return () => {
        if (stopped) return
        stopped = true
        stopVault()
        stopMounts()
        watching -= 1
        if (watching === 0) forget()
      }
    },

    async conflicts() {
      return (await current())?.conflicts ?? []
    },

    async mountAt(path) {
      const normalized = normalizePath(path)
      const found = await layoutFor(normalized)
      const manifest = found === null ? null : mountedRoot(found, normalized)
      return manifest === null ? null : placeOfManifest(manifest)
    },

    async shown() {
      const found = await current()
      const roots = new Map<VaultPath, MountPlace>()
      if (found === null) return { roots, fingerprint: '' }
      for (const node of found.nodes.values()) {
        // A mount's top folders are the dirs whose parent is an area folder.
        if (node.kind === 'dir' && node.path.split('/').length === 2) {
          roots.set(node.path, placeOfManifest(node.mount))
        }
      }
      const fingerprint = [...found.manifests]
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((manifest) => `${manifest.id}\u0000${String(manifest.storedAt)}`)
        .join('\n')
      return {
        roots: new Map([...roots].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
        fingerprint,
      }
    },
  }
}
