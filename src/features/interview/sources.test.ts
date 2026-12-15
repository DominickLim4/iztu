import { ulid } from 'ulid'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import type { InterviewSessionData } from '@/vault/contrib/interview-format'
import { createIndex, whenIdle, type IndexOptions } from '@/vault/indexer/core'
import { createMemoryIndexCache } from '@/vault/indexer/memory-cache'
import type { VaultIndexHandle } from '@/vault/indexer/types'
import { BANK } from './bank'
import { revisitGroup, revisitItems, trainingsFact } from './revisit'
import {
  bankFallback,
  resolveChallenge,
  resolveQuestions,
  vaultProblemRefs,
  vaultQuestionRefs,
} from './sources'

// What a training takes from the vault (the questions of Questões, the problems of Problemas with
// their tests) through the other modules' queries and the vault's readers, and what it gives back
// to Revisão and to Perfil from the log.

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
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

const quiz = (id: string, options: string, answer: string) =>
  `\`\`\`quiz\nid: ${id}\nquestion: Pergunta ${id}\noptions: ${options}\nanswer: ${answer}\nexplanation: Porque sim.\n\`\`\`\n`

const problem = (title: string, difficulty: string | null) =>
  `---\ntype: problem\nid: ${title}\ntitle: ${title}\n${difficulty === null ? '' : `difficulty: ${difficulty}\n`}---\n# ${title}\n\nDevolva o dobro.\n\n\`\`\`\ndobro(2) == 4\n\`\`\`\n`

const tests = JSON.stringify({
  v: 1,
  entry: 'dobro',
  cases: [
    { id: 'a', args: [2], expected: 4 },
    { id: 'b', args: [0], expected: 0 },
    { id: 'c', args: [-1], expected: -2 },
  ],
})

let clock = Date.UTC(2026, 11, 1, 9, 0)
function sessionLine(data: InterviewSessionData): string {
  clock += 60_000
  return JSON.stringify({
    v: 1,
    id: ulid(clock),
    at: new Date(clock).toISOString(),
    device: 'mac',
    type: 'ext',
    kind: 'interview.session',
    data,
  })
}

const [firstBank, secondBank] = BANK.questions

function session(fields: Partial<InterviewSessionData>): InterviewSessionData {
  return {
    v: 1,
    mode: 'training',
    difficulty: 'easy',
    lang: 'js',
    startedAt: '2026-12-01T08:00:00.000Z',
    limitMs: 1_200_000,
    spentMs: 600_000,
    ended: 'done',
    questions: [],
    challenge: null,
    ...fields,
  }
}

async function sample(): Promise<VaultFS> {
  const fs = createMemoryVaultFS()
  await fs.write(
    'questions/Redes.md',
    `# Redes\n\n${quiz('net-1', '[TCP, UDP, IP]', '[0, 1]')}\n${quiz('net-2', '[Certo, Errado]', '0')}`,
  )
  // The same id written twice (a copied file) is asked once.
  await fs.write('questions/Copia.md', `# Cópia\n\n${quiz('net-1', '[TCP, UDP, IP]', '[0, 1]')}`)
  await fs.write('problems/dobro/problem.md', problem('Dobro', 'easy'))
  await fs.write('problems/dobro/tests.json', tests)
  await fs.write('problems/sem-testes/problem.md', problem('Sem testes', 'medium'))
  await fs.write('problems/sem-nivel/problem.md', problem('Sem nível', null))
  await fs.write('problems/sem-nivel/tests.json', tests)
  await fs.write(
    '.studydom/log/mac/2026-12.jsonl',
    [
      sessionLine(
        session({
          questions: [
            { id: firstBank?.id ?? '', source: 'iztu', right: false, ms: 1000 },
            { id: 'net-2', source: 'vault', right: false, ms: 1000 },
            { id: 'sumiu', source: 'iztu', right: false, ms: 1000 },
          ],
        }),
      ),
      sessionLine(
        session({
          mode: 'review',
          startedAt: '2026-12-01T09:00:00.000Z',
          spentMs: 90_000,
          questions: [{ id: secondBank?.id ?? '', source: 'iztu', right: false, ms: 1000 }],
        }),
      ),
    ].join('\n') + '\n',
  )
  return fs
}

