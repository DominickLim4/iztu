import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { newActivityEvent } from '@/vault/log/events'
import { appendEvent } from '@/vault/log/log'
import { fullSnapshot } from '@/vault/testing/index-helpers'
import { QUESTIONS_BANK } from '@/vault/contrib/questions-queries'
import { createIndex, whenIdle, type IndexOptions } from './core'
import { createMemoryIndexCache } from './memory-cache'
import type { IndexEvent, VaultIndexHandle } from './types'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const DEVICE = 'pc-a1'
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

let clock = Date.UTC(2026, 11, 9, 10, 0)
const next = () => new Date((clock += 60_000))

const quiz = (id: string, options = '[a, b]') =>
  `\`\`\`quiz\nid: ${id}\nquestion: Pergunta ${id}\noptions: ${options}\nanswer: 0\n\`\`\`\n`

async function sample(): Promise<VaultFS> {
  const fs = createMemoryVaultFS()
  await fs.write(
    'questions/Redes/TCP.md',
    `# Handshake do TCP\n\n${quiz('q-1')}\n${quiz('q-2', '[Certo, Errado]')}\n${quiz('q-3')}\n\`\`\`quiz\nid: q-4\nquestion: quebrada\n\`\`\`\n`,
  )
  await fs.write('questions/Vazio.md', '')
  await fs.write('notes/fora.md', quiz('q-9'))
  await fs.write(
    'courses/Heap/course.md',
    '---\ntype: course\nid: C1\ntitle: Heaps\n---\n## Fundamentos\n\n- [[01-intro|Introdução]]\n- [[02-sem|Sem questões]]\n\n## Prática\n\n- [[03-fila|Fila]]\n',
  )
  const lesson = (id: string, title: string, body: string) =>
    `---\ntype: lesson\nid: ${id}\ncourse: C1\ntitle: ${title}\n---\nTexto.\n\n${body}`
  await fs.write('courses/Heap/01-intro.md', lesson('L1', 'Introdução', quiz('q-10')))
  await fs.write('courses/Heap/02-sem.md', lesson('L2', 'Sem questões', ''))
  await fs.write(
    'courses/Heap/03-fila.md',
    lesson('L3', 'Fila', `${quiz('q-11')}\n\`\`\`card\nid: c-1\nfront: a\nback: b\n\`\`\`\n`),
  )
  return fs
}

