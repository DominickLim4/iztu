import type { VaultPath } from '@/platform/types'
import { createLinkResolver, type LinkResolver, type ResolvedLink } from '@/vault/links'
import type { ExtEvent, LogEvent, CoreEvent } from '@/vault/log/events'
import type { ReviewKey } from '@/vault/review-format'
import type { CourseProgress } from '@/vault/log/course-progress'
import type { ProblemProgress } from '@/vault/log/progress'
import { basename } from '@/vault/paths'
import { isDefaultFolderAppearance, type FolderAppearance } from '@/vault/folder-appearance'
import type { AnalyzedLink } from './markdown'
import type { NoteRecord } from './record'
import { NoteSearch, type Searchable } from './search'
import type { Backlink, MountedFrom, NoteIssue, NoteListItem, NoteMeta, TreeEntry } from './types'

/** What the index holds for one note. */
export interface NoteEntry {
  size: number
  mtime: number
  /** Absent when the note could not be read or is too large; `issue` says which. */
  record?: NoteRecord
  issue?: NoteIssue
}

export function isNotePath(path: VaultPath): boolean {
  return path.toLowerCase().endsWith('.md')
}

export function titleOf(path: VaultPath): string {
  const name = basename(path)
  return isNotePath(name) ? name.slice(0, -'.md'.length) : name
}

/**
 * The title a note is shown by: its own `title` when it has one (a plain note whose file name
 * cannot hold its title, see NoteRecord.title), else its file name without '.md'.
 */
export function noteTitleOf(path: VaultPath, record: NoteRecord | undefined): string {
  return record?.title ?? titleOf(path)
}

export function byPath(a: VaultPath, b: VaultPath): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** The events of one log file, read when it had this stat. */
export interface LogFile {
  size: number
  mtime: number
  events: LogEvent[]
}

/** The mounts a picture shows: the folder each shows as ('courses/<folder>'), with its mount. */
export type MountRoots = ReadonlyMap<VaultPath, MountedFrom>

/**
 * The vault's own files and folders, as the page sees the tree: what a mount shows (a class's
 * content, read-only, see src/vault/mounts.ts) reaches Cursos and Questões through the index's
 * contributions, never the notes' tree, the link directory or the folder pickers, where it could be
 * renamed, moved or written into. An area folder only the mounts made ('courses', 'questions' with
 * nothing of the vault's own in it) goes with them.
 */
export function ownEntries(entries: readonly TreeEntry[]): TreeEntry[] {
  if (!entries.some((entry) => entry.mount !== undefined)) return [...entries]
  const own = entries.filter((entry) => entry.mount === undefined)
  const holding = new Set<VaultPath>()
  for (const entry of own) {
    const slash = entry.path.indexOf('/')
    if (slash > 0) holding.add(entry.path.slice(0, slash))
  }
  const areas = new Set(
    entries
      .filter((entry) => entry.mount !== undefined)
      .map((entry) => entry.path.slice(0, entry.path.indexOf('/'))),
  )
  return own.filter(
    (entry) => !(entry.kind === 'dir' && areas.has(entry.path) && !holding.has(entry.path)),
  )
}

/** The folder of `roots` that holds `path` (or is it), or null for the vault's own paths. */
export function rootOf(roots: MountRoots, path: VaultPath): VaultPath | null {
  if (roots.size === 0) return null
  for (const root of roots.keys()) {
    if (path === root || path.startsWith(`${root}/`)) return root
  }
  return null
}

/**
 * Resolution of every note's links against the current set of files, and the reverse map. A note
 * of a mount resolves its links among its mount's files only; a note of the vault among the vault's
 * own files first, then among the mounts' (so a mount never takes a link from the vault's own).
 */
export class LinkTable {
  private resolver: LinkResolver = createLinkResolver([])
  /** With mounts: the vault's own files, and each mount's files by its root. */
  private own: LinkResolver | null = null
  private mounted = new Map<VaultPath, LinkResolver>()
  private roots: MountRoots = new Map()
  private readonly resolved = new Map<VaultPath, (ResolvedLink | null)[]>()
  private readonly incoming = new Map<VaultPath, Set<VaultPath>>()

  resolve(target: string, from: VaultPath): ResolvedLink | null {
    // '[[#Heading]]' points into the note itself.
    if (target.trim() === '') return { path: from, ambiguous: false }
    if (this.own === null) return this.resolver.resolve(target, from)
    const root = rootOf(this.roots, from)
    if (root !== null) return this.mounted.get(root)?.resolve(target, from) ?? null
    return this.own.resolve(target, from) ?? this.resolver.resolve(target, from)
  }

