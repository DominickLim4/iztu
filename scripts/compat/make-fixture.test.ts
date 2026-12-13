// Makes the example vault of a released version and the answers of that version's index for it:
// `src/vault/testing/compat/<version>/tree/` (the files as they are on disk) and `expected.json`
// beside it, which `src/vault/compat.test.ts` checks the current code against. It is meant to run
// on the code of the release's tag, never on main (here it is skipped: it runs only when
// STUDY_DOM_COMPAT_OUT names an output folder). Everything in it is synthetic: the app's example
// content (src/samples) and a few more items written by the domain API of that version, with a
// fixed clock, a fixed time zone and ULIDs drawn from a fixed seed, so two runs write the same bytes.
//
// To make the fixture again (v0.30.0 as the example), from the repository's folder:
//
//   git worktree add --detach ../study-dom-wt/v0.30.0 v0.30.0
//   cd ../study-dom-wt/v0.30.0 && npm ci
//   mkdir -p scripts/compat && cp <main>/scripts/compat/make-fixture.test.ts scripts/compat/
//   sed -i '' 's#@/samples/#@/app/samples/#' scripts/compat/make-fixture.test.ts   (tags up to
//     v0.30.x, where the example content was still in src/app/samples)
//   STUDY_DOM_COMPAT_OUT=/tmp/compat-out npx vitest run --project unit scripts/compat/make-fixture.test.ts
//   rm -rf <main>/src/vault/testing/compat/v0.30.0
//   mkdir -p <main>/src/vault/testing/compat/v0.30.0
//   cp -R /tmp/compat-out/tree /tmp/compat-out/expected.json <main>/src/vault/testing/compat/v0.30.0/
//   cd <main> && git worktree remove --force ../study-dom-wt/v0.30.0
//
// The output folder must not hold a `tree` yet. Only what the tag's code exports is used: a later
// version of this file may need adjusting to run on an older tag.

import { mkdir, readdir, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { INDEX_METHODS } from '@/app/workers/index-protocol'
import { COURSES } from '@/samples/courses'
import { NOTE_IDS, NOTES_DIR, WELCOME_NOTE } from '@/samples/notes'
import { PROBLEMS } from '@/samples/problems'
import { seedSampleContent } from '@/samples/seed'
import { stableId } from '@/samples/writer'
import { openNodeFolderVault } from '@/platform/node/folder'
import type { VaultFS } from '@/platform/types'
import {
  addCustomTheme,
  addTreeSection,
  appendEvent,
  captureTask,
  createIndex,
  createMemoryIndexCache,
  createReading,
  createVault,
  finishFocus,
  HEALTH_KINDS,
  newActivityEvent,
  newAttemptEvent,
  newMarkChangeEvent,
  newMarkEvent,
  newReviewEvent,
  newRoadmapNodeEvent,
  newStudiedEvent,
  newLessonDoneEvent,
  openVault,
  readEvents,
  startFocus,
  whenIdle,
  writeFolderAppearance,
  writeHomeBlocks,
  writeNavigation,
  writeReadingStatus,
  writeReviewSettings,
  type VaultIndexHandle,
} from '@/vault'
import { logEventSchema } from '@/vault/log/events'
import { addQuestions, createQuestionTopic } from '@/vault/questions'
import { SAMPLE_DECKS } from '@/vault/testing/deck-sample'

// ULIDs from a fixed seed, with the time they are given (or the faked clock's).
vi.mock('ulid', async (importOriginal) => {
  const real = await importOriginal<typeof import('ulid')>()
  let state = 20_261_210
  const prng = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
  return { ...real, ulid: (seedTime?: number) => real.ulid(seedTime ?? Date.now(), prng) }
})

const OUT = process.env['STUDY_DOM_COMPAT_OUT']
const APP_VERSION = '0.30.0'
const NOW = '2026-12-10T15:30:00.000Z'
const TIME_ZONE = 'America/Sao_Paulo'
/** Every file's change time: Git does not keep them, so the checking test sets them again. */
const MTIME = '2026-12-10T15:00:00.000Z'
const DEVICE = 'compat'
const MINUTE = 60_000

const fast = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
}

/**
 * Maps and Sets written out explicitly, keys in order, fractions to 12 significant digits: the
 * same answer is the same text.
 */