describe('questions', () => {
  it('lists each topic of the bank and each lesson with quizzes, with its questions and counts', async () => {
    const fs = await sample()
    const index = await start(fs)
    const bank = await index.contribution(QUESTIONS_BANK)
    expect(
      bank.topics.map((topic) => [topic.source, topic.path, topic.title, topic.groups]),
    ).toEqual([
      ['own', 'questions/Redes/TCP.md', 'Handshake do TCP', ['Redes']],
      ['own', 'questions/Vazio.md', 'Vazio', []],
      ['course', 'courses/Heap/01-intro.md', 'Introdução', ['Heaps', 'Fundamentos']],
      ['course', 'courses/Heap/03-fila.md', 'Fila', ['Heaps', 'Prática']],
    ])
    const [tcp, empty, intro] = bank.topics
    expect(tcp).toMatchObject({
      total: 3,
      answered: 0,
      right: 0,
      wrong: 0,
      broken: [{ line: 23, message: expect.stringContaining('options') as string }],
    })
    expect(tcp?.questions).toEqual([
      { id: 'q-1', state: 'new' },
      { id: 'q-2', state: 'new' },
      { id: 'q-3', state: 'new' },
    ])
    expect(empty).toMatchObject({ total: 0, questions: [], broken: [] })
    expect(intro).toMatchObject({
      course: { dir: 'courses/Heap', title: 'Heaps', lesson: 'L1', target: '01-intro' },
      questions: [{ id: 'q-10', state: 'new' }],
      total: 1,
    })
  })

  it('takes the last answer of each question as its state, from every source of the log', async () => {
    const fs = await sample()
    const index = await start(fs)
    const events: IndexEvent[] = []
    index.subscribe((event) => events.push(event))
    const answer = async (activity: string, correct: boolean, where: object) => {
      const event = newActivityEvent({ activity, kind: 'quiz', correct, ...where }, DEVICE, next())
      await appendEvent(fs, DEVICE, event)
      return event.at
    }
    const topic = { topic: 'questions/Redes/TCP.md' }
    await answer('q-1', false, topic)
    const last = await answer('q-1', true, topic)
    await answer('q-2', false, topic)
    await answer('q-10', false, { lesson: 'L1' })
    await whenIdle(index)
    expect(new Set(events.flatMap((event) => event.changed))).toContain('questions/Redes/TCP.md')

    const [tcp, , intro] = (await index.contribution(QUESTIONS_BANK)).topics
    expect(tcp?.questions).toEqual([
      { id: 'q-1', state: 'right', lastAt: last },
      { id: 'q-2', state: 'wrong', lastAt: expect.any(String) as string },
      { id: 'q-3', state: 'new' },
    ])
    expect(tcp).toMatchObject({ total: 3, answered: 2, right: 1, wrong: 1 })
    expect(tcp?.lastAt).toBe(tcp?.questions[1]?.lastAt)
    expect(intro).toMatchObject({ answered: 1, right: 0, wrong: 1 })
    expect(await fullSnapshot(index)).toEqual(await fullSnapshot(await start(fs)))
  })

  it('follows a topic that is added, edited or removed', async () => {
    const fs = await sample()
    const index = await start(fs)
    await fs.write('questions/Novo.md', `# Novo\n\n${quiz('q-20')}`)
    await fs.remove('questions/Vazio.md')
    await fs.write('questions/Redes/TCP.md', `# TCP\n\n${quiz('q-1')}`)
    await whenIdle(index)
    const own = (await index.contribution(QUESTIONS_BANK)).topics.filter(
      (topic) => topic.source === 'own',
    )
    expect(own.map((topic) => [topic.title, topic.total])).toEqual([
      ['Novo', 1],
      ['TCP', 1],
    ])
  })

  it('names a lesson, its course and its module as Cursos does, with their fallbacks', async () => {
    const fs = createMemoryVaultFS()
    // No course title (the folder's name), a lesson before any module, a lesson without a title
    // (the outline's), one without either (its target), a link to nothing and a note that is no
    // lesson (both left out: no quiz to practice).
    await fs.write(
      'courses/Grafos/course.md',
      '---\ntype: course\nid: C2\n---\n- [[00-antes]]\n\n## Busca\n\n- [[01-bfs|Largura]]\n- [[02-dfs]]\n- [[03-nada]]\n- [[04-solta]]\n',
    )
    const lesson = (id: string, title: string | null, body: string) =>
      `---\ntype: lesson\nid: ${id}\ncourse: C2\n${title === null ? '' : `title: ${title}\n`}---\n${body}`
    await fs.write('courses/Grafos/00-antes.md', lesson('G0', 'Antes', quiz('g-0')))
    await fs.write('courses/Grafos/01-bfs.md', lesson('G1', null, quiz('g-1')))
    await fs.write('courses/Grafos/02-dfs.md', lesson('G2', null, quiz('g-2')))
    await fs.write('courses/Grafos/04-solta.md', `# Solta\n\n${quiz('g-4')}`)
    const index = await start(fs)

    const topics = (await index.contribution(QUESTIONS_BANK)).topics
    expect(topics.map((topic) => [topic.path, topic.title, topic.groups, topic.course])).toEqual([
      [
        'courses/Grafos/00-antes.md',
        'Antes',
        ['Grafos'],
        { dir: 'courses/Grafos', title: 'Grafos', lesson: 'G0', target: '00-antes' },
      ],
      [
        'courses/Grafos/01-bfs.md',
        'Largura',
        ['Grafos', 'Busca'],
        { dir: 'courses/Grafos', title: 'Grafos', lesson: 'G1', target: '01-bfs' },
      ],
      [
        'courses/Grafos/02-dfs.md',
        '02-dfs',
        ['Grafos', 'Busca'],
        { dir: 'courses/Grafos', title: 'Grafos', lesson: 'G2', target: '02-dfs' },
      ],
    ])
    // The same names as the course's own lessons.
    const [course] = await index.contribution(COURSES_LIST)
    for (const topic of topics) {
      const lessonOf = course?.lessons.find((item) => item.path === topic.path)
      const groups = [course?.title]
      if (lessonOf?.moduleName !== undefined) groups.push(lessonOf.moduleName)
      expect([topic.title, topic.course?.lesson, topic.groups]).toEqual([
        lessonOf?.title,
        lessonOf?.id,
        groups,
      ])
    }

    // A course retitled, a lesson that gains a quiz: the bank follows.
    await fs.write(
      'courses/Grafos/course.md',
      '---\ntype: course\nid: C2\ntitle: Grafos I\n---\n## Busca\n\n- [[02-dfs]]\n- [[05-nova]]\n',
    )
    await fs.write('courses/Grafos/05-nova.md', lesson('G5', 'Nova', quiz('g-5')))
    await whenIdle(index)
    expect(
      (await index.contribution(QUESTIONS_BANK)).topics.map((topic) => [topic.title, topic.groups]),
    ).toEqual([
      ['02-dfs', ['Grafos I', 'Busca']],
      ['Nova', ['Grafos I', 'Busca']],
    ])
  })
})
