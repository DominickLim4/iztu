import { ulid } from 'ulid'
import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS, VaultPath } from '@/platform/types'
import {
  ContributionError,
  answer,
  defineQuery,
  type DomainContribution,
  type IndexView,
  type ReviewView,
} from '@/vault/contrib'
import { createIndex, whenIdle, type IndexOptions } from './core'
import { createMemoryIndexCache } from './memory-cache'
import type { VaultIndexHandle } from './types'

// The index answers a module's queries by the module's own code (contribution), from a read-only
// view of what it knows: a query nothing answers, arguments the query refuses and a query that
// throws each fail only that call.

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const LOG = '.studydom/log/mac/2026-12.jsonl'
const fast: IndexOptions = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
}

const open: VaultIndexHandle[] = []
afterEach(() => {
  for (const index of open.splice(0)) index.dispose()
})

async function start(fs: VaultFS, contributions: readonly DomainContribution[]) {
  const index = createIndex(fs, VAULT_ID, createMemoryIndexCache(), { ...fast, contributions })
  open.push(index)
  await whenIdle(index)
  return index
}

/** Settles a change written to the vault (the memory adapter reports it at once). */
async function settle(index: VaultIndexHandle) {
  await whenIdle(index)
  await new Promise((resolve) => setTimeout(resolve, 20))
  await whenIdle(index)
}

let clock = Date.UTC(2026, 11, 1, 9, 0)
function event(fields: Record<string, unknown>): string {
  clock += 1000
  return JSON.stringify({
    v: 1,
    id: ulid(clock),
    at: new Date(clock).toISOString(),
    device: 'mac',
    ...fields,
  })
}

const noArgs = z.tuple([])
const NOTES = defineQuery<[], string[]>('probe', 'notes')
const LINKS = defineQuery<[VaultPath], { incoming: readonly VaultPath[]; resolved: string | null }>(
  'probe',
  'links',
)
const BOOM = defineQuery<[], never>('probe', 'boom')
const LATER = defineQuery<[], never>('probe', 'later')
const COUNT = defineQuery<[string], number>('probe', 'count')
const SEEN = defineQuery<[], unknown[]>('probe', 'seen')
const BASE = defineQuery<[], number>('base', 'one')
const ASKS = defineQuery<[string], unknown>('probe', 'asks')
const PROMISED = defineQuery<[boolean], number>('probe', 'promised')
const OTHER = defineQuery<[], number>('other', 'one')
const REVIEW = defineQuery<[], ReviewView>('probe', 'review')

let computed = 0
const probe: DomainContribution = {
  id: 'probe',
  needs: ['base'],
  ext: {
    seen: z.object({ item: z.string().max(10) }),
  },
  queries: [
    answer(NOTES, noArgs, (view) => [...view.notes().keys()].sort()),
    answer(LINKS, z.tuple([z.string().max(100)]), (view, path) => ({
      incoming: view.incoming(path),
      resolved: view.resolve('B', path),
    })),
    answer(BOOM, noArgs, () => {
      throw new Error('a consulta quebrou')
    }),
    answer(LATER, noArgs, () => Promise.reject(new RangeError('mais tarde'))),
    answer(COUNT, z.tuple([z.string().min(1)]), (view, key) =>
      view.memo(key, () => {
        computed++
        if (key === 'falha') throw new Error('não guarda')
        return view.events().length
      }),
    ),
    answer(SEEN, noArgs, (view) => view.ext().map((ext) => [ext.kind, ext.data])),
    answer(ASKS, z.tuple([z.enum(['base', 'other', 'own'])]), (view, which) =>
      which === 'base' ? view.ask(BASE) : which === 'other' ? view.ask(OTHER) : view.ask(NOTES),
    ),
    answer(REVIEW, noArgs, (view) => view.review()),
    answer(PROMISED, z.tuple([z.boolean()]), (view, fail) =>
      view.memo('promised', () => {
        computed++
        return fail ? Promise.reject(new Error('rejeitou')) : Promise.resolve(view.events().length)
      }),
    ),
  ],
}
const base: DomainContribution = {
  id: 'base',
  queries: [answer(BASE, noArgs, (view) => view.tree().length)],
}
const other: DomainContribution = { id: 'other', queries: [answer(OTHER, noArgs, () => 7)] }
const LIST = [base, probe, other]