function plain(value: unknown): unknown {
  if (value instanceof Map) {
    return { $map: [...value.entries()].map(([key, item]) => [plain(key), plain(item)]) }
  }
  if (value instanceof Set) return { $set: [...value].map(plain) }
  if (value instanceof Date) return { $date: value.toISOString() }
  // The search's scores add floats in the order the notes were read, which varies by a last bit.
  if (typeof value === 'number' && !Number.isInteger(value)) return Number(value.toPrecision(12))
  if (Array.isArray(value)) return value.map(plain)
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return Object.fromEntries(entries.map(([key, item]) => [key, plain(item)]))
  }
  return value
}

async function filesUnder(root: string, dir = ''): Promise<string[]> {
  const found: string[] = []
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    const path = dir === '' ? entry.name : `${dir}/${entry.name}`
    if (entry.isDirectory()) found.push(...(await filesUnder(root, path)))
    else found.push(path)
  }
  return found.sort()
}

/** The items the example content does not have, written by the domain API of this version. */
async function writeExtras(fs: VaultFS, now: Date): Promise<void> {
  const ago = (days: number, hour: number, minute = 0) => {
    const date = new Date(now.getTime() - days * 86_400_000)
    date.setHours(hour, minute, 0, 0)
    return date
  }
  const today = (offset: number) => {
    const date = new Date(now)
    date.setDate(date.getDate() + offset)
    return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  // Readings: one of each state.
  await createReading(
    fs,
    { title: 'Como funciona o garbage collector', url: 'https://example.com/gc', kind: 'artigo' },
    { now: ago(20, 9) },
  )
  const video = await createReading(
    fs,
    { title: 'Aula sobre árvores B', url: 'https://example.org/videos/arvores-b', kind: 'video' },
    { now: ago(12, 9) },
  )
  const book = await createReading(
    fs,
    { title: 'Estruturas de dados em Python', url: '', kind: 'livro' },
    { now: ago(40, 9) },
  )
  await writeReadingStatus(fs, video.path, 'lendo')
  await writeReadingStatus(fs, book.path, 'lido')

  // Questions: a topic of the bank with three questions.
  const topic = await createQuestionTopic(fs, { title: 'Camada de transporte', groups: ['Redes'] })
  const added = await addQuestions(
    fs,
    topic.path,
    [
      {
        question: 'Qual protocolo garante a entrega em ordem?',
        options: ['UDP', 'TCP', 'IP'],
        answer: [1],
        explanation: 'O TCP numera os segmentos.',
      },
      {
        question: 'O UDP abre conexão antes de enviar.',
        options: ['Certo', 'Errado'],
        answer: [1],
      },
      {
        question: 'Quais usam portas?',
        options: ['TCP', 'UDP', 'ICMP'],
        answer: [0, 1],
      },
    ],
    ago(9, 20),
  )
  if (added.kind !== 'saved') throw new Error('the questions were not written')

  // Tasks: two captured into today's daily note, one with a date and a priority.
  await captureTask(fs, 'Revisar busca binária', { due: today(2), priority: 'high' }, now)
  await captureTask(fs, 'Ler sobre heaps', {}, ago(0, 8))

  // Settings: the navigation and Início arranged, review settings, a section of the notes tree,
  // a custom theme and a folder's appearance.
  await writeNavigation(fs, [
    { group: 'today' },
    { area: 'home' },
    { area: 'tasks' },
    { area: 'review' },
    { group: 'practice' },
    { area: 'problems' },
    { area: 'questions' },
    { group: 'library' },
    { area: 'notes' },
    { area: 'courses' },
    { area: 'tracks' },
    { area: 'decks' },
    { area: 'readings', hidden: true },
    { group: 'writing' },
    { area: 'blog' },
  ])
  await writeHomeBlocks(fs, [
    { id: 'today' },
    { id: 'study-now' },
    { id: 'continue' },
    { id: 'retention', hidden: true },
    { id: 'first-steps', hidden: true },
    { id: 'close-day' },
  ])
  await writeReviewSettings(fs, { newPerDay: 15 })
  await addTreeSection(fs, 'Faculdade')
  await addCustomTheme(fs, {
    name: 'Papel verde',
    scheme: 'light',
    paper: '#f4f1e8',
    accent: '#2f6f4f',
  })
  await writeFolderAppearance(fs, `${NOTES_DIR}/Python`, { icon: 'book-open', color: 'blue' })

  // Events of a second device: the kinds and variants the example history does not write.
  const python = COURSES[0]
  if (python === undefined) throw new Error('no example course')
  const courseId = stableId(`curso-${python.key}`)
  const firstLesson = stableId(`aula-${python.key}-0`)
  const thirdLesson = stableId(`aula-${python.key}-2`)
  const passage = 'Uma variável dá nome a um valor.'
  let start = -1
  for (const entry of await fs.list('courses', { recursive: true })) {
    if (entry.kind !== 'file' || !entry.path.endsWith('.md')) continue
    const { text } = await fs.readText(entry.path)
    if (text.includes(`id: ${firstLesson}`)) start = text.indexOf(passage)
  }
  if (start < 0) throw new Error('the first lesson was not found')
  const problem = PROBLEMS[0]
  if (problem === undefined) throw new Error('no example problem')
  const problemId = stableId(`problema-${problem.input.title}`)
  const problemFiles = await fs.list('problems', { recursive: true })
  let problemDir = ''
  for (const entry of problemFiles) {
    if (entry.kind !== 'file' || !entry.path.endsWith('/problem.md')) continue
    const { text } = await fs.readText(entry.path)
    if (text.includes(`id: ${problemId}`)) problemDir = entry.path.slice(0, -'/problem.md'.length)
  }
  const solution = problemFiles.find(
    (entry) => entry.kind === 'file' && entry.path.startsWith(`${problemDir}/solutions/`),
  )
  if (problemDir === '' || solution === undefined) throw new Error('no example solution')
  const [rightQuestion, wrongQuestion] = added.ids

  // What appendEvent takes, in every version this runs on (the tag's code and the current one).
  const events: Parameters<typeof appendEvent>[2][] = []
  const mark = newMarkEvent(
    {
      lesson: firstLesson,
      course: courseId,
      anchor: { exact: passage, prefix: '', suffix: ' Python descobre', start },
      color: 'yellow',
      comment: 'Lembrar: tipagem dinâmica.',
    },
    DEVICE,
    ago(6, 19, 45),
  )
  const second = newMarkEvent(
    {
      lesson: firstLesson,
      course: courseId,
      anchor: {
        exact: 'Python descobre o tipo sozinho.',
        prefix: 'valor. ',
        suffix: '',
        start: start + 33,
      },
      color: 'green',
    },
    DEVICE,
    ago(6, 19, 47),
  )
  events.push(mark, second)
  events.push(
    newMarkChangeEvent({ mark: mark.id, lesson: firstLesson, color: 'blue' }, DEVICE, ago(5, 20)),
    newMarkChangeEvent(
      { mark: mark.id, lesson: firstLesson, comment: 'Tipagem dinâmica e forte.' },
      DEVICE,
      ago(5, 20, 2),
    ),
    newMarkChangeEvent({ mark: second.id, lesson: firstLesson, removed: true }, DEVICE, ago(4, 21)),
    newReviewEvent({ item: problemId, kind: 'problem', rating: 2 }, DEVICE, ago(3, 7, 30)),
    newReviewEvent({ item: problemId, kind: 'problem', rating: 4 }, DEVICE, ago(1, 7, 30)),
    newActivityEvent(
      {
        activity: 'e-py-laco-1',
        lesson: thirdLesson,
        kind: 'exercise',
        correct: false,
        passed: 1,
        total: 3,
      },
      DEVICE,
      ago(2, 20, 10),
    ),
    newActivityEvent(
      {
        activity: 'e-py-laco-1',
        lesson: thirdLesson,
        kind: 'exercise',
        correct: true,
        passed: 3,
        total: 3,
      },
      DEVICE,
      ago(2, 20, 25),
    ),
    newActivityEvent(
      { activity: rightQuestion ?? '', topic: topic.path, kind: 'quiz', correct: true },
      DEVICE,
      ago(2, 21),
    ),
    newActivityEvent(
      { activity: wrongQuestion ?? '', topic: topic.path, kind: 'quiz', correct: false },
      DEVICE,
      ago(2, 21, 1),
    ),
    newAttemptEvent(
      {
        problem: problemId,
        solution: solution.path.slice(solution.path.lastIndexOf('/') + 1),
        lang: 'py',
        passed: 2,
        total: 2,
        durationMs: 9 * MINUTE,
        rating: 'hard',
      },
      DEVICE,
      ago(3, 7, 10),
    ),
    newLessonDoneEvent({ lesson: thirdLesson, course: courseId }, DEVICE, ago(2, 20, 30)),
    newStudiedEvent({ note: NOTE_IDS.grafos }, DEVICE, ago(1, 22)),
  )
  const track = (await fs.list('tracks', { recursive: true })).find(
    (entry) => entry.kind === 'file' && entry.path.endsWith('.md'),
  )
  if (track === undefined) throw new Error('no example roadmap')
  const trackId = /^id: (\S+)$/mu.exec((await fs.readText(track.path)).text)?.[1]
  if (trackId === undefined) throw new Error('the roadmap has no id')
  events.push(
    newRoadmapNodeEvent({ track: trackId, node: 'extra', status: 'doing' }, DEVICE, ago(3, 21)),
    newRoadmapNodeEvent({ track: trackId, node: 'extra', status: null }, DEVICE, ago(2, 21)),
  )
  const drawingStart = ago(1, 14)
  const focus = finishFocus(
    startFocus(
      {
        device: DEVICE,
        plannedMs: 30 * MINUTE,
        subject: { kind: 'drawing', path: 'drawings/Exemplos/Grafo de exemplo.excalidraw' },
      },
      drawingStart,
    ),
    new Date(drawingStart.getTime() + 30 * MINUTE),
  )
  if (focus.status !== 'event') throw new Error('the focus session was not recorded')
  const lessonFocusStart = ago(2, 19)
  const lessonFocus = finishFocus(
    startFocus(
      {
        device: DEVICE,
        plannedMs: 25 * MINUTE,
        subject: { kind: 'lesson', id: firstLesson },
      },
      lessonFocusStart,
    ),
    new Date(lessonFocusStart.getTime() + 25 * MINUTE),
  )
  if (lessonFocus.status !== 'event') throw new Error('the focus session was not recorded')
  events.push(focus.event, lessonFocus.event)
  events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1))
  for (const event of events) {
    const result = await appendEvent(fs, DEVICE, event)
    if (result.status !== 'appended') throw new Error(`event not appended: ${result.status}`)
  }
}

