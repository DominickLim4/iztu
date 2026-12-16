import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryMountStore, createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS, VaultPath } from '@/platform/types'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'
import { QUESTIONS_BANK } from '@/vault/contrib/questions-queries'
import { composeMounts, type MountInput } from '@/vault/mounts'
import { countReads } from '@/vault/testing/index-helpers'
import { createIndex, whenIdle, type IndexOptions } from './core'
import { createMemoryIndexCache } from './memory-cache'
import { INDEX_VERSION } from './record'
import { ownEntries } from './picture'
import type { IndexCache, TreeEntry, VaultIndexHandle } from './types'

// The index over a vault with mounts shown inside it (composeMounts): what is mounted is indexed
// like the rest, says where it comes from, keeps its links inside its mount, stays out of the
// vault's health, and follows the mounts as they change.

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

const encoder = new TextEncoder()

function mount(id: string, folder: string, files: Record<string, string>): MountInput {
  return {
    id,
    origin: { organization: 'org-sintetica', turma: 'turma-manha' },
    publication: 1,
    folder,
    files: new Map(Object.entries(files).map(([path, text]) => [path, encoder.encode(text)])),
  }
}

const lesson = (id: string, title: string, body = 'Texto.') =>
  `---\ntype: lesson\nid: ${id}\ncourse: CM\ntitle: ${title}\n---\n${body}\n`

const MOUNTED_COURSE = {
  'courses/course.md':
    '---\ntype: course\nid: CM\ntitle: Grafos da turma\n---\n## Base\n- [[01-intro]]\n- [[02-busca]]\n',
  'courses/01-intro.md': lesson(
    'LM1',
    'Introdução',
    'Veja [[02-busca]] e [[Pessoal]] e [[Sumiu]].',
  ),
  'courses/02-busca.md': lesson('LM2', 'Busca'),
  'courses/vazio.md': '',
  'questions/grafos.md':
    '# Grafos\n\n```quiz\nid: qm-1\nquestion: q\noptions: [a, b]\nanswer: 0\n```\n',
}

async function setup(contents: Record<VaultPath, string> = {}) {
  const vault = createMemoryVaultFS()
  for (const [path, text] of Object.entries(contents)) await vault.write(path, text)
  const store = createMemoryMountStore()
  return { vault, store, fs: composeMounts(vault, store) }
}

async function start(
  fs: ReturnType<typeof composeMounts>,
  cache: IndexCache = createMemoryIndexCache(),
  through: VaultFS = fs,
) {
  const index = createIndex(through, VAULT_ID, cache, { ...fast, mounts: fs })
  open.push(index)
  await whenIdle(index)
  return index
}

