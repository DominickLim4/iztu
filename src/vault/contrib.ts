import type { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import type { NoteEntry } from '@/vault/indexer/picture'
import type { NoteRecord } from '@/vault/indexer/record'
import type { CatalogEntry, MountedFrom, TreeEntry } from '@/vault/indexer/types'
import type { CourseProgress } from '@/vault/log/course-progress'
import type { ExtEvent, CoreEvent, ReviewKind } from '@/vault/log/events'
import type { ProblemProgress } from '@/vault/log/progress'
import type { CardSource, ReviewKey, ReviewMemory } from '@/vault/review-format'

// The domain part of a module (architecture-b2b §3.3, B2): what the vault index answers for it,
// without the index's core naming the module. A module declares, in src/vault/contrib/<id>.ts, the
// queries it answers from a read-only view of the index; the light keys those queries are asked by
// live in src/vault/contrib/<id>-queries.ts, so a screen can ask without loading the reduction.
// Every place that creates an index (the worker on the web, the page on the desktop, Node in the
// MCP server) takes the same list, src/vault/contrib/list.ts.
//
// Rules, checked when a registry is made (createContributionRegistry): a module id, a query's name
// and the name of an `ext` kind follow NAME (the rule of the navigation's area ids and of the `ext`
// kinds of the log); a module is listed once; a query's name is used once in its module and the
// query belongs to the module that answers it; a module needs only listed modules, and never
// itself through a chain of needs; a kind of finding of Saúde dos dados follows NAME and is
// declared by one module only (none of the core's: the index checks that, see health.ts); a kind
// of item of the review queue (one the log's review events carry, by its type) is not the core's
// cards and is declared by one module only.

/** A module id, a query's name, the name part of an `ext` kind: a-z first, at most 40. */
export const CONTRIBUTION_NAME = /^[a-z][a-z0-9-]{0,39}$/u

declare const queryTypes: unique symbol

/**
 * The key of a query of a module: what a caller asks the index for, with the types of its
 * arguments (A) and of its answer (R). It carries no code of the module.
 */
export interface IndexQuery<A extends readonly unknown[], R> {
  readonly module: string
  readonly name: string
  /**
   * The shape of the answer, checked on the page when it comes from the worker (as the core's own
   * answers are): an answer that does not fit fails the call. Not checked in the same thread.
   */
  readonly result?: z.ZodType
  /** Types only: never set. */
  readonly [queryTypes]?: (...args: A) => R
}

/** A module id or a query's name that does not follow the rule, or a registry that breaks one. */
export class ContributionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ContributionError'
  }
}

function checkName(what: string, name: string): void {
  if (!CONTRIBUTION_NAME.test(name)) {
    throw new ContributionError(`${what} "${name}" is not a-z first, a-z, 0-9 or '-', at most 40`)
  }
}

/** The key of the query `name` of the module `module`. */
export function defineQuery<A extends readonly unknown[], R>(
  module: string,
  name: string,
  result?: z.ZodType,
): IndexQuery<A, R> {
  checkName('module', module)
  checkName('query', name)
  return Object.freeze(result === undefined ? { module, name } : { module, name, result })
}

/**
 * What the index's core hands a module's query, read-only and as of the moment it is asked. The
 * maps and lists are the index's own: a query reads them and never changes them.
 */
export interface IndexView {
  /** Every note, by path: its stat, and what was read of it (absent when it could not be). */
  notes(): ReadonlyMap<VaultPath, NoteEntry>
  /** Every file and folder outside .studydom, by path. */
  tree(): readonly TreeEntry[]
  /** Where a link written in the note at `from` leads; null when it leads nowhere. */
  readonly resolve: (target: string, from: VaultPath) => VaultPath | null
  /**
   * The mount that shows `path` (read-only content of a class, see src/vault/mounts.ts); null for
   * the vault's own paths.
   */
  readonly mountOf: (path: VaultPath) => MountedFrom | null
  /** The notes that link to `path`, by path (the note itself included when it links to itself). */
  incoming(path: VaultPath): readonly VaultPath[]
  /** Every event of the core in the log, by (at, id); no `ext` among them. */
  events(): readonly CoreEvent[]
  /**
   * The module's own `ext` events, by (at, id): those whose kind is '<id>.<name>' for a name the
   * module declares, with data its schema takes (as the schema gives it back). Every other `ext`
   * event (another module's, a name not declared, data the schema refuses) is left out.
   */
  ext(): readonly ExtEvent[]
  /** What the log says about each problem id, and about lessons and activities. */
  progress(): { problems: ReadonlyMap<string, ProblemProgress>; courses: CourseProgress }
  /**
   * The review state the core schedules the review queue by (see ReviewView): worked out by the
   * core and kept while the log, the cards and the review settings hold, the same for every
   * module that asks and for the queue.
   */
  review(): Promise<ReviewView>
  /** The answer of a query of this module or of a module it needs (any other is refused). */
  ask<A extends readonly unknown[], R>(query: IndexQuery<A, R>, ...args: A): Promise<R>
  /**
   * `compute()`, kept under `key` (the module's own) until the index changes: anything the index
   * learns of the vault or of the log makes it compute again. A computation that throws is not kept.
   */
  memo<T>(key: string, compute: () => T): T
}

