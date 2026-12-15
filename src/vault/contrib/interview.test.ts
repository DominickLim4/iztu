import { ulid } from 'ulid'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { createIndex, whenIdle, type IndexOptions } from '@/vault/indexer/core'
import { createMemoryIndexCache } from '@/vault/indexer/memory-cache'
import type { VaultIndexHandle } from '@/vault/indexer/types'
import { EXT_DATA_MAX_BYTES } from '@/vault/log/events'
import {
  INTERVIEW_LIMITS,
  INTERVIEW_SESSION_KIND,
  interviewSessionSchema,
  type InterviewSessionData,
} from './interview-format'
import { INTERVIEW_HISTORY, INTERVIEW_MISSED } from './interview-queries'

// The trainings live only in the log, as 'interview.session' events: the index reads them back as
// the history (newest first) and as the questions to see again (last answered wrong). An event of
// another kind, or whose data the schema refuses, is not a training.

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

async function start(fs: VaultFS) {
  const index = createIndex(fs, VAULT_ID, createMemoryIndexCache(), fast)
  open.push(index)
  await whenIdle(index)
  return index
}

let clock = Date.UTC(2026, 11, 1, 9, 0)
function line(kind: string, data: unknown): string {
  clock += 60_000
  return JSON.stringify({
    v: 1,
    id: ulid(clock),
    at: new Date(clock).toISOString(),
    device: 'mac',
    type: 'ext',
    kind,
    data,
  })
}

function session(fields: Partial<InterviewSessionData> = {}): InterviewSessionData {
  return {
    v: 1,
    mode: 'training',
    difficulty: 'medium',
    lang: 'py',
    startedAt: '2026-12-01T08:00:00.000Z',
    limitMs: 1_800_000,
    spentMs: 900_000,
    ended: 'done',
    questions: [
      { id: 'q-a', source: 'iztu', right: true, ms: 30_000 },
      { id: 'q-b', source: 'iztu', right: false, ms: 40_000 },
      { id: 'quiz-1', source: 'vault', right: false, ms: 20_000 },
    ],
    challenge: { id: 'c-a', source: 'iztu', passed: 3, total: 4, ms: 600_000 },
    ...fields,
  }
}

describe('interview: the trainings in the log', () => {
  it('lists every training newest first and the questions last answered wrong', async () => {
    const fs = createMemoryVaultFS()
    const first = session()
    const second = session({
      mode: 'review',
      startedAt: '2026-12-01T08:30:00.000Z',
      challenge: null,
      questions: [
        { id: 'q-b', source: 'iztu', right: true, ms: 10_000 },
        { id: 'q-c', source: 'iztu', right: false, ms: 10_000 },
        { id: 'q-d', source: 'iztu', right: null, ms: 0 },
      ],
    })
    await fs.write(
      LOG,
      [
        line(INTERVIEW_SESSION_KIND, first),
        line('interview.other', first),
        line(INTERVIEW_SESSION_KIND, { ...first, mode: 'review' }), // a review has no challenge
        line('leituras.lida', { item: 'a' }),
        line(INTERVIEW_SESSION_KIND, second),
        '',
      ].join('\n'),
    )
    const index = await start(fs)

    const history = await index.contribution(INTERVIEW_HISTORY)
    expect(history.map((item) => item.mode)).toEqual(['review', 'training'])
    expect(history[1]).toMatchObject(first)
    expect(typeof history[1]?.at).toBe('string')
    expect(typeof history[1]?.event).toBe('string')

    // q-b was right later; q-d was never answered; the vault's quiz stays wrong.
    expect(
      (await index.contribution(INTERVIEW_MISSED)).map((miss) => `${miss.source}:${miss.id}`),
    ).toEqual(['iztu:q-c', 'vault:quiz-1'])
  })

  it('counts a training written twice (a reload while it was being kept) once', async () => {
    const fs = createMemoryVaultFS()
    const training = session()
    await fs.write(
      LOG,
      [
        line(INTERVIEW_SESSION_KIND, training),
        line(INTERVIEW_SESSION_KIND, training),
        line(INTERVIEW_SESSION_KIND, session({ startedAt: '2026-12-02T08:00:00.000Z' })),
        '',
      ].join('\n'),
    )
    const index = await start(fs)

    const history = await index.contribution(INTERVIEW_HISTORY)
    expect(history.map((item) => item.startedAt)).toEqual([
      '2026-12-02T08:00:00.000Z',
      '2026-12-01T08:00:00.000Z',
    ])
  })

  it('has no training and nothing to see again in a log without them', async () => {
    const index = await start(createMemoryVaultFS())

    expect(await index.contribution(INTERVIEW_HISTORY)).toEqual([])
    expect(await index.contribution(INTERVIEW_MISSED)).toEqual([])
  })
})

describe('interview: the data of a session', () => {
  it('takes a full training of ten questions within the size an ext event allows', () => {
    const longId = 'x'.repeat(INTERVIEW_LIMITS.maxIdLength)
    const data = session({
      questions: Array.from({ length: INTERVIEW_LIMITS.maxQuestions }, () => ({
        id: longId,
        source: 'vault' as const,
        right: false,
        ms: INTERVIEW_LIMITS.maxMs,
      })),
      challenge: { id: longId, source: 'vault', passed: 9999, total: 10_000, ms: 1 },
    })

    expect(interviewSessionSchema.safeParse(data).success).toBe(true)
    expect(new TextEncoder().encode(JSON.stringify(data)).length).toBeLessThan(EXT_DATA_MAX_BYTES)
  })

  it('refuses more questions, a long id, a challenge in a review and more cases passed than exist', () => {
    const many = Array.from({ length: INTERVIEW_LIMITS.maxQuestions + 1 }, (_, at) => ({
      id: `q-${String(at)}`,
      source: 'iztu' as const,
      right: true,
      ms: 1,
    }))
    const bad: unknown[] = [
      session({ questions: many }),
      session({
        questions: [
          { id: 'x'.repeat(INTERVIEW_LIMITS.maxIdLength + 1), source: 'iztu', right: true, ms: 1 },
        ],
      }),
      session({ mode: 'review' }),
      session({ challenge: { id: 'c', source: 'iztu', passed: 5, total: 4, ms: 1 } }),
      session({ spentMs: -1 }),
      { ...session(), v: 2 },
      { ...session(), difficulty: 'impossível' },
    ]

    for (const value of bad) expect(interviewSessionSchema.safeParse(value).success).toBe(false)
  })
})