  resolutions(path: VaultPath): readonly (ResolvedLink | null)[] {
    return this.resolved.get(path) ?? []
  }

  /** Re-resolves every note against a new set of files (and of mounts). */
  reset(
    files: Iterable<VaultPath>,
    notes: ReadonlyMap<VaultPath, NoteEntry>,
    contentChanged: ReadonlySet<VaultPath>,
    changed: Set<VaultPath>,
    roots: MountRoots = new Map(),
  ): void {
    const all = [...files]
    this.resolver = createLinkResolver(all)
    this.roots = roots
    this.mounted = new Map()
    this.own = null
    if (roots.size > 0) {
      const own: VaultPath[] = []
      const byRoot = new Map<VaultPath, VaultPath[]>([...roots.keys()].map((root) => [root, []]))
      for (const path of all) {
        const root = rootOf(roots, path)
        if (root === null) own.push(path)
        else byRoot.get(root)?.push(path)
      }
      this.own = createLinkResolver(own)
      for (const [root, paths] of byRoot) this.mounted.set(root, createLinkResolver(paths))
    }
    for (const [path, note] of notes) {
      this.set(path, note.record?.links ?? [], contentChanged.has(path), changed)
    }
  }

  /**
   * Resolves one note's links. Its backlinks' targets count as changed when its text changed
   * (contexts may differ) or when a link now points elsewhere.
   */
  set(
    path: VaultPath,
    links: readonly AnalyzedLink[],
    contentChanged: boolean,
    changed: Set<VaultPath>,
  ): void {
    const before = this.resolved.get(path) ?? []
    const after = links.map((link) => this.resolve(link.target, path))
    this.resolved.set(path, after)
    const oldTargets = new Set(before.flatMap((link) => (link === null ? [] : [link.path])))
    const newTargets = new Set(after.flatMap((link) => (link === null ? [] : [link.path])))
    for (const target of oldTargets) {
      if (!newTargets.has(target)) this.incoming.get(target)?.delete(path)
    }
    for (const target of newTargets) {
      const sources = this.incoming.get(target)
      if (sources === undefined) this.incoming.set(target, new Set([path]))
      else sources.add(path)
    }
    if (contentChanged) {
      changed.add(path)
      for (const target of [...oldTargets, ...newTargets]) changed.add(target)
      return
    }
    for (let index = 0; index < Math.max(before.length, after.length); index++) {
      const was = before[index] ?? null
      const now = after[index] ?? null
      if (was?.path !== now?.path) {
        changed.add(path)
        if (was !== null) changed.add(was.path)
        if (now !== null) changed.add(now.path)
      } else if (was?.ambiguous !== now?.ambiguous) {
        changed.add(path)
      }
    }
  }

  delete(path: VaultPath, changed: Set<VaultPath>): void {
    for (const link of this.resolved.get(path) ?? []) {
      if (link === null) continue
      this.incoming.get(link.path)?.delete(path)
      changed.add(link.path)
    }
    this.resolved.delete(path)
  }

  sources(target: VaultPath): VaultPath[] {
    return [...(this.incoming.get(target) ?? [])].sort(byPath)
  }
}

/** A folder's appearance file as last read (see folder-appearance.ts). */
export interface FolderLook {
  /** The file: '<folder>/.folder.json'. */
  path: VaultPath
  size: number
  mtime: number
  appearance: FolderAppearance
}

/** Everything the index knows about the vault at one moment. */
export class Picture {
  readonly entries = new Map<VaultPath, TreeEntry>()
  /** The appearance of each folder that has an appearance file, by the folder's path. */
  readonly looks = new Map<VaultPath, FolderLook>()
  readonly notes = new Map<VaultPath, NoteEntry>()
  search = new NoteSearch()
  readonly links = new LinkTable()
  /** Every readable log file under '.studydom/log', by path. */
  logs = new Map<VaultPath, LogFile>()
  /** What the log says about each problem id. */
  progress = new Map<string, ProblemProgress>()
  /**
   * Every event of the core in the log, merged: de-duplicated and ordered by (at, id). The `ext`
   * events of modules are not among them: nothing the core works out from the log sees them.
   */
  events: CoreEvent[] = []
  /** The `ext` events of the log, merged the same way: only the modules' queries read them. */
  ext: ExtEvent[] = []
  /** For each reviewed item, the ids of its review events: tells which items a log change moved. */
  reviewDigest = new Map<ReviewKey, string>()
  /** What the log says about lessons and activities. */
  courseProgress: CourseProgress = { lessonsDone: new Map(), activities: new Map() }
  /** The mounts shown, by the folder each shows as; empty when the vault shows none. */
  mounts: MountRoots = new Map()
  /** The fingerprint of the mounts' versions this picture was made with (MountsShown). */
  mountsFingerprint = ''
  private sortedTree: TreeEntry[] | null = null
  /**
   * What a batch of changes still owes when it stops halfway (a storage error): links to
   * re-resolve, notes whose links to resolve, paths to report. The next batch pays it.
   */
  filesChanged = false
  readonly contentChanged = new Set<VaultPath>()
  readonly changed = new Set<VaultPath>()