/**
 * What Saúde dos dados lists, left as another program or a hand leaves it (no screen of the app
 * writes these): a broken link and an orphan note, an empty file, a card that cannot be reviewed
 * and one written twice, a problem and a reading with something wrong, a roadmap item that points
 * to nothing.
 */
async function writeUntidy(fs: VaultFS, now: Date): Promise<void> {
  const created = new Date(now.getTime() - 30 * 86_400_000).toISOString()
  const note = (name: string, body: string) =>
    `---\nid: ${stableId(`compat-${name}`)}\ncreated: ${created}\n---\n${body}`
  const files: [string, string][] = [
    [
      'notes/Rascunhos/Ideias soltas.md',
      note('ideias', '# Ideias soltas\n\nVer depois: [[Nota que não existe]].\n'),
    ],
    ['notes/Rascunhos/Vazia.md', ''],
    [
      'notes/Rascunhos/Cartões soltos.md',
      note(
        'cartoes',
        [
          '# Cartões soltos',
          '',
          'Ligada a [[Grafos]].',
          '',
          '```card',
          'id: c-sem-verso',
          'front: Só a frente',
          '```',
          '',
          '```card',
          'id: c-py-aula-tipos',
          'front: Como descobrir o tipo de um valor em Python?',
          'back: "`type(valor)`"',
          '```',
          '',
        ].join('\n'),
      ),
    ],
    [
      'problems/Sem título/problem.md',
      `---\ntype: problem\nid: ${stableId('compat-problema')}\ndifficulty: impossível\n---\n## Enunciado\n\nFalta o título.\n`,
    ],
    [
      'reading/Link estranho.md',
      `---\ntype: reading\nid: ${stableId('compat-leitura')}\ntitle: "Link estranho"\nurl: "ftp://example.com/arquivo"\nkind: artigo\nstatus: quero\nadded: 2026-11-01\n---\n`,
    ],
    [
      'tracks/Rascunho de trilha.md',
      `---\ntype: track\nid: ${stableId('compat-trilha')}\ntitle: "Rascunho de trilha"\n---\n## Começo\n\n- [[Aula que não existe]]\n- [[Grafos]]\n`,
    ],
  ]
  for (const [path, text] of files) await fs.write(path, text, { ifUnchanged: null })
}

