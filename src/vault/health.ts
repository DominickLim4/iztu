import type { VaultPath } from '@/platform/types'
import { ContributionError, type AreaFinding, type DomainContribution } from './contrib'
import type { NoteRecord } from './indexer/record'
import { basename } from './paths'

// The vault's health: what to tidy, derived from what the index already knows (no file is read for
// it, nothing is written). A pure function over plain facts, so the index's worker computes it and
// the screens only show it.
//
// The rules of the core:
// - broken link: a wikilink of a note that resolves to no file (the vault's link rule). The notes
//   whose module checks their links on its own screen are left out (HealthContribution.ownLinks: a
//   course's outline, a roadmap, whose items pointing to nothing Roadmaps reports as its own kind).
// - orphan note: a plain note with no link out to another file and no link in from another note.
//   A link to itself or to nothing does not count. Left out: notes that live by their date (the
//   daily notes) or on a screen of their own (every note a module keeps, HealthContribution
//   .ownsNote), a note the index could not read (its links are unknown) and an empty one (listed as
//   an empty file instead).
// - cards: a card block that cannot be reviewed; a card id written in more than one note (one
//   card, several sources: a copied block or a conflict copy).
// - empty file: any file of 0 bytes (folders and the vault's own files aside).
// Then the kinds the modules declare, in the order of their list (src/vault/contrib/list.ts), each
// with the findings its module hands (HealthContribution.findings).
//
// A note a module keeps is otherwise checked as any note is: its links (unless its role keeps
// them), its card blocks and its emptiness.

const CORE_KINDS = ['broken-link', 'orphan', 'broken-card', 'duplicate-card', 'empty-file'] as const
export type CoreHealthKind = (typeof CORE_KINDS)[number]
/** A kind of finding: one of the core's, or one a module declares (HealthContribution.kinds). */
export type HealthKind = string
/** The kinds of finding of the core, in the order the report lists them (the modules' come after). */
export const HEALTH_KINDS: readonly HealthKind[] = CORE_KINDS

/**
 * What a note is, for the orphan rule: 'note' is a plain note of the person's, 'daily' a daily
 * note; any other role is a module's own (HealthContribution.ownsNote), a note that lives on a
 * screen of its own.
 */
export type NoteRole = string

const DAILY = /^daily\/\d{4}-\d{2}-\d{2}\.md$/iu

/**
 * What the note at `path` is: a daily note by its place; else the role the first module that keeps
 * its place gives it; else the role the first module that keeps it by what it says (`record`, the
 * index's reading of it) gives it; else a plain note.
 */
export function noteRole(
  path: VaultPath,
  record: NoteRecord | undefined,
  modules: readonly DomainContribution[],
): NoteRole {
  if (DAILY.test(path)) return 'daily'
  for (const module of modules) {
    const role = module.health?.ownsNote?.place?.(path) ?? null
    if (role !== null) return role
  }
  if (record !== undefined) {
    for (const module of modules) {
      const role = module.health?.ownsNote?.record?.(record) ?? null
      if (role !== null) return role
    }
  }
  return 'note'
}

/** The roles whose links their module's own screen checks (HealthContribution.ownLinks). */
export function ownLinksOf(modules: readonly DomainContribution[]): ReadonlySet<NoteRole> {
  return new Set(modules.flatMap((module) => module.health?.ownLinks ?? []))
}

/**
 * Refuses modules that declare a kind of finding of the core's (the registry of contributions
 * checks the rest: the name, and one module per kind).
 */
export function checkHealthKinds(modules: readonly DomainContribution[]): void {
  for (const module of modules) {
    for (const kind of module.health?.kinds ?? []) {
      if (HEALTH_KINDS.includes(kind)) {
        throw new ContributionError(`"${module.id}" declares "${kind}", a kind of the core`)
      }
    }
  }
}

export interface HealthLink {
  target: string
  heading?: string
  embed: boolean
  /** 0-based line in the note's body. */
  line: number
  /** The file it points to now; null when nothing matches. */
  resolved: VaultPath | null
  /** The plain text around the link. */
  context: string
}

/** What the report needs of one note. */
export interface HealthNote {
  path: VaultPath
  role: NoteRole
  /** False when the index could not read it (its links and cards are unknown). */
  readable: boolean
  size: number
  links: HealthLink[]
  /** How many other notes link to it. */
  incoming: number
  /** Its valid cards' ids and lines. */
  cards: { id: string; line: number }[]
  brokenCards: { line: number; message: string }[]
}

/** What each module found: the kinds it declares, in order, and its findings of them. */
export interface AreaReport {
  kinds: readonly string[]
  findings: readonly AreaFinding[]
}

export interface HealthInput {
  notes: HealthNote[]
  /** Every file and folder of the vault, as the tree lists them. */
  files: { path: VaultPath; kind: 'file' | 'dir'; size: number }[]
  /** The roles whose links their module's own screen checks (see ownLinksOf). */
  ownLinks: ReadonlySet<NoteRole>
  /** What each module found, in the order of the modules. */
  areas: readonly AreaReport[]
}