/**
 * What a module reads of the review state, which stays the core's while the review queue is
 * (Revisão's queue, Estudar agora, the activity's forecast): the memory of what was reviewed, and
 * where each card is written. Read-only: both are the core's own.
 */
export interface ReviewView {
  /**
   * The FSRS memory of each card and problem after its reviews in the whole log, by review key
   * (reviewKey('card', id)); a card never reviewed, or no longer written anywhere, has none.
   */
  readonly memory: ReadonlyMap<ReviewKey, ReviewMemory>
  /** Every card id written in the vault: the notes and packs it is in, by path, then line. */
  readonly cards: ReadonlyMap<string, readonly CardSource[]>
}

/** A query a module answers: its key, the schema of its arguments, and how it is worked out. */
export interface QueryAnswer {
  readonly query: { readonly module: string; readonly name: string }
  /** Checks the arguments of every call (they may come from another thread). */
  readonly args: z.ZodType<readonly unknown[]>
  run(view: IndexView, args: readonly unknown[]): unknown
}

/**
 * How a module answers `query`: `args` checks the arguments (a call whose arguments it refuses
 * fails), `run` works the answer out from the view, with the arguments as `args` gave them back.
 */
export function answer<A extends readonly unknown[], R>(
  query: IndexQuery<A, R>,
  args: z.ZodType<A>,
  run: (view: IndexView, ...args: A) => R | Promise<R>,
): QueryAnswer {
  return {
    query: { module: query.module, name: query.name },
    args,
    // `args` is what the schema above gave back: of type A.
    run: (view, values) => run(view, ...(values as A)),
  }
}

/**
 * A finding of one of a module's kinds in Saúde dos dados: about one file of the vault (where it
 * opens), with whatever else the module tells of it (the screen says it with the module's texts).
 */
export interface AreaFinding {
  readonly kind: string
  readonly path: VaultPath
  readonly title: string
  readonly [field: string]: unknown
}

/**
 * What a module adds to Saúde dos dados (src/vault/health.ts): the kinds of finding it reports and
 * the notes that are its own. A note it keeps is never a loose note; the links of the roles in
 * `ownLinks` are checked by its own screen, so they are not listed as broken.
 */
export interface HealthContribution {
  /**
   * The kinds it reports, in the order the report lists them: after the core's, and after those of
   * the modules listed before it. Each follows CONTRIBUTION_NAME and is this module's only.
   */
  readonly kinds?: readonly string[]
  /** Its findings, each of one of its `kinds`, in the order it lists them (by path). */
  readonly findings?: (view: IndexView) => readonly AreaFinding[] | Promise<readonly AreaFinding[]>
  /**
   * The role of a note that is its own, null for one that is not: by the note's place in the vault
   * (every module is asked of a place before any is asked of a note's record), else by what the
   * index read of the note (its frontmatter's type), wherever it is.
   */
  readonly ownsNote?: {
    readonly place?: (path: VaultPath) => string | null
    readonly record?: (record: NoteRecord) => string | null
  }
  /** The roles of its notes whose links its own screen checks. */
  readonly ownLinks?: readonly string[]
}

/** The kind of item of the review queue the core keeps itself: a card written in a note. */
export const CORE_REVIEW_KIND = 'card'

/**
 * What a module puts in the review queue beside the core's cards (VaultIndex.reviewQueue): its kind
 * of item, one of the kinds the log's review events carry (REVIEW_KINDS) other than the core's,
 * and what the queue shows of each of its items in the vault now, by id: the item's field named
 * after the kind (a problem's `problem`). An id it does not list is not in the vault now: its
 * history waits in the log. The log schedules every kind alike (src/vault/reviews.ts).
 */
export interface ReviewContribution {
  readonly kind: ReviewKind
  readonly items: (notes: ReadonlyMap<VaultPath, NoteEntry>) => ReadonlyMap<string, object>
}

/** The domain part of one module. */
export interface DomainContribution {
  /** The module's id (its `ModuleDefinition.id`). */
  readonly id: string
  /** The modules whose queries this one asks (IndexView.ask); no cycle. */
  readonly needs?: readonly string[]
  readonly queries: readonly QueryAnswer[]
  /** The `ext` events it reads, by the name after '<id>.' in their kind, with their data's schema. */
  readonly ext?: Readonly<Record<string, z.ZodType>>
  readonly health?: HealthContribution
  /**
   * What it lists in the catalog of things found by name (VaultIndex.catalog: the palette, the MCP
   * server). The catalog goes through the vault's notes by path, as the vault sorts them (a thing
   * is listed where its note is), and asks each module of the list, in order, what it lists at
   * each: the first that lists something there keeps that note (a pack's deck.md whose frontmatter
   * says `type: reading` is a pack, not a reading). A module lists one entry, or several in their
   * order (a course, then its lessons in its outline's order). The lister is made once per
   * catalog, so it may remember what it listed. Each entry is of one of the module's own kinds,
   * which its definition shows (ModuleDefinition.catalog).
   */
  readonly catalog?: (view: IndexView) => CatalogLister
  readonly review?: ReviewContribution
}

