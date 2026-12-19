import { describe, expect, it } from 'vitest'
import type { VaultFS } from '@/platform/types'
import { ToolInputError } from './errors'
import { MAX_LESSON_TEXT, getCourse, listCourses } from './courses'
import { memoryVault, sourceOf, vaultFiles } from './testing/memory-vault'
import { withVault } from './vault'

// The courses a person already has in courses/, read through the server (it no longer writes
// them): the list with its facts, a course's outline, and a lesson's text. Reading writes nothing.

const DIR = 'courses/Estruturas de dados'

const COURSE = [
  '---',
  'type: course',
  'id: c-ed',
  'title: Estruturas de dados',
  'level: iniciante',
  'category: Algoritmos/Básico',
  '---',
  'Listas, heaps e grafos, do zero.',
  '',
  '## Busca',
  '',
  '- [[01-busca-binaria|Busca binária]]',
  '- [[02-busca-em-largura|Busca em largura]]',
  '',
  '## Heaps',
  '',
  '- [[03-heap|Heap binário]]',
  '',
].join('\n')

const lesson = (id: string, title: string, body: string) =>
  `---\ntype: lesson\nid: ${id}\ncourse: c-ed\ntitle: ${title}\n---\n${body}`

const QUIZ = '```quiz\nid: q-1\nquestion: Quanto?\noptions: ["1", "2"]\nanswer: 1\n```\n'

async function withCourse(): Promise<VaultFS> {
  const fs = await memoryVault()
  await fs.write(`${DIR}/course.md`, COURSE)
  await fs.write(
    `${DIR}/01-busca-binaria.md`,
    lesson('l-1', 'Busca binária', `Busca binária divide o intervalo ao meio.\n\n${QUIZ}`),
  )
  await fs.write(`${DIR}/03-heap.md`, lesson('l-3', 'Heap binário', 'Um heap é uma árvore.\n'))
  return fs
}

function run<T>(fs: VaultFS, task: Parameters<typeof withVault<T>>[1]) {
  return withVault(sourceOf(fs), task)
}

describe('list_courses and get_course', () => {
  it('lists the courses with their facts, the pending lessons counted', async () => {
    const fs = await withCourse()
    const listed = await run(fs, (vault) => listCourses(vault))
    expect(listed.text).toContain(`- Estruturas de dados — ${DIR}`)
    expect(listed.text).toContain('categoria: Algoritmos/Básico')
    expect(listed.text).toContain('nível: iniciante')
    expect(listed.text).toContain('3 aulas')
    expect(listed.text).toContain('1 pendente')
  })

  it('says when the vault has no course', async () => {
    const fs = await memoryVault()
    expect((await run(fs, (vault) => listCourses(vault))).text).toBe('Nenhum curso no cofre ainda.')
  })

  it('reads the outline, by title or folder, with no revision to edit by', async () => {
    const fs = await withCourse()
    for (const course of ['Estruturas de dados', DIR]) {
      const outline = await run(fs, (vault) => getCourse(vault, { course }))
      expect(outline.path).toBe(DIR)
      expect(outline.text).toContain('## Busca')
      expect(outline.text).toContain('- 01-busca-binaria — Busca binária (escrita, 1 atividades)')
      expect(outline.text).toContain('- 02-busca-em-largura — Busca em largura (pendente)')
      expect(outline.text).not.toContain('Revisão')
    }
  })

  it('reads a lesson by title or outline name, and refuses a pending or unknown one', async () => {
    const fs = await withCourse()
    const before = await vaultFiles(fs)
    for (const name of ['Busca binária', '01-busca-binaria']) {
      const read = await run(fs, (vault) => getCourse(vault, { course: DIR, lesson: name }))
      expect(read.path).toBe(`${DIR}/01-busca-binaria.md`)
      expect(read.text).toContain('Busca binária divide o intervalo ao meio.')
      expect(read.text).not.toContain('Revisão')
    }
    await expect(
      run(fs, (vault) => getCourse(vault, { course: DIR, lesson: 'Busca em largura' })),
    ).rejects.toThrow(/pendente/u)
    await expect(
      run(fs, (vault) => getCourse(vault, { course: DIR, lesson: 'Grafos' })),
    ).rejects.toBeInstanceOf(ToolInputError)
    await expect(
      run(fs, (vault) => getCourse(vault, { course: 'courses/Nada' })),
    ).rejects.toBeInstanceOf(ToolInputError)
    // Reading writes nothing.
    expect(await vaultFiles(fs)).toEqual(before)
  })

  it('cuts a lesson longer than it shows whole, and says so', async () => {
    const fs = await withCourse()
    await fs.write(
      `${DIR}/03-heap.md`,
      lesson('l-3', 'Heap binário', `${'a'.repeat(MAX_LESSON_TEXT + 10)}\n`),
    )
    const read = await run(fs, (vault) => getCourse(vault, { course: DIR, lesson: '03-heap' }))
    expect(read.text).toContain(`(texto cortado em ${String(MAX_LESSON_TEXT)} caracteres)`)
  })
})