  files(): VaultPath[] {
    const files: VaultPath[] = []
    for (const entry of this.entries.values()) if (entry.kind === 'file') files.push(entry.path)
    return files
  }

  searchable(path: VaultPath): Searchable | undefined {
    const note = this.notes.get(path)
    return note === undefined
      ? undefined
      : { title: noteTitleOf(path, note.record), record: note.record }
  }

  treeChanged(): void {
    this.sortedTree = null
  }

  /** The mount that shows `path`; null for the vault's own paths. */
  mountOf(path: VaultPath): MountedFrom | null {
    const root = rootOf(this.mounts, path)
    return root === null ? null : (this.mounts.get(root) ?? null)
  }

  tree(): TreeEntry[] {
    this.sortedTree ??= [...this.entries.values()]
      .map((entry) => {
        const look = entry.kind === 'dir' ? this.looks.get(entry.path) : undefined
        const shown =
          look === undefined || isDefaultFolderAppearance(look.appearance)
            ? entry
            : { ...entry, appearance: look.appearance }
        const mount = this.mountOf(entry.path)
        return mount === null ? shown : { ...shown, mount }
      })
      .sort((a, b) => byPath(a.path, b.path))
    return this.sortedTree.map((entry) => {
      const copy: TreeEntry = { ...entry }
      if (entry.appearance !== undefined) copy.appearance = { ...entry.appearance }
      if (entry.mount !== undefined) copy.mount = { ...entry.mount }
      return copy
    })
  }

  meta(path: VaultPath): NoteMeta | null {
    const note = this.notes.get(path)
    if (note === undefined) return null
    const record = note.record
    const resolutions = this.links.resolutions(path)
    const meta: NoteMeta = {
      path,
      title: noteTitleOf(path, record),
      mtime: note.mtime,
      size: note.size,
      tags: [...(record?.tags ?? [])],
      headings: (record?.headings ?? []).map((heading) => ({ ...heading })),
      links: (record?.links ?? []).map((link, index) => {
        const resolved = resolutions[index] ?? null
        const result: NoteMeta['links'][number] = {
          target: link.target,
          embed: link.embed,
          resolved: resolved?.path ?? null,
          ambiguous: resolved?.ambiguous ?? false,
        }
        if (link.heading !== undefined) result.heading = link.heading
        return result
      }),
    }
    if (record?.id !== undefined) meta.id = record.id
    if (record?.marker !== undefined) meta.marker = { ...record.marker }
    if (record?.created !== undefined) meta.created = record.created
    const issue = note.issue ?? record?.issue
    if (issue !== undefined) meta.issue = { ...issue }
    return meta
  }

  /** The note at `path` as a list shows it (see NoteListItem); null when there is none. */
  listItem(path: VaultPath): NoteListItem | null {
    const note = this.notes.get(path)
    if (note === undefined) return null
    const item: NoteListItem = { path, title: noteTitleOf(path, note.record), mtime: note.mtime }
    const marker = note.record?.marker
    if (marker !== undefined) item.marker = { ...marker }
    const issue = note.issue ?? note.record?.issue
    if (issue !== undefined) item.issue = { ...issue }
    return item
  }

  backlinks(target: VaultPath): Backlink[] {
    const result: Backlink[] = []
    for (const source of this.links.sources(target)) {
      if (source === target) continue
      const links = this.notes.get(source)?.record?.links ?? []
      const resolutions = this.links.resolutions(source)
      links.forEach((link, index) => {
        if (resolutions[index]?.path !== target) return
        result.push({
          from: source,
          title: noteTitleOf(source, this.notes.get(source)?.record),
          context: link.context,
          mention: { ...link.mention },
        })
      })
    }
    return result
  }
}