/** What a module lists in the catalog at the note at `path` (see DomainContribution.catalog). */
export type CatalogLister = (
  path: VaultPath,
  note: NoteEntry,
) => CatalogEntry | readonly CatalogEntry[] | undefined

export interface ContributionRegistry {
  /** Every module, in the order of the list. */
  readonly modules: readonly DomainContribution[]
  module(id: string): DomainContribution | undefined
  /** How the module `module` answers its query `name`; undefined when nothing does. */
  answer(module: string, name: string): QueryAnswer | undefined
}

/** A registry of `list`, checked by the rules above; throws a ContributionError for a broken one. */
export function createContributionRegistry(
  list: readonly DomainContribution[],
): ContributionRegistry {
  const byId = new Map<string, DomainContribution>()
  const answers = new Map<string, Map<string, QueryAnswer>>()
  const kinds = new Map<string, string>()
  const reviews = new Map<string, string>()
  for (const contribution of list) {
    checkName('module', contribution.id)
    if (byId.has(contribution.id)) {
      throw new ContributionError(`module "${contribution.id}" is listed twice`)
    }
    byId.set(contribution.id, contribution)
    const own = new Map<string, QueryAnswer>()
    for (const entry of contribution.queries) {
      const { query } = entry
      checkName('query', query.name)
      if (query.module !== contribution.id) {
        throw new ContributionError(
          `module "${contribution.id}" answers "${query.module}.${query.name}", a query of another`,
        )
      }
      if (own.has(query.name)) {
        throw new ContributionError(`query "${contribution.id}.${query.name}" is answered twice`)
      }
      own.set(query.name, entry)
    }
    answers.set(contribution.id, own)
    for (const name of Object.keys(contribution.ext ?? {})) checkName('ext kind', name)
    for (const kind of contribution.health?.kinds ?? []) {
      checkName('kind of finding', kind)
      const owner = kinds.get(kind)
      if (owner !== undefined) {
        throw new ContributionError(
          `kind of finding "${kind}" is declared by "${owner}" and "${contribution.id}"`,
        )
      }
      kinds.set(kind, contribution.id)
    }
    const review = contribution.review?.kind
    if (review !== undefined) {
      if (review === CORE_REVIEW_KIND) {
        throw new ContributionError(
          `module "${contribution.id}" reviews "${review}", the core's own kind of review`,
        )
      }
      const owner = reviews.get(review)
      if (owner !== undefined) {
        throw new ContributionError(
          `kind of review "${review}" is declared by "${owner}" and "${contribution.id}"`,
        )
      }
      reviews.set(review, contribution.id)
    }
  }
  for (const contribution of list) {
    for (const need of contribution.needs ?? []) {
      if (!byId.has(need)) {
        throw new ContributionError(`module "${contribution.id}" needs "${need}", not listed`)
      }
    }
  }
  // A depth-first walk of the needs: a module met again while its own walk is open is a cycle.
  const done = new Set<string>()
  const open: string[] = []
  const walk = (id: string): void => {
    if (done.has(id)) return
    const at = open.indexOf(id)
    if (at !== -1) {
      throw new ContributionError(`modules need each other: ${[...open.slice(at), id].join(' → ')}`)
    }
    open.push(id)
    for (const need of byId.get(id)?.needs ?? []) walk(need)
    open.pop()
    done.add(id)
  }
  for (const contribution of list) walk(contribution.id)

  return {
    modules: [...list],
    module: (id) => byId.get(id),
    answer: (module, name) => answers.get(module)?.get(name),
  }
}

/**
 * The `ext` events of `events` that are `contribution`'s (see IndexView.ext), with their data as
 * its schemas give it back.
 */
export function moduleExt(
  contribution: DomainContribution,
  events: readonly ExtEvent[],
): ExtEvent[] {
  const schemas = contribution.ext
  if (schemas === undefined) return []
  const prefix = `${contribution.id}.`
  const kept: ExtEvent[] = []
  for (const event of events) {
    if (!event.kind.startsWith(prefix)) continue
    const name = event.kind.slice(prefix.length)
    // Own properties only: a kind named after something every object has ('constructor') is not
    // one the module declared.
    if (!Object.hasOwn(schemas, name)) continue
    const parsed = schemas[name]?.safeParse(event.data)
    if (parsed?.success === true) kept.push({ ...event, data: parsed.data })
  }
  return kept
}
