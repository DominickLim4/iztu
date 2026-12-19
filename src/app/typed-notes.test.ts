import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { createIndex, createMemoryIndexCache, whenIdle, type VaultIndexHandle } from '@/vault'
import { startModules } from './modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { catalogEntry, defineModule, installModules } from '@/kernel'
import { createAppCatalog } from './typed-notes'

// What the app knows of typed notes, read from the index: which notes are lessons, courses,
// problems and roadmaps, by the titles the notes show, and the course a lesson's note is read in.

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const fast = { settleMs: 0, maxSettleMs: 0, saveDelayMs: 0, retryDelayMs: 5, progressIntervalMs: 0 }

const FILES: Record<string, string> = {
  'problems/two-sum/problem.md': '---\ntype: problem\nid: P1\ntitle: Soma de dois\n---\nTexto.\n',
  'problems/sem-titulo/problem.md': '---\ntype: problem\nid: P2\n---\nTexto.\n',
  'problems/lido/problem.md': '---\ntype: reading\nid: P3\ntitle: Problema lido\n---\n',
  'courses/a/aa-leitura.md': '---\ntype: reading\ntitle: Antes\n---\n',
  'courses/a/course.md': [
    '---',
    'type: course',
    'id: C1',
    'title: Curso A',
    '---',
    '- [[zz-aula]]',
    '- [[ab-lida|Lida no curso]]',
    '- [[03-pendente|Ainda não escrita]]',
    '',
  ].join('\n'),
  'courses/a/zz-aula.md': '---\ntype: lesson\nid: L1\ncourse: C1\ntitle: Aula Z\n---\nTexto.\n',
  'courses/a/ab-lida.md': '---\ntype: reading\ntitle: Leitura\n---\n',
  'courses/a/solta.md': 'Uma nota da pasta do curso, fora do roteiro.\n',
  'courses/b/course.md': '---\ntype: course\nid: C2\n---\n- [[aula]]\n',
  'courses/b/aula.md': '---\ntype: lesson\nid: L9\ncourse: C2\n---\nTexto.\n',
  'flashcards/x/deck.md': '---\ntype: deck\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K9\ntitle: Pacote\n---\n',
  'tracks/backend.md': '---\ntype: track\nid: T1\ntitle: Backend\n---\n## Base\n',
  'tracks/sem-titulo.md': '---\ntype: track\nid: T2\n---\n## Base\n',
  'reading/redes.md': '---\ntype: reading\ntitle: Redes\n---\n',
  'notes/comum.md': '# Comum\n',
}

let stop: () => void = () => undefined
const open: VaultIndexHandle[] = []
beforeEach(() => {
  stop = startModules(APP_MODULES)
})
afterEach(() => {
  stop()
  for (const index of open.splice(0)) index.dispose()
})

async function started(files: Record<string, string> = FILES) {
  const fs = createMemoryVaultFS()
  for (const [path, text] of Object.entries(files)) await fs.write(path, text)
  const index = createIndex(fs, VAULT_ID, createMemoryIndexCache(), fast)
  open.push(index)
  await whenIdle(index)
  const catalog = createAppCatalog({ index: () => index, subscribeIndex: () => () => undefined })
  const read = new Promise<void>((resolve) => {
    const unsubscribe = catalog.subscribe(() => {
      unsubscribe()
      resolve()
    })
  })
  const end = catalog.start()
  await read
  return { catalog, end }
}

