// The current code's half of the round trip between versions (layer B, run by round-trip.ts): a
// copy of the example vault of v0.30.0 is used through the domain API over the Node adapter, as
// the app and the MCP server use it (one event of each kind the core writes, a course edited, a
// reading, a topic of questions, a custom theme and a problem created, Início and the navigation
// arranged with ids of modules), with one `ext` line (an event of a module, which nothing writes
// yet) written raw among the events. Then manifest.json beside the copy records what the old
// reader (old-reader.test.ts, run on the tag's code) must find: the counts of every query, the
// log, the settings and where the `ext` line is.
//
// It runs only when STUDY_DOM_ROUND_TRIP_NEW names the folder to write in (round-trip.ts sets it):
// the normal test run skips it.

import { cp, readdir, readFile, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { openNodeFolderVault } from '@/platform/node/folder'
import {
  addCourseLesson,
  addCustomTheme,
  appendEvent,
  createIndex,
  createMemoryIndexCache,
  createProblem,
  createReading,
  finishFocus,
  logFilePath,
  newActivityEvent,
  newAttemptEvent,
  newExtEvent,
  newLessonDoneEvent,
  newMarkChangeEvent,
  newMarkEvent,
  newReviewEvent,
  newRoadmapNodeEvent,
  newStudiedEvent,
  openVault,
  readCustomThemes,
  readEvents,
  readHomeLayout,
  readNavigationLayout,
  startFocus,
  updateCourseInfo,
  whenIdle,
  writeHomeBlocks,
  writeNavigation,
  type IndexQuery,
  type VaultIndexHandle,
} from '@/vault'
import { COURSES_LIST, COURSES_MARKS } from '@/vault/contrib/courses-queries'
import { DECKS_LIBRARY, DECKS_PACK } from '@/vault/contrib/decks-queries'
import { PROBLEMS_LIST, PROBLEMS_PATTERNS } from '@/vault/contrib/problems-queries'
import { QUESTIONS_BANK } from '@/vault/contrib/questions-queries'
import { READINGS_LIST } from '@/vault/contrib/readings-queries'
import { TASKS_LIST } from '@/vault/contrib/tasks-queries'
import { TRACKS_LIST } from '@/vault/contrib/tracks-queries'
import { extEventSchema } from '@/vault/log/events'
import { addQuestions, createQuestionTopic } from '@/vault/questions'
import { countAnswer, questionLabel, type Manifest, type Question } from './round-trip-counts'

const OUT = process.env['STUDY_DOM_ROUND_TRIP_NEW']
const TAG = 'v0.30.0'
const FIXTURE = fileURLToPath(new URL(`../../src/vault/testing/compat/${TAG}/`, import.meta.url))
const DEVICE = 'roundtrip'
const MINUTE = 60_000

interface ExpectedCall {
  method: string
  args: unknown[]
  result: unknown
}

interface Expected {
  appVersion: string
  now: string
  timeZone: string
  mtime: string
  vaultId: string
  log: { events: number; byType: Record<string, number> }
  calls: ExpectedCall[]
}

const fast = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
}

/**
 * Methods of the index of v0.30.0 that are now queries of a module (as in src/vault/compat.test.ts):
 * the current code is asked by the query, with the same arguments.
 */
