import { ulid } from 'ulid'
import type { Stat, VaultFS, VaultPath } from '@/platform/types'
import { isVaultFsError } from '@/platform/types'
import { createWithUniqueName, noteFileName, splitExtension } from './names'
import { joinPath, pathKey } from './paths'
import { sectionOf, updateSettingsFile, type JsonObject } from './settings'
import {
  SOURCE_LIMITS,
  SOURCES_DIR,
  guideNameOf,
  guideText,
  parseSourceGuide,
  type GuideInput,
  type SourceGuide,
} from './sources-format'

// Fontes in the vault: the guides of fontes/ (one Markdown file each, see ./sources-format), read
// from the files themselves, created as new files, and edited over the version read. A guide the
// app writes is always a new file (`ifUnchanged: null`) or the file as it was read
// (`ifUnchanged: <stat>`): a change made meanwhile elsewhere is read again and the edit applied to
// it, never written over. The vault's settings remember that the ready-made guides were offered
// (`{ "sources": { "seeded": 1 } }`), so a guide the person deleted is not created again.

export interface GuideFile {
  path: VaultPath
  stat: Stat
  guide: SourceGuide
}

export interface GuideShelf {
  /** By `order`, then by title. */
  guides: GuideFile[]
  /** Markdown files of fontes/ that are not guides, or could not be read. */
  others: { path: VaultPath; reason: 'not-a-guide' | 'too-large' | 'unreadable' }[]
}

function byOrder(a: GuideFile, b: GuideFile): number {
  const order =
    (a.guide.order ?? Number.MAX_SAFE_INTEGER) - (b.guide.order ?? Number.MAX_SAFE_INTEGER)
  return order !== 0 ? order : a.guide.title.localeCompare(b.guide.title, 'pt-BR')
}

/** Whether `path` is a file a guide can be: a Markdown file right inside fontes/. */
export function isGuidePath(path: VaultPath): boolean {
  const slash = path.indexOf('/')
  return (
    slash !== -1 &&
    pathKey(path.slice(0, slash)) === pathKey(SOURCES_DIR) &&
    !path.slice(slash + 1).includes('/') &&
    /\.md$/iu.test(path)
  )
}

/** Reads one guide; null when the file is not one (or is gone). */
export async function readGuide(fs: VaultFS, path: VaultPath): Promise<GuideFile | null> {
  try {
    const { text, stat } = await fs.readText(path)
    if (text.length > SOURCE_LIMITS.maxFileSize) return null
    const guide = parseSourceGuide(text, guideNameOf(path))
    return guide === null ? null : { path, stat, guide }
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return null
    throw error
  }
}

/** The guides of fontes/, read from their files. */
export async function readGuides(fs: VaultFS): Promise<GuideShelf> {
  let entries: Awaited<ReturnType<VaultFS['list']>>
  try {
    entries = await fs.list(SOURCES_DIR)
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return { guides: [], others: [] }
    throw error
  }
  const files = entries.filter((entry) => entry.kind === 'file' && /\.md$/iu.test(entry.path))
  const shelf: GuideShelf = { guides: [], others: [] }
  const read = await Promise.all(
    files.map(async (entry) => {
      if (entry.size > SOURCE_LIMITS.maxFileSize)
        return { path: entry.path, reason: 'too-large' as const }
      try {
        return (
          (await readGuide(fs, entry.path)) ?? { path: entry.path, reason: 'not-a-guide' as const }
        )
      } catch {
        return { path: entry.path, reason: 'unreadable' as const }
      }
    }),
  )
  for (const item of read) {
    if ('guide' in item) shelf.guides.push(item)
    else shelf.others.push(item)
  }
  shelf.guides.sort(byOrder)
  return shelf
}