/** A finding of a kind of the core. */
export type CoreFinding =
  | {
      kind: 'broken-link'
      path: VaultPath
      title: string
      target: string
      heading?: string
      embed: boolean
      line: number
      /** Which mention of this target in the note it is (0 for the first), case aside. */
      occurrence: number
      context: string
    }
  | { kind: 'orphan'; path: VaultPath; title: string }
  | { kind: 'broken-card'; path: VaultPath; title: string; line: number; message: string }
  | {
      kind: 'duplicate-card'
      id: string
      sources: { path: VaultPath; title: string; line: number }[]
    }
  | { kind: 'empty-file'; path: VaultPath; title: string }

/** A finding of the core's kinds, or of a kind a module declares. */
export type HealthFinding = CoreFinding | AreaFinding

/** Whether a finding is of one of the core's kinds (the others are a module's). */
export function isCoreFinding(finding: HealthFinding): finding is CoreFinding {
  return HEALTH_KINDS.includes(finding.kind)
}

export interface HealthGroup {
  kind: HealthKind
  count: number
  findings: HealthFinding[]
}

export interface HealthReport {
  /** Only the kinds with findings: the core's in HEALTH_KINDS order, then the modules'. */
  groups: HealthGroup[]
  /** Every finding of every group. */
  total: number
}

const byPath = (a: { path: VaultPath }, b: { path: VaultPath }) =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : 0

function titleOf(path: VaultPath): string {
  return basename(path).replace(/\.md$/iu, '')
}

const targetKey = (target: string) => target.normalize('NFC').toLowerCase()

function brokenLinks(note: HealthNote, ownLinks: ReadonlySet<NoteRole>): CoreFinding[] {
  if (ownLinks.has(note.role)) return []
  const seen = new Map<string, number>()
  const found: CoreFinding[] = []
  for (const link of note.links) {
    const key = targetKey(link.target)
    const occurrence = seen.get(key) ?? 0
    seen.set(key, occurrence + 1)
    if (link.resolved !== null) continue
    const finding: CoreFinding = {
      kind: 'broken-link',
      path: note.path,
      title: titleOf(note.path),
      target: link.target,
      embed: link.embed,
      line: link.line,
      occurrence,
      context: link.context,
    }
    if (link.heading !== undefined) finding.heading = link.heading
    found.push(finding)
  }
  return found.sort((a, b) => ('line' in a && 'line' in b ? a.line - b.line : 0))
}

function isOrphan(note: HealthNote): boolean {
  // Only a plain note: every other role lives by its date or on its own screen.
  if (note.role !== 'note') return false
  if (!note.readable || note.size === 0 || note.incoming > 0) return false
  return !note.links.some((link) => link.resolved !== null && link.resolved !== note.path)
}

function duplicateCards(notes: readonly HealthNote[]): CoreFinding[] {
  const sources = new Map<string, { path: VaultPath; title: string; line: number }[]>()
  for (const note of notes) {
    for (const card of note.cards) {
      const list = sources.get(card.id) ?? []
      list.push({ path: note.path, title: titleOf(note.path), line: card.line })
      sources.set(card.id, list)
    }
  }
  return [...sources]
    .filter(([, list]) => list.length > 1)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([id, list]) => ({ kind: 'duplicate-card', id, sources: list.sort(byPath) }))
}

/** The findings of each module, grouped by its kinds in their order; a kind it did not declare fails. */
function areaGroups(areas: readonly AreaReport[]): [string, HealthFinding[]][] {
  const groups: [string, HealthFinding[]][] = []
  for (const area of areas) {
    const own = new Map(area.kinds.map((kind) => [kind, [] as HealthFinding[]]))
    for (const finding of area.findings) {
      const list = own.get(finding.kind)
      if (list === undefined) {
        throw new ContributionError(
          `a finding of "${finding.kind}", a kind its module did not declare`,
        )
      }
      list.push(finding)
    }
    groups.push(...own)
  }
  return groups
}

/** What to tidy in the vault, by kind (see the rules at the top of this file). */
export function vaultHealth(input: HealthInput): HealthReport {
  const notes = [...input.notes].sort(byPath)
  const core: Record<CoreHealthKind, CoreFinding[]> = {
    'broken-link': notes.flatMap((note) => brokenLinks(note, input.ownLinks)),
    orphan: notes
      .filter(isOrphan)
      .map((note) => ({ kind: 'orphan', path: note.path, title: titleOf(note.path) })),
    'broken-card': notes.flatMap((note) =>
      note.brokenCards.map((card) => ({
        kind: 'broken-card' as const,
        path: note.path,
        title: titleOf(note.path),
        line: card.line,
        message: card.message,
      })),
    ),
    'duplicate-card': duplicateCards(notes),
    'empty-file': input.files
      .filter((file) => file.kind === 'file' && file.size === 0)
      .sort(byPath)
      .map((file) => ({ kind: 'empty-file', path: file.path, title: basename(file.path) })),
  }
  const groups = [
    ...CORE_KINDS.map((kind): [string, HealthFinding[]] => [kind, core[kind]]),
    ...areaGroups(input.areas),
  ]
    .filter(([, findings]) => findings.length > 0)
    .map(([kind, findings]) => ({ kind, count: findings.length, findings }))
  return { groups, total: groups.reduce((sum, group) => sum + group.count, 0) }
}