describe('the index over mounts', () => {
  it('gives the page the vault’s own tree: what is mounted, and an area folder only it made, stay out', async () => {
    const { store, fs } = await setup({
      'notes/Pessoal.md': '# Minha',
      'questions/meu/redes.md': '# Redes',
    })
    await store.put(mount('m1', 'turma-grafos', MOUNTED_COURSE))
    const index = await start(fs)

    expect((await index.tree()).map((entry) => entry.path)).toEqual([
      'notes',
      'notes/Pessoal.md',
      'questions',
      'questions/meu',
      'questions/meu/redes.md',
    ])
    // Indexed all the same: Cursos sees it.
    expect((await index.contribution(COURSES_LIST)).map((course) => course.title)).toEqual([
      'Grafos da turma',
    ])
  })

  it('shows a mounted course in Cursos and its topics in Questões, saying where they come from', async () => {
    const { store, fs } = await setup({
      'courses/meu/course.md': '---\ntype: course\ntitle: Meu\n---\n- [[aula]]\n',
      'courses/meu/aula.md': lesson('LP', 'Aula'),
    })
    await store.put(mount('m1', 'turma-grafos', MOUNTED_COURSE))
    const index = await start(fs)

    const courses = await index.contribution(COURSES_LIST)
    expect(courses.map((course) => [course.dir, course.mount ?? null])).toEqual([
      ['courses/meu', null],
      ['courses/turma-grafos', { id: 'm1', folder: 'turma-grafos' }],
    ])
    const mounted = courses[1]
    expect(mounted?.lessons.map((one) => one.path)).toEqual([
      'courses/turma-grafos/01-intro.md',
      'courses/turma-grafos/02-busca.md',
    ])

    const { topics } = await index.contribution(QUESTIONS_BANK)
    const topic = topics.find((one) => one.path === 'questions/turma-grafos/grafos.md')
    expect(topic?.mount).toEqual({ id: 'm1', folder: 'turma-grafos' })
    expect(topic?.questions.map((question) => question.id)).toEqual(['qm-1'])
  })

  it('resolves a mounted note’s links inside its mount only', async () => {
    const { store, fs } = await setup({
      'notes/Pessoal.md': '# Minha',
      'notes/02-busca.md': '# Uma nota da pessoa com o mesmo nome',
    })
    await store.put(mount('m1', 'turma-grafos', MOUNTED_COURSE))
    const index = await start(fs)

    const from = 'courses/turma-grafos/01-intro.md'
    expect(await index.resolveLink('02-busca', from)).toBe('courses/turma-grafos/02-busca.md')
    // Nothing of the vault is reached from a mount, by name or by path.
    expect(await index.resolveLink('Pessoal', from)).toBeNull()
    expect(await index.resolveLink('notes/Pessoal', from)).toBeNull()
    expect(await index.resolveLink('../../notes/Pessoal', from)).toBeNull()
    expect((await index.backlinks('notes/Pessoal.md')).map((link) => link.from)).toEqual([])
  })

  it('resolves the vault’s links to its own notes first, and to a mount only when nothing of its own matches', async () => {
    const { store, fs } = await setup({
      'notes/02-busca.md': '# A da pessoa',
      'notes/Ligações.md': 'Ver [[02-busca]] e [[01-intro]].',
    })
    await store.put(mount('m1', 'turma-grafos', MOUNTED_COURSE))
    const index = await start(fs)

    expect(await index.resolveLink('02-busca', 'notes/Ligações.md')).toBe('notes/02-busca.md')
    expect(await index.resolveLink('01-intro', 'notes/Ligações.md')).toBe(
      'courses/turma-grafos/01-intro.md',
    )
  })

  it('leaves what is mounted out of the vault’s health', async () => {
    const { store, fs } = await setup({ 'notes/Solta.md': 'Ligação [[Nada]].' })
    await store.put(mount('m1', 'turma-grafos', MOUNTED_COURSE))
    const index = await start(fs)

    const report = await index.health()
    const paths = report.groups.flatMap((group) =>
      group.findings.map((finding) => ('path' in finding ? finding.path : '')),
    )
    expect(paths).toContain('notes/Solta.md')
    expect(paths.filter((path) => path.includes('turma-grafos'))).toEqual([])
  })

  it('follows the mounts: one stored, replaced or removed is indexed again', async () => {
    const { store, fs } = await setup({ 'notes/a.md': '# A' })
    const index = await start(fs)
    expect((await index.contribution(COURSES_LIST)).length).toBe(0)

    await store.put(mount('m1', 'turma-grafos', MOUNTED_COURSE))
    await expect
      .poll(async () => (await index.contribution(COURSES_LIST)).map((course) => course.title))
      .toEqual(['Grafos da turma'])
    const next = {
      ...MOUNTED_COURSE,
      'courses/course.md': MOUNTED_COURSE['courses/course.md'].replace('da turma', 'nova'),
    }
    await store.put(mount('m1', 'turma-grafos', next))
    await expect
      .poll(async () => (await index.contribution(COURSES_LIST)).map((course) => course.title))
      .toEqual(['Grafos nova'])
    await store.remove('m1')
    await expect.poll(async () => (await index.contribution(COURSES_LIST)).length).toBe(0)
    expect((await index.tree()).some((entry) => entry.path.includes('turma-grafos'))).toBe(false)
  })

  it('a folder of the vault that takes a mount’s place wins, and its notes are the vault’s', async () => {
    const { vault, store, fs } = await setup()
    await store.put(mount('m1', 'turma-grafos', MOUNTED_COURSE))
    const index = await start(fs)
    expect((await index.contribution(COURSES_LIST))[0]?.mount).toBeDefined()

    await vault.write('courses/turma-grafos/course.md', '---\ntype: course\ntitle: Minha\n---\n')
    await expect
      .poll(async () =>
        (await index.contribution(COURSES_LIST)).map((course) => [course.title, course.mount]),
      )
      .toEqual([['Minha', undefined]])
    const tree = (await index.tree()).map((entry) => entry.path)
    expect(tree).toContain('courses/turma-grafos/course.md')
    expect(tree).not.toContain('courses/turma-grafos/01-intro.md')
    // Its questions, which the vault does not hold, still show (in Questões, not in the tree).
    expect(tree).not.toContain('questions/turma-grafos')
    const bank = await index.contribution(QUESTIONS_BANK)
    expect(
      bank.topics.find((topic) => topic.path.startsWith('questions/turma-grafos'))?.mount?.id,
    ).toBe('m1')
  })

  it('keeps the mounts’ fingerprint with its cache: a change of mounts reads the areas again, not the rest', async () => {
    const { store, fs } = await setup({
      'notes/a.md': '# A',
      'courses/meu/course.md': '---\ntype: course\ntitle: Meu\n---\n',
    })
    await store.put(mount('m1', 'turma-grafos', MOUNTED_COURSE))
    const cache = createMemoryIndexCache()
    const first = await start(fs, cache)
    first.dispose()
    const stored = cache.stored.get(VAULT_ID)
    expect(stored?.version).toBe(INDEX_VERSION)
    expect((stored as unknown as Record<string, unknown>)['mounts']).toEqual(expect.any(String))

    // Same mounts: nothing is read again.
    const same = countReads(fs)
    await start(fs, cache, same.fs)
    expect(same.reads.filter((path) => path.endsWith('.md'))).toEqual([])

    // Another mount: the areas that hold mounts are read again, the rest of the vault is not.
    await store.put(mount('m2', 'outra', { 'courses/course.md': '---\ntype: course\n---\n' }))
    const changed = countReads(fs)
    await start(fs, cache, changed.fs)
    const notes = changed.reads.filter((path) => path.endsWith('.md'))
    expect(notes).toContain('courses/meu/course.md')
    expect(notes).toContain('courses/outra/course.md')
    expect(notes).not.toContain('notes/a.md')
  })
})

describe('the vault’s own entries', () => {
  const dir = (path: string, mount?: string): TreeEntry => ({
    path,
    kind: 'dir',
    size: 0,
    mtime: 0,
    ...(mount === undefined ? {} : { mount: { id: mount, folder: path.split('/')[1] ?? '' } }),
  })
  const file = (path: string, mount?: string): TreeEntry => ({
    ...dir(path, mount),
    kind: 'file',
    size: 1,
  })

  it('leave out what mounts show, and an area folder only they made', () => {
    const entries = [
      dir('courses'),
      dir('courses/turma', 'm1'),
      file('courses/turma/course.md', 'm1'),
      dir('questions'),
      dir('questions/meu'),
      file('questions/meu/redes.md'),
      dir('questions/turma', 'm1'),
      file('questions/turma/grafos.md', 'm1'),
      file('notes/a.md'),
    ]
    expect(ownEntries(entries).map((entry) => entry.path)).toEqual([
      'questions',
      'questions/meu',
      'questions/meu/redes.md',
      'notes/a.md',
    ])
  })

  it('are all of them without mounts', () => {
    const entries = [dir('courses'), file('notes/a.md')]
    expect(ownEntries(entries)).toEqual(entries)
  })
})
