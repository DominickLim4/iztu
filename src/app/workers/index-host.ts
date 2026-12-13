import { z } from 'zod'
import { CONTRIBUTION_NAME, type VaultIndex, type VaultIndexHandle } from '@/vault'
import {
  eventReply,
  requestSchema,
  toWireError,
  type IndexMethod,
  type IndexReply,
} from './index-protocol'

// The arguments of each method, checked in the worker before the index is asked. They live here,
// not in index-protocol.ts, which the page loads: the page never checks what it sends itself.

const path = z.string().max(4096)
/** A module's id or a query's name (the index refuses one that no module answers). */
const contributionName = z.string().regex(CONTRIBUTION_NAME)

const argsSchemas = {
  tree: z.tuple([]),
  note: z.tuple([path]),
  notes: z.tuple([]),
  noteList: z.tuple([]),
  byId: z.tuple([z.string().max(1024)]),
  backlinks: z.tuple([path]),
  resolveLink: z.tuple([z.string().max(4096), path]),
  search: z.tuple([z.string().max(10_000), z.number().int().min(0).max(100_000).optional()]),
  rebuild: z.tuple([]),
  catalog: z.tuple([]),
  tasks: z.tuple([]),
  problems: z.tuple([]),
  patterns: z.tuple([z.iso.datetime(), z.string().min(1).max(100).optional()]),
  courses: z.tuple([]),
  reviewQueue: z.tuple([z.iso.datetime(), z.string().min(1).max(100).optional()]),
  tracks: z.tuple([]),
  activity: z.tuple([z.iso.datetime(), z.string().min(1).max(100).optional()]),
  decks: z.tuple([z.iso.datetime(), z.string().min(1).max(100).optional()]),
  deck: z.tuple([path, z.iso.datetime(), z.string().min(1).max(100).optional()]),
  profile: z.tuple([z.iso.datetime(), z.string().min(1).max(100).optional()]),
  profileHistory: z.tuple([
    z.string().max(8192).nullable(),
    z.number().int().min(1).max(1000),
    z.string().min(1).max(100).optional(),
  ]),
  health: z.tuple([]),
  marks: z.tuple([z.string().min(1).max(128)]),
  questions: z.tuple([]),
  // The module, the query's name, then the query's own arguments, checked by the module's schema.
  contribution: z.tuple([contributionName, contributionName], z.unknown()),
} satisfies Record<IndexMethod, z.ZodType>

/** The worker's side of a message channel (the worker global scope, or a port in tests). */
export interface Endpoint {
  postMessage(message: unknown): void
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void
}

export interface IndexInit {
  vaultId: string
  namespace?: string
}

export type OpenIndex = (init: IndexInit) => Promise<VaultIndexHandle>