/** Creates a guide in fontes/, named after its title (numbered when the name is taken). */
export async function createGuide(
  fs: VaultFS,
  input: GuideInput,
  options: { now?: Date } = {},
): Promise<VaultPath> {
  const now = options.now ?? new Date()
  const text = guideText(input, { id: ulid(now.getTime()) })
  const name = noteFileName(input.title) ?? 'Fontes.md'
  return createWithUniqueName(fs, SOURCES_DIR, splitExtension(name), async (path) => {
    await fs.write(path, text, { ifUnchanged: null })
    return path
  })
}

export type GuideEditResult =
  | { status: 'saved'; stat: Stat }
  /** The file is no longer there; nothing written. */
  | { status: 'missing' }
  /** The file kept changing under every attempt; nothing written. */
  | { status: 'changed' }

const MAX_ATTEMPTS = 3

/**
 * Applies `edit` to the guide at `path` over the version just read, again over a newer version when
 * the file changed meanwhile. `edit` may throw (SourceEditError when the link it edits is gone):
 * nothing is written then.
 */
export async function editGuide(
  fs: VaultFS,
  path: VaultPath,
  edit: (text: string) => string,
): Promise<GuideEditResult> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let read: { text: string; stat: Stat }
    try {
      read = await fs.readText(path)
    } catch (error) {
      if (isVaultFsError(error, 'not-found')) return { status: 'missing' }
      throw error
    }
    const next = edit(read.text)
    if (next === read.text) return { status: 'saved', stat: read.stat }
    try {
      return { status: 'saved', stat: await fs.write(path, next, { ifUnchanged: read.stat }) }
    } catch (error) {
      if (isVaultFsError(error, 'not-found') || isVaultFsError(error, 'exists')) {
        return { status: 'missing' }
      }
      if (!isVaultFsError(error, 'changed')) throw error
    }
  }
  return { status: 'changed' }
}

// ---- the ready-made guides ----------------------------------------------------------------------

/** One of the ready-made guides: its file's name and what it holds. */
export interface SeedGuide extends GuideInput {
  /** The file's name in fontes/, without '.md'; a guide is never written over a taken name. */
  file: string
}

/** Whether the vault's settings say the ready-made guides were already offered. */
export function seededOf(file: JsonObject): boolean {
  return sectionOf(file, 'sources')['seeded'] !== undefined
}

/** Remembers, in the vault's settings, that the ready-made guides were offered. */
export async function markSeeded(fs: VaultFS): Promise<void> {
  await updateSettingsFile(fs, (file) => {
    if (seededOf(file)) return { next: null, result: undefined }
    return {
      next: { ...file, sources: { ...sectionOf(file, 'sources'), seeded: 1 } },
      result: undefined,
    }
  })
}

export interface SeedResult {
  created: VaultPath[]
  /** The ready-made guides whose name was taken in fontes/: left as they are. */
  skipped: string[]
}

/**
 * Writes the ready-made guides into fontes/, each as a new file; a name that is taken (any case or
 * Unicode form) is skipped, never written over. Then remembers they were offered.
 */
export async function seedGuides(
  fs: VaultFS,
  seeds: readonly SeedGuide[],
  options: { now?: Date } = {},
): Promise<SeedResult> {
  const now = options.now ?? new Date()
  const result: SeedResult = { created: [], skipped: [] }
  let taken: Set<string>
  try {
    taken = new Set((await fs.list(SOURCES_DIR)).map((entry) => pathKey(entry.path)))
  } catch (error) {
    if (!isVaultFsError(error, 'not-found')) throw error
    taken = new Set()
  }
  for (const [index, seed] of seeds.entries()) {
    const path = joinPath(SOURCES_DIR, `${seed.file}.md`)
    if (taken.has(pathKey(path))) {
      result.skipped.push(seed.file)
      continue
    }
    // Ids in the seeds' order, each its own even within one millisecond.
    const text = guideText(seed, { id: ulid(now.getTime() + index) })
    try {
      await fs.write(path, text, { ifUnchanged: null })
      result.created.push(path)
      taken.add(pathKey(path))
    } catch (error) {
      if (!isVaultFsError(error, 'exists')) throw error
      result.skipped.push(seed.file)
    }
  }
  await markSeeded(fs)
  return result
}