describe('the typed notes', () => {
  it('type the files of problems, courses, their lessons and roadmaps, by their titles', async () => {
    const { catalog, end } = await started()
    expect(catalog.version()).toBe(1)
    expect(Object.fromEntries(Object.keys(FILES).map((path) => [path, catalog.get(path)]))).toEqual(
      {
        'problems/two-sum/problem.md': { type: 'problem', title: 'Soma de dois' },
        'problems/sem-titulo/problem.md': { type: 'problem', title: 'sem-titulo' },
        'problems/lido/problem.md': { type: 'problem', title: 'Problema lido' },
        'courses/a/aa-leitura.md': null,
        'courses/a/course.md': { type: 'course', title: 'Curso A' },
        'courses/a/zz-aula.md': { type: 'lesson', title: 'Aula Z' },
        'courses/a/ab-lida.md': { type: 'lesson', title: 'Lida no curso' },
        'courses/a/solta.md': null,
        'courses/b/course.md': { type: 'course', title: 'b' },
        'courses/b/aula.md': { type: 'lesson', title: 'aula' },
        'flashcards/x/deck.md': null,
        'tracks/backend.md': { type: 'track', title: 'Backend' },
        'tracks/sem-titulo.md': { type: 'track', title: 'sem-titulo' },
        'reading/redes.md': null,
        'notes/comum.md': null,
      },
    )
    // Asked in another case and Unicode form, the same note.
    expect(catalog.get('Courses/A/ZZ-Aula.md')).toEqual({ type: 'lesson', title: 'Aula Z' })
    end()
  })

  it('give a lesson’s note the course it is read in, and the target its outline links it by', async () => {
    const { catalog, end } = await started()
    const at = (path: string) => {
      const found = catalog.lessonAt(path)
      return found === null ? null : [found.course.dir, found.lesson.target]
    }
    expect(at('courses/a/zz-aula.md')).toEqual(['courses/a', 'zz-aula'])
    expect(at('courses/a/ab-lida.md')).toEqual(['courses/a', 'ab-lida'])
    expect(at('courses/b/aula.md')).toEqual(['courses/b', 'aula'])
    expect(at('COURSES/B/AULA.md')).toEqual(['courses/b', 'aula'])
    for (const path of [
      'courses/a/course.md',
      'courses/a/solta.md',
      'problems/two-sum/problem.md',
    ]) {
      expect(at(path)).toBeNull()
    }
    end()
  })
  it('give a lesson two outlines link the first course by path, as the palette lists it', async () => {
    // Before T-B2-5 the course read last won; now the one the catalog lists the lesson under.
    const { catalog, end } = await started({
      'courses/b/course.md': '---\ntype: course\nid: CB\ntitle: Curso B\n---\n- [[comum|Na B]]\n',
      'courses/a/course.md': '---\ntype: course\nid: CA\ntitle: Curso A\n---\n- [[comum|Na A]]\n',
      'courses/b/comum.md': '---\ntype: lesson\nid: L1\n---\nTexto.\n',
    })
    expect(catalog.lessonAt('courses/b/comum.md')).toEqual({
      course: { dir: 'courses/a' },
      lesson: { target: 'comum' },
    })
    expect(catalog.get('courses/b/comum.md')).toEqual({ type: 'lesson', title: 'Na A' })
    end()
  })
  it('keep a problem’s and a roadmap’s file an outline links typed as what its folder makes it', async () => {
    const { catalog, end } = await started({
      'courses/a/course.md':
        '---\ntype: course\nid: CA\ntitle: Curso A\n---\n- [[problem|Problema]]\n- [[backend|Trilha]]\n',
      'problems/x/problem.md': '---\ntype: problem\nid: P1\ntitle: Soma\n---\n',
      'tracks/backend.md': '---\ntype: track\nid: T1\ntitle: Backend\n---\n## Base\n',
    })
    expect(catalog.get('problems/x/problem.md')).toEqual({ type: 'problem', title: 'Soma' })
    expect(catalog.get('tracks/backend.md')).toEqual({ type: 'track', title: 'Backend' })
    // Still a lesson of the course that links it, for the lesson bar.
    expect(catalog.lessonAt('problems/x/problem.md')).toEqual({
      course: { dir: 'courses/a' },
      lesson: { target: 'problem' },
    })
    end()
  })
})

describe('the app’s catalog', () => {
  it('tells the modules’ places what each file is, while it follows the index', async () => {
    const { end } = await started()
    expect(catalogEntry('courses/a/ab-lida.md', 'lesson')).toMatchObject({
      kind: 'lesson',
      dir: 'courses/a',
      target: 'ab-lida',
      title: 'Lida no curso',
    })
    expect(catalogEntry('Courses/A/AB-Lida.md', 'reading')).toMatchObject({ title: 'Leitura' })
    expect(catalogEntry('courses/a/ab-lida.md', 'problem')).toBeNull()
    expect(catalogEntry('courses/a/solta.md', 'lesson')).toBeNull()
    end()
    expect(catalogEntry('courses/a/ab-lida.md', 'lesson')).toBeNull()
  })

  it('types the files of a module’s kind by the note type its definition gives', async () => {
    // A module of the test lists nothing itself: it gives the roadmaps' kind no note type, and
    // the problems' another, in place of the app's.
    stop()
    const undo = installModules([
      defineModule({
        id: 'sonda',
        label: 'Sonda',
        catalog: {
          problem: {
            label: 'Desafio',
            icon: () => null,
            note: 'desafio',
            place: (entry) => ({ name: 'file', path: entry.path }),
          },
          roadmap: {
            label: 'Trilha',
            icon: () => null,
            place: (entry) => ({ name: 'file', path: entry.path }),
          },
        },
      }),
    ])
    stop = undo
    const { catalog, end } = await started()
    expect(catalog.get('problems/two-sum/problem.md')).toEqual({
      type: 'desafio',
      title: 'Soma de dois',
    })
    expect(catalog.get('tracks/backend.md')).toBeNull()
    // Lessons, whose kind no module of this set declares, are no typed notes, and lead nowhere.
    expect(catalog.get('courses/a/zz-aula.md')).toBeNull()
    expect(catalog.lessonAt('courses/a/zz-aula.md')).toBeNull()
    end()
  })
})