function dispatch(index: VaultIndex, method: IndexMethod, args: unknown[]): Promise<unknown> {
  switch (method) {
    case 'tree':
      argsSchemas.tree.parse(args)
      return index.tree()
    case 'note':
      return index.note(...argsSchemas.note.parse(args))
    case 'notes':
      argsSchemas.notes.parse(args)
      return index.notes()
    case 'noteList':
      argsSchemas.noteList.parse(args)
      return index.noteList()
    case 'byId':
      return index.byId(...argsSchemas.byId.parse(args))
    case 'backlinks':
      return index.backlinks(...argsSchemas.backlinks.parse(args))
    case 'resolveLink':
      return index.resolveLink(...argsSchemas.resolveLink.parse(args))
    case 'search': {
      const [query, limit] = argsSchemas.search.parse(args)
      return limit === undefined ? index.search(query) : index.search(query, limit)
    }
    case 'rebuild':
      argsSchemas.rebuild.parse(args)
      return index.rebuild()
    case 'catalog':
      argsSchemas.catalog.parse(args)
      return index.catalog()
    case 'tasks':
      argsSchemas.tasks.parse(args)
      return index.tasks()
    case 'problems':
      argsSchemas.problems.parse(args)
      return index.problems()
    case 'patterns': {
      const [now, timeZone] = argsSchemas.patterns.parse(args)
      return timeZone === undefined ? index.patterns(now) : index.patterns(now, timeZone)
    }
    case 'courses':
      argsSchemas.courses.parse(args)
      return index.courses()
    case 'questions':
      argsSchemas.questions.parse(args)
      return index.questions()
    case 'health':
      argsSchemas.health.parse(args)
      return index.health()
    case 'marks': {
      const [lesson] = argsSchemas.marks.parse(args)
      return index.marks(lesson)
    }
    case 'tracks':
      argsSchemas.tracks.parse(args)
      return index.tracks()
    case 'activity': {
      const [now, timeZone] = argsSchemas.activity.parse(args)
      return timeZone === undefined ? index.activity(now) : index.activity(now, timeZone)
    }
    case 'decks': {
      const [now, timeZone] = argsSchemas.decks.parse(args)
      return timeZone === undefined ? index.decks(now) : index.decks(now, timeZone)
    }
    case 'deck': {
      const [dir, now, timeZone] = argsSchemas.deck.parse(args)
      return timeZone === undefined ? index.deck(dir, now) : index.deck(dir, now, timeZone)
    }
    case 'profile': {
      const [now, timeZone] = argsSchemas.profile.parse(args)
      return timeZone === undefined ? index.profile(now) : index.profile(now, timeZone)
    }
    case 'profileHistory': {
      const [cursor, limit, timeZone] = argsSchemas.profileHistory.parse(args)
      return timeZone === undefined
        ? index.profileHistory(cursor, limit)
        : index.profileHistory(cursor, limit, timeZone)
    }
    case 'reviewQueue': {
      const [now, timeZone] = argsSchemas.reviewQueue.parse(args)
      return timeZone === undefined ? index.reviewQueue(now) : index.reviewQueue(now, timeZone)
    }
    case 'contribution': {
      // The index finds the module's query and checks the rest of the arguments with its schema;
      // a query it does not know, or that fails, fails this call only.
      const [module, name, ...rest] = argsSchemas.contribution.parse(args)
      return index.contribution({ module, name }, ...rest)
    }
  }
}

/**
 * Serves a vault index over `endpoint`: the first 'init' opens it, calls are answered in any order
 * as they complete, and every index event is forwarded. Returns a function that stops serving and
 * disposes the index.
 */
export function serveIndex(endpoint: Endpoint, openIndex: OpenIndex): () => void {
  let index: Promise<VaultIndexHandle> | null = null
  let stopped = false
  const reply = (message: IndexReply) => {
    if (!stopped) endpoint.postMessage(message)
  }

  const onMessage = (event: MessageEvent) => {
    const parsed = requestSchema.safeParse(event.data)
    if (!parsed.success) {
      const id = (event.data as { id?: unknown } | null)?.id
      if (typeof id === 'number') {
        reply({
          kind: 'failure',
          id,
          error: { name: 'TypeError', message: 'malformed request to the index worker' },
        })
      }
      return
    }
    const request = parsed.data
    switch (request.kind) {
      case 'ping':
        reply({ kind: 'pong', id: request.id })
        return
      case 'init': {
        if (index !== null) return
        const init: IndexInit = { vaultId: request.vaultId }
        if (request.namespace !== undefined) init.namespace = request.namespace
        index = openIndex(init).then((opened) => {
          if (stopped) {
            opened.dispose()
            return opened
          }
          opened.subscribe((change) => {
            reply(eventReply(change))
          })
          return opened
        })
        index.catch((error: unknown) => {
          const wire = toWireError(error)
          reply({
            kind: 'event',
            changed: [''],
            status: {
              phase: 'error',
              indexed: 0,
              total: 0,
              error: wire.message,
              errorCode: wire.code ?? 'internal',
            },
          })
        })
        return
      }
      case 'call': {
        const { id, method, args } = request
        const opened = index
        if (opened === null) {
          reply({
            kind: 'failure',
            id,
            error: { name: 'Error', message: 'the index worker was not initialized' },
          })
          return
        }
        opened
          .then((ready) => dispatch(ready, method, args))
          .then(
            (value) => {
              try {
                reply({ kind: 'result', id, value })
              } catch (error) {
                // An answer that cannot be copied to the page (a module's query that returned a
                // function, say) fails its call; the worker goes on.
                reply({ kind: 'failure', id, error: toWireError(error) })
              }
            },
            (error: unknown) => {
              reply({ kind: 'failure', id, error: toWireError(error) })
            },
          )
      }
    }
  }

  endpoint.addEventListener('message', onMessage)
  return () => {
    stopped = true
    endpoint.removeEventListener('message', onMessage)
    void index?.then(
      (opened) => {
        opened.dispose()
      },
      () => undefined,
    )
  }
}