const MOVED: Readonly<Record<string, IndexQuery<readonly unknown[], unknown>>> = {
  readings: READINGS_LIST,
  tasks: TASKS_LIST,
  problems: PROBLEMS_LIST,
  patterns: PROBLEMS_PATTERNS as unknown as IndexQuery<readonly unknown[], unknown>,
  questions: QUESTIONS_BANK,
  courses: COURSES_LIST,
  tracks: TRACKS_LIST,
  marks: COURSES_MARKS as unknown as IndexQuery<readonly unknown[], unknown>,
  decks: DECKS_LIBRARY as unknown as IndexQuery<readonly unknown[], unknown>,
  deck: DECKS_PACK as unknown as IndexQuery<readonly unknown[], unknown>,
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

type Item = Record<string, unknown>

/** The answer v0.30.0 gave to `method` with `args` (expected.json), for the ids of the vault. */
function answerOf(expected: Expected, method: string, args: unknown[] = []): unknown {
  const call = expected.calls.find(
    (entry) => entry.method === method && JSON.stringify(entry.args) === JSON.stringify(args),
  )
  if (call === undefined) throw new Error(`expected.json has no ${method}`)
  return call.result
}

function items(value: unknown): Item[] {
  if (!Array.isArray(value)) throw new Error('not a list')
  return value as Item[]
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('not a text')
  return value
}

describe.runIf(OUT !== undefined)(`the current code, on a vault written by ${TAG}`, () => {
  const zone = process.env['TZ']
  const out = OUT ?? ''
  const root = join(out, 'tree')
  let expected: Expected
  let fs: Awaited<ReturnType<typeof openNodeFolderVault>> | null = null
  let index: VaultIndexHandle | null = null

  beforeAll(async () => {
    expected = JSON.parse(await readFile(join(FIXTURE, 'expected.json'), 'utf8')) as Expected
    process.env['TZ'] = expected.timeZone
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(expected.now))
    await cp(join(FIXTURE, 'tree'), root, { recursive: true, errorOnExist: true, force: false })
    const mtime = new Date(expected.mtime)
    for (const file of await filesUnder(root)) await utimes(join(root, file), mtime, mtime)
    fs = await openNodeFolderVault(root)
  })

  afterAll(() => {
    index?.dispose()
    fs?.retire()
    vi.useRealTimers()
    if (zone === undefined) delete process.env['TZ']
    else process.env['TZ'] = zone
  })

  it('uses the vault and records what the old reader must find', async () => {
    if (fs === null) throw new Error('the vault was not opened')
    const vault = fs
    const opened = await openVault(vault)
    expect(opened.status).toBe('ok')

    // Ids of the vault, from the answers v0.30.0 gave for it.
    const courses = items(answerOf(expected, 'courses'))
    const marked = text(
      expected.calls.find((call) => call.method === 'marks' && call.args[0] !== 'nenhuma')?.args[0],
    )
    const markedCourse = courses.find((course) =>
      items(course['lessons']).some((lesson) => lesson['id'] === marked),
    )
    if (markedCourse === undefined) throw new Error('no course has the marked lesson')
    const markedLesson = items(markedCourse['lessons']).find((lesson) => lesson['id'] === marked)
    const pending = courses
      .flatMap((course) =>
        items(course['lessons']).map((lesson) => ({ course: text(course['id']), lesson })),
      )
      .find((entry) => entry.lesson['done'] === false)
    if (markedLesson === undefined || pending === undefined) throw new Error('no lessons')
    const untried = items(answerOf(expected, 'problems')).find(
      (problem) => problem['status'] === 'untried' && items(problem['solutions']).length > 0,
    )
    if (untried === undefined) throw new Error('no untried problem with a solution')
    const solution = items(untried['solutions'])[0] ?? {}
    const queue = answerOf(expected, 'reviewQueue', [expected.now, expected.timeZone]) as Item
    const card = text(items(queue['fresh'])[0]?.['id'])
    const track = items(answerOf(expected, 'tracks')).find((entry) =>
      items(entry['nodes']).some((node) => node['status'] === null),
    )
    const node =
      track === undefined ? undefined : items(track['nodes']).find((n) => n['status'] === null)
    if (track === undefined || node === undefined) throw new Error('no roadmap block unmarked')
    const studied = text(
      expected.calls.find((call) => call.method === 'byId' && call.args[0] !== 'nenhum')?.args[0],
    )
    const deck = expected.calls.find(
      (call) => call.method === 'deck' && call.result !== null && typeof call.result === 'object',
    )
    if (deck === undefined) throw new Error('no pack')

    // The things the user makes and edits, by the domain API.
    const at = (hour: number, minute = 0) => new Date(Date.UTC(2026, 11, 10, hour, minute))
    const reading = await createReading(
      vault,
      {
        title: 'Ida e volta entre versões',
        url: 'https://example.com/ida-e-volta',
        kind: 'artigo',
      },
      { now: at(11, 0) },
    )
    const topic = await createQuestionTopic(vault, { title: 'Ida e volta', groups: ['Testes'] })
    const added = await addQuestions(
      vault,
      topic.path,
      [
        { question: 'Uma versão antiga lê o cofre da nova?', options: ['Sim', 'Não'], answer: [0] },
        { question: 'Quantas linhas `ext` ela pula?', options: ['Uma', 'Nenhuma'], answer: [0] },
      ],
      at(11, 5),
    )
    if (added.kind !== 'saved') throw new Error('the questions were not written')
    await addCustomTheme(vault, {
      name: 'Ida e volta',
      scheme: 'dark',
      paper: '#1d2330',
      accent: '#e0a040',
    })
    const problem = await createProblem(
      vault,
      {
        title: 'Inverter lista',
        difficulty: 'easy',
        topics: ['listas'],
        patterns: ['dois ponteiros'],
        statement: 'Devolva a lista ao contrário.',
        cases: [{ args: [[1, 2, 3]], expected: [3, 2, 1] }],
        lang: 'py',
      },
      at(11, 10),
    )
    const courseDir = text(markedCourse['dir'])
    const info = await updateCourseInfo(vault, courseDir, {
      description: 'Editado pela versão nova, lido pela antiga.',
    })
    expect(info.kind).toBe('saved')
    const lesson = await addCourseLesson(
      vault,
      courseDir,
      { title: 'Módulos e pacotes', module: 0, position: 0 },
      {},
      at(11, 15),
    )
    expect(lesson.kind).toBe('saved')

    // Início and the navigation, with ids of modules this version has and v0.30.0 does not know.
    await writeNavigation(vault, [
      { group: 'today' },
      { area: 'home' },
      { area: 'study' },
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
      { area: 'readings' },
      { group: 'writing' },
      { area: 'blog', hidden: true },
    ])
    await writeHomeBlocks(vault, [
      { id: 'today' },
      { id: 'study-now' },
      { id: 'readings-queue' },
      { id: 'continue' },
      { id: 'close-day', hidden: true },
    ])

    // One event of each kind the core writes, of a device of its own, with two `ext` lines among
    // them: a module's and a plugin's.
    const lessonPath = text(markedLesson['path'])
    const lessonText = (await vault.readText(lessonPath)).text
    const passage = lessonText.split('\n').find((line) => /^[A-ZÀ-Ú].{20,}/u.test(line))
    if (passage === undefined) throw new Error('the lesson has no paragraph to mark')
    const exact = passage.slice(0, 20)
    const start = lessonText.indexOf(passage)
    const mark = newMarkEvent(
      {
        lesson: marked,
        course: text(markedCourse['id']),
        anchor: { exact, prefix: '', suffix: passage.slice(20, 40), start },
        color: 'yellow',
        comment: 'Lido pelas duas versões.',
      },
      DEVICE,
      at(13, 5),
    )
    const focus = finishFocus(
      startFocus(
        { device: DEVICE, plannedMs: 25 * MINUTE, subject: { kind: 'lesson', id: marked } },
        at(12, 30),
      ),
      at(12, 55),
    )
    if (focus.status !== 'event') throw new Error('the focus session was not recorded')
    const before = [
      newStudiedEvent({ note: studied }, DEVICE, at(12, 0)),
      newReviewEvent({ item: card, kind: 'card', rating: 3 }, DEVICE, at(12, 5)),
      newAttemptEvent(
        {
          problem: text(untried['id']),
          solution: text(solution['name']),
          lang: 'py',
          passed: 2,
          total: 2,
          durationMs: 7 * MINUTE,
          rating: 'ok',
        },
        DEVICE,
        at(12, 10),
      ),
      newActivityEvent(
        { activity: added.ids[0] ?? '', topic: topic.path, kind: 'quiz', correct: true },
        DEVICE,
        at(12, 15),
      ),
      newLessonDoneEvent(
        { lesson: text(pending.lesson['id']), course: pending.course },
        DEVICE,
        at(12, 20),
      ),
    ]
    const after = [
      focus.event,
      newRoadmapNodeEvent(
        { track: text(track['id']), node: text(node['key']), status: 'done' },
        DEVICE,
        at(13, 0),
      ),
      mark,
      newMarkChangeEvent({ mark: mark.id, lesson: marked, color: 'green' }, DEVICE, at(13, 10)),
    ]
    for (const event of before) {
      expect((await appendEvent(vault, DEVICE, event)).status).toBe('appended')
    }
    const extAt = at(12, 25).toISOString()
    const ext = extEventSchema.parse({
      v: 1,
      id: '01KCAXDQ88EXTR0VNDTR1P0000',
      at: extAt,
      device: DEVICE,
      type: 'ext',
      kind: 'readings.finished',
      data: { reading: reading.path, stars: 5, note: 'só a versão nova escreve isto' },
    })
    const extPath = logFilePath(DEVICE, extAt)
    const extText = JSON.stringify(ext)
    const logBefore = (await vault.readText(extPath)).text
    expect(logBefore.endsWith('\n')).toBe(true)
    await vault.write(extPath, `${logBefore}${extText}\n`, {
      ifUnchanged: (await vault.readText(extPath)).stat,
    })
    const extLine = logBefore.split('\n').length
    // A plugin's event (plugin.<id>.<name>), written the way the app writes it, right after.
    const pluginExt = newExtEvent(
      { kind: 'plugin.resumo-do-dia.resumo-escrito', data: { dia: '2026-12-16', notas: 3 } },
      DEVICE,
      at(12, 26),
    )
    expect(logFilePath(DEVICE, pluginExt.at)).toBe(extPath)
    expect((await appendEvent(vault, DEVICE, pluginExt, new Set([pluginExt.kind]))).status).toBe(
      'appended',
    )
    const pluginText = JSON.stringify(pluginExt)
    const pluginLine = extLine + 1
    for (const event of after) {
      expect((await appendEvent(vault, DEVICE, event)).status).toBe('appended')
    }
    expect((await vault.readText(extPath)).text.split('\n')[extLine - 1]).toBe(extText)
    expect((await vault.readText(extPath)).text.split('\n')[pluginLine - 1]).toBe(pluginText)

    // The current code reads it all: every line of the log, the `ext` ones as events.
    const log = await readEvents(vault)
    expect(log.skipped).toEqual([])
    const byType: Record<string, number> = {}
    for (const event of log.events) byType[event.type] = (byType[event.type] ?? 0) + 1
    const kinds = [...before, ...after].map((event) => event.type)
    expect(new Set(kinds)).toEqual(new Set(Object.keys(expected.log.byType)))
    const grown: Record<string, number> = { ...expected.log.byType, ext: 0 }
    for (const kind of [...kinds, 'ext', 'ext']) grown[kind] = (grown[kind] ?? 0) + 1
    expect(byType).toEqual(grown)

    index = createIndex(vault, expected.vaultId, createMemoryIndexCache(), fast)
    await whenIdle(index)
    const asked: [string, unknown[]][] = [
      ['tree', []],
      ['notes', []],
      ['search', ['python']],
      ['catalog', []],
      ['tasks', []],
      ['problems', []],
      ['patterns', [expected.now, expected.timeZone]],
      ['courses', []],
      ['marks', [marked]],
      ['reviewQueue', [expected.now, expected.timeZone]],
      ['tracks', []],
      ['activity', [expected.now, expected.timeZone]],
      ['decks', [expected.now, expected.timeZone]],
      ['deck', deck.args],
      ['profile', [expected.now, expected.timeZone]],
      ['profileHistory', [null, 40, expected.timeZone]],
      ['readings', []],
      ['health', []],
      ['questions', []],
    ]
    const questions: Question[] = []
    for (const [method, args] of asked) {
      const query = Object.hasOwn(MOVED, method) ? MOVED[method] : undefined
      const methods = index as unknown as Record<string, (...input: unknown[]) => Promise<unknown>>
      const answer =
        query !== undefined
          ? await index.contribution(query, ...args)
          : await methods[method]?.apply(index, args)
      if (answer === undefined)
        throw new Error(`the index has no ${questionLabel({ method, args })}`)
      questions.push({ method, args, counts: countAnswer(method, answer) })
    }

    // What was made is there: the counts grew from the ones of v0.30.0 by what this test wrote.
    const countsOf = (method: string) =>
      questions.find((question) => question.method === method)?.counts ?? {}
    const baseline = (method: string, args: unknown[] = []) =>
      countAnswer(method, answerOf(expected, method, args))
    expect(countsOf('readings')['readings']).toBe((baseline('readings')['readings'] ?? 0) + 1)
    expect(countsOf('problems')['problems']).toBe((baseline('problems')['problems'] ?? 0) + 1)
    expect(countsOf('questions')['topics']).toBe((baseline('questions')['topics'] ?? 0) + 1)
    expect(countsOf('courses')['lessons']).toBe((baseline('courses')['lessons'] ?? 0) + 1)
    expect(countsOf('courses')['done']).toBe((baseline('courses')['done'] ?? 0) + 1)
    // A lesson's marks are its `mark` and `mark-change` events: this test wrote one of each.
    expect(countsOf('marks')['marks']).toBe((baseline('marks', [marked])['marks'] ?? 0) + 2)
    expect(countsOf('tracks')['status:done']).toBe((baseline('tracks')['status:done'] ?? 0) + 1)
    expect(problem.dir.startsWith('problems/')).toBe(true)

    const navigation = (await readNavigationLayout(vault)).entries
    const home = (await readHomeLayout(vault)).blocks
    const themes = (await readCustomThemes(vault)).themes.map((theme) => theme.name)
    expect(themes).toContain('Ida e volta')

    index.dispose()
    index = null
    const manifest: Manifest = {
      about: `What the current code wrote in tree/ (a copy of the example vault of ${TAG}), made by scripts/compat/new-writer.test.ts for scripts/compat/old-reader.test.ts.`,
      appVersion: expected.appVersion,
      tag: TAG,
      now: expected.now,
      timeZone: expected.timeZone,
      vaultId: expected.vaultId,
      device: DEVICE,
      exts: [
        { path: extPath, line: extLine, text: extText },
        { path: extPath, line: pluginLine, text: pluginText },
      ],
      log: { events: log.events.length, byType },
      navigation,
      home,
      themes,
      questions,
    }
    await writeFile(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  })
})