describe.runIf(OUT !== undefined)(`the v${APP_VERSION} compatibility fixture`, () => {
  const zone = process.env['TZ']
  let index: VaultIndexHandle | null = null

  beforeAll(() => {
    process.env['TZ'] = TIME_ZONE
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(NOW))
  })

  afterAll(() => {
    index?.dispose()
    vi.useRealTimers()
    if (zone === undefined) delete process.env['TZ']
    else process.env['TZ'] = zone
  })

  it('writes the vault and the answers of the index', async () => {
    const out = OUT ?? ''
    const root = join(out, 'tree')
    expect(await stat(root).catch(() => null)).toBeNull()
    await mkdir(root, { recursive: true })
    const fs = await openNodeFolderVault(root)
    const now = new Date(NOW)

    const vault = await createVault(fs, new Date(Date.parse(NOW) - 300 * 86_400_000))
    const report = await seedSampleContent(fs, now)
    expect(report.kept).toBe(0)
    await writeExtras(fs, now)
    await writeUntidy(fs, now)

    // Git keeps no change times: every file gets the same one, here and in the checking test.
    const files = await filesUnder(root)
    const mtime = new Date(MTIME)
    for (const file of files) await utimes(join(root, file), mtime, mtime)

    const opened = await openVault(fs)
    expect(opened.status).toBe('ok')
    const log = await readEvents(fs)
    expect(log.skipped).toEqual([])
    const byType: Record<string, number> = {}
    for (const event of log.events) byType[event.type] = (byType[event.type] ?? 0) + 1
    // Every kind the tag's code writes: `ext` (events of modules) is read, and nothing writes it yet.
    const kinds = logEventSchema.options
      .map((option) => option.shape.type.value)
      .filter((kind) => kind !== 'ext')
    expect(Object.keys(byType).sort()).toEqual([...kinds].sort())

    index = createIndex(fs, vault.info.vaultId, createMemoryIndexCache(), fast)
    await whenIdle(index)

    const call = index as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>
    const calls: { method: string; args: unknown[]; result: unknown }[] = []
    const ask = async (method: string, ...args: unknown[]) => {
      const answer = call[method]
      if (answer === undefined) throw new Error(`no method ${method}`)
      const result = await answer.apply(index, args)
      calls.push({ method, args, result: plain(result) })
      return result
    }

    const lesson = stableId('aula-python-0')
    await ask('tree')
    await ask('note', WELCOME_NOTE)
    await ask('note', `${NOTES_DIR}/Algoritmos/Pilhas e filas.md`)
    await ask('note', `${NOTES_DIR}/Não existe.md`)
    await ask('notes')
    await ask('noteList')
    await ask('byId', NOTE_IDS.grafos)
    await ask('byId', 'nenhum')
    await ask('backlinks', `${NOTES_DIR}/Algoritmos/Complexidade de algoritmos.md`)
    await ask('backlinks', `${NOTES_DIR}/Python/Variáveis e tipos.md`)
    await ask('resolveLink', 'Pilhas e filas', WELCOME_NOTE)
    await ask('resolveLink', 'Não existe', WELCOME_NOTE)
    await ask('search', 'python')
    await ask('search', 'busca bin', 5)
    await ask('search', 'grafo')
    await ask('catalog')
    await ask('tasks')
    await ask('problems')
    await ask('patterns', NOW, TIME_ZONE)
    await ask('courses')
    await ask('reviewQueue', NOW, TIME_ZONE)
    await ask('tracks')
    await ask('activity', NOW, TIME_ZONE)
    await ask('decks', NOW, TIME_ZONE)
    await ask('deck', SAMPLE_DECKS.python, NOW, TIME_ZONE)
    await ask('deck', 'flashcards/Não existe', NOW, TIME_ZONE)
    await ask('profile', NOW, TIME_ZONE)
    const first = (await ask('profileHistory', null, 40, TIME_ZONE)) as { next: string | null }
    expect(first.next).not.toBeNull()
    await ask('profileHistory', first.next, 40, TIME_ZONE)
    await ask('readings')
    const health = (await ask('health')) as { groups: { kind: string }[] }
    expect(health.groups.map((group) => group.kind)).toEqual([...HEALTH_KINDS])
    await ask('marks', lesson)
    await ask('marks', 'nenhuma')
    await ask('questions')

    // Every method of the index is answered, except rebuild (it answers nothing).
    expect(new Set(calls.map((item) => item.method))).toEqual(
      new Set(INDEX_METHODS.filter((method) => method !== 'rebuild')),
    )
    index.dispose()
    index = null
    fs.retire()
    expect(await filesUnder(root)).toEqual(files)

    const expected = {
      about: `Answers of the index of v${APP_VERSION} for tree/, made by scripts/compat/make-fixture.test.ts on the tag's code.`,
      appVersion: APP_VERSION,
      now: NOW,
      timeZone: TIME_ZONE,
      mtime: MTIME,
      vaultId: vault.info.vaultId,
      files: files.length,
      log: { events: log.events.length, byType: plain(byType) },
      calls,
    }
    await writeFile(join(out, 'expected.json'), `${JSON.stringify(expected, null, 2)}\n`)
  })
})
