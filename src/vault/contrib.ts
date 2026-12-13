import type { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import type { NoteEntry } from '@/vault/indexer/picture'
import type { TreeEntry } from '@/vault/indexer/types'
import type { CourseProgress } from '@/vault/log/course-progress'
import type { ExtEvent, WritableEvent } from '@/vault/log/events'
import type { ProblemProgress } from '@/vault/log/progress'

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
// itself through a chain of needs.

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
  resolve(target: string, from: VaultPath): VaultPath | null
  /** The notes that link to `path`, by path (the note itself included when it links to itself). */
  incoming(path: VaultPath): readonly VaultPath[]
  /** Every event of the core in the log, by (at, id); no `ext` among them. */
  events(): readonly WritableEvent[]
  /**
   * The module's own `ext` events, by (at, id): those whose kind is '<id>.<name>' for a name the
   * module declares, with data its schema takes (as the schema gives it back). Every other `ext`
   * event (another module's, a name not declared, data the schema refuses) is left out.
   */
  ext(): readonly ExtEvent[]
  /** What the log says about each problem id, and about lessons and activities. */
  progress(): { problems: ReadonlyMap<string, ProblemProgress>; courses: CourseProgress }
  /** The answer of a query of this module or of a module it needs (any other is refused). */
  ask<A extends readonly unknown[], R>(query: IndexQuery<A, R>, ...args: A): Promise<R>
  /**
   * `compute()`, kept under `key` (the module's own) until the index changes: anything the index
   * learns of the vault or of the log makes it compute again. A computation that throws is not kept.
   */
  memo<T>(key: string, compute: () => T): T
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

/** The domain part of one module. */
export interface DomainContribution {
  /** The module's id (its `ModuleDefinition.id`). */
  readonly id: string
  /** The modules whose queries this one asks (IndexView.ask); no cycle. */
  readonly needs?: readonly string[]
  readonly queries: readonly QueryAnswer[]
  /** The `ext` events it reads, by the name after '<id>.' in their kind, with their data's schema. */
  readonly ext?: Readonly<Record<string, z.ZodType>>
}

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