describe('what a training takes from the vault', () => {
  it('lists every question of Questões once, and the problems of known difficulty with nothing broken', async () => {
    const fs = await sample()
    const index = await start(fs)

    expect(await vaultQuestionRefs(index)).toEqual([
      { id: 'net-1', path: 'questions/Copia.md', topic: 'Cópia' },
      { id: 'net-2', path: 'questions/Redes.md', topic: 'Redes' },
    ])
    // The one without tests is listed (its tests are read when it is drawn); the one without
    // difficulty is not.
    expect((await vaultProblemRefs(index)).map((ref) => ref.dir).sort()).toEqual([
      'problems/dobro',
      'problems/sem-testes',
    ])
  })

  it('reads the questions drawn from their files, in order, leaving out one that is gone', async () => {
    const fs = await sample()
    const bank = firstBank
    if (bank === undefined) throw new Error('the bank has questions')
    const questions = await resolveQuestions(fs, [
      { from: 'vault', ref: { id: 'net-1', path: 'questions/Redes.md', topic: 'Redes' } },
      { from: 'bank', question: bank },
      { from: 'vault', ref: { id: 'net-2', path: 'questions/Redes.md', topic: 'Redes' } },
      { from: 'vault', ref: { id: 'net-9', path: 'questions/Redes.md', topic: 'Redes' } },
      { from: 'vault', ref: { id: 'x', path: 'questions/Apagado.md', topic: 'Apagado' } },
    ])

    expect(questions.map((question) => [question.id, question.source, question.shape])).toEqual([
      ['net-1', 'vault', 'vault'],
      [bank.id, 'iztu', bank.kind],
      ['net-2', 'vault', 'truefalse'],
    ])
    expect(questions[0]).toMatchObject({
      prompt: 'Pergunta net-1',
      options: ['TCP', 'UDP', 'IP'],
      answer: [0, 1],
      explanation: 'Porque sim.',
      path: 'questions/Redes.md',
    })
  })

  it('makes a problem of the vault the challenge, with its tests, statement and a stub, no solution', async () => {
    const fs = await sample()
    const fallback = () => bankFallback(BANK, 'easy', 'py')
    const challenge = await resolveChallenge(
      fs,
      { from: 'vault', ref: { dir: 'problems/dobro', title: 'Dobro', difficulty: 'easy' } },
      'py',
      fallback,
    )

    expect(challenge).toMatchObject({
      id: 'problems/dobro',
      source: 'vault',
      title: 'Dobro',
      entry: 'dobro',
      examples: 2,
      starter: 'def dobro(*args):\n    return None\n',
      solution: null,
      dir: 'problems/dobro',
    })
    expect(challenge.statement).toBe('# Dobro\n\nDevolva o dobro.\n\n```\ndobro(2) == 4\n```')
    expect(challenge.cases.map((item) => item.id)).toEqual(['a', 'b', 'c'])

    // Without tests, one of the app's of the same difficulty takes its place.
    const instead = await resolveChallenge(
      fs,
      {
        from: 'vault',
        ref: { dir: 'problems/sem-testes', title: 'Sem testes', difficulty: 'medium' },
      },
      'py',
      fallback,
    )
    expect(instead.source).toBe('iztu')
    expect(instead.solution).not.toBeNull()
  })
})

describe('what a training gives Revisão and Perfil', () => {
  it('lists the questions last missed that are still there, most recent first', async () => {
    const fs = await sample()
    const index = await start(fs)
    const items = await revisitItems(index)

    expect(items.map((item) => item.key)).toEqual([
      `iztu:${secondBank?.id ?? ''}`,
      // Within a training, the last answered first.
      'vault:net-2',
      `iztu:${firstBank?.id ?? ''}`,
    ])
    expect(items[1]?.title).toBe('Pergunta de Redes')
    expect(items[0]?.detail).toBe(secondBank?.topic)
  })

  it('counts the trainings and their time, and says nothing before the first', async () => {
    const fs = await sample()
    const index = await start(fs)
    expect(await trainingsFact(index)).toMatchObject({
      label: 'Treinos para entrevistas',
      value: 1,
      detail: '12 min de treino · 1 revisão de erros',
    })
    expect(await revisitGroup(index)).toMatchObject({
      label: 'Do treino para entrevistas',
      action: 'Rever no treino',
    })
    expect(await revisitGroup(await start(createMemoryVaultFS()))).toBeNull()
    expect(await trainingsFact(await start(createMemoryVaultFS()))).toBeNull()
  })
})