describe('index: queries of modules (contribution)', () => {
  it('answers a query from what the index knows', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('notes/A.md', 'Ver [[B]].')
    await fs.write('notes/B.md', '# B')
    const index = await start(fs, LIST)

    expect(await index.contribution(NOTES)).toEqual(['notes/A.md', 'notes/B.md'])
    expect(await index.contribution(LINKS, 'notes/B.md')).toEqual({
      incoming: ['notes/A.md'],
      resolved: 'notes/B.md',
    })
  })

  it('fails only the call for a module or a query nothing answers', async () => {
    const index = await start(createMemoryVaultFS(), LIST)

    await expect(index.contribution(defineQuery<[], never>('nada', 'list'))).rejects.toThrow(
      ContributionError,
    )
    await expect(index.contribution(defineQuery<[], never>('probe', 'nada'))).rejects.toThrow(
      /probe\.nada/u,
    )
    const forged = { module: 'probe', name: 'constructor' }
    await expect(index.contribution(forged)).rejects.toThrow(ContributionError)
    expect(await index.contribution(NOTES)).toEqual([])
  })

  it('fails only the call whose arguments the query refuses', async () => {
    const index = await start(createMemoryVaultFS(), LIST)
    const loose = COUNT as unknown as { module: string; name: string }

    await expect(index.contribution(COUNT, '')).rejects.toThrow(TypeError)
    await expect(index.contribution(loose, 'a', 'b')).rejects.toThrow(TypeError)
    await expect(index.contribution(loose, 42)).rejects.toThrow(TypeError)
    expect(await index.contribution(COUNT, 'ok')).toBe(0)
  })

  it('fails only the call of a query that throws, at once or later', async () => {
    const index = await start(createMemoryVaultFS(), LIST)

    await expect(index.contribution(BOOM)).rejects.toThrow('a consulta quebrou')
    await expect(index.contribution(LATER)).rejects.toThrow(RangeError)
    expect((await index.status()).phase).toBe('ready')
    expect(await index.contribution(NOTES)).toEqual([])
  })

  it('lets a query ask its own module and the modules it needs, no other', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('notes/A.md', 'a')
    const index = await start(fs, LIST)

    expect(await index.contribution(ASKS, 'base')).toBe(2)
    expect(await index.contribution(ASKS, 'own')).toEqual(['notes/A.md'])
    await expect(index.contribution(ASKS, 'other')).rejects.toThrow(/other\.one/u)
  })

  it('keeps a memo until the index changes, and never a computation that threw', async () => {
    const fs = createMemoryVaultFS()
    const index = await start(fs, LIST)
    computed = 0

    expect(await index.contribution(COUNT, 'k')).toBe(0)
    expect(await index.contribution(COUNT, 'k')).toBe(0)
    expect(computed).toBe(1)
    await fs.write(LOG, `${event({ type: 'studied', note: VAULT_ID })}\n`)
    await settle(index)
    expect(await index.contribution(COUNT, 'k')).toBe(1)
    expect(computed).toBe(2)
    await fs.write('notes/A.md', 'a')
    await settle(index)
    expect(await index.contribution(COUNT, 'k')).toBe(1)
    expect(computed).toBe(3)

    await expect(index.contribution(COUNT, 'falha')).rejects.toThrow('não guarda')
    await expect(index.contribution(COUNT, 'falha')).rejects.toThrow('não guarda')
    expect(computed).toBe(5)
  })

  it('forgets a memo whose promise rejects, keeps one that resolves', async () => {
    const index = await start(createMemoryVaultFS(), LIST)
    computed = 0

    await expect(index.contribution(PROMISED, true)).rejects.toThrow('rejeitou')
    await expect(index.contribution(PROMISED, true)).rejects.toThrow('rejeitou')
    expect(computed).toBe(2)
    expect(await index.contribution(PROMISED, false)).toBe(0)
    expect(await index.contribution(PROMISED, true)).toBe(0)
    expect(computed).toBe(3)
  })

  it('hands a module only its own ext events, as its schema takes them', async () => {
    const fs = createMemoryVaultFS()
    await fs.write(
      LOG,
      [
        event({ type: 'ext', kind: 'probe.seen', data: { item: 'a', extra: 1 } }),
        event({ type: 'ext', kind: 'probe.seen', data: { item: 'longo demais aqui' } }),
        event({ type: 'ext', kind: 'probe.seen', data: 'não é objeto' }),
        event({ type: 'ext', kind: 'probe.other', data: { item: 'b' } }),
        event({ type: 'ext', kind: 'probe.constructor', data: { item: 'c' } }),
        event({ type: 'ext', kind: 'base.seen', data: { item: 'd' } }),
        event({ type: 'ext', kind: 'probex.seen', data: { item: 'e' } }),
        event({ type: 'studied', note: VAULT_ID }),
        event({ type: 'ext', kind: 'probe.seen', data: { item: 'f' } }),
        '',
      ].join('\n'),
    )
    const index = await start(fs, LIST)

    expect(await index.contribution(SEEN)).toEqual([
      ['probe.seen', { item: 'a' }],
      ['probe.seen', { item: 'f' }],
    ])
    expect(await index.contribution(COUNT, 'events')).toBe(1)

    const more = event({ type: 'ext', kind: 'probe.seen', data: { item: 'g' } })
    await fs.write(LOG, `${(await fs.readText(LOG)).text}${more}\n`)
    await settle(index)
    expect((await index.contribution(SEEN)).at(-1)).toEqual(['probe.seen', { item: 'g' }])
  })

  it('tells its followers when the log gains only ext events, as with any event', async () => {
    const fs = createMemoryVaultFS()
    await fs.write(LOG, `${event({ type: 'ext', kind: 'probe.seen', data: { item: 'a' } })}\n`)
    const index = await start(fs, LIST)
    const changes: string[][] = []
    index.subscribe((change) => changes.push(change.changed))

    // Another page (or device) appends an ext event of the module: nothing of the core changes,
    // yet the module's answers do, so every page reads them again.
    const more = event({ type: 'ext', kind: 'probe.seen', data: { item: 'b' } })
    await fs.write(LOG, `${(await fs.readText(LOG)).text}${more}\n`)
    await settle(index)

    expect(changes.flat()).toEqual([LOG])
    expect((await index.contribution(SEEN)).at(-1)).toEqual(['probe.seen', { item: 'b' }])

    // A log file written again with the same events tells no one.
    changes.length = 0
    await fs.write(LOG, (await fs.readText(LOG)).text)
    await settle(index)
    expect(changes.flat()).toEqual([])
  })

  it('hands a module that declares no ext events none', async () => {
    const fs = createMemoryVaultFS()
    await fs.write(LOG, `${event({ type: 'ext', kind: 'quiet.seen', data: { item: 'a' } })}\n`)
    const QUIET = defineQuery<[], number>('quiet', 'ext')
    const quiet: DomainContribution = {
      id: 'quiet',
      queries: [answer(QUIET, noArgs, (view: IndexView) => view.ext().length)],
    }
    const index = await start(fs, [quiet])

    expect(await index.contribution(QUIET)).toBe(0)
  })

  it('hands a module the review state the queue is scheduled by, the core’s own and kept', async () => {
    const fs = createMemoryVaultFS()
    const card = (id: string) => `\`\`\`card\nid: ${id}\nfront: a\nback: b\n\`\`\`\n`
    await fs.write('notes/A.md', `${card('c-a')}${card('c-b')}`)
    await fs.write('notes/B.md', card('c-a'))
    await fs.write(LOG, `${event({ type: 'review', item: 'c-a', kind: 'card', rating: 3 })}\n`)
    const index = await start(fs, LIST)

    const review = await index.contribution(REVIEW)
    const queue = await index.reviewQueue(new Date(clock + 864e5 * 30).toISOString(), 'UTC')
    expect([...review.memory.keys()]).toEqual(['card:c-a'])
    expect(review.memory.get('card:c-a')).toEqual(queue.due[0]?.memory)
    expect([...review.cards.keys()].sort()).toEqual(['c-a', 'c-b'])
    expect(review.cards.get('c-a')?.map((source) => source.path)).toEqual([
      'notes/A.md',
      'notes/B.md',
    ])
    // Asked again with nothing changed: the same state, not worked out again.
    expect((await index.contribution(REVIEW)).memory).toBe(review.memory)

    await fs.write(
      LOG,
      `${(await fs.readText(LOG)).text}${event({ type: 'review', item: 'c-b', kind: 'card', rating: 1 })}\n`,
    )
    await settle(index)
    const after = await index.contribution(REVIEW)
    expect(after.memory).not.toBe(review.memory)
    expect([...after.memory.keys()].sort()).toEqual(['card:c-a', 'card:c-b'])
  })

  it('is made with a checked list of modules', () => {
    expect(() =>
      createIndex(createMemoryVaultFS(), VAULT_ID, createMemoryIndexCache(), {
        contributions: [base, base],
      }),
    ).toThrow(ContributionError)
  })
})
