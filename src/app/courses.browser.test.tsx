import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands, isAvailable, runCommand, type Command } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { routeHref } from './router'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'
import { startModules } from '@/app/modules'
import { APP_MODULES_WITH_COURSES } from '@/app/testing/modules-with-courses'

// The app with Cursos' area as it was (its code stays until it is removed for good), installed
// over the app's own (the setup file's) for these tests.
let stopCourses: () => void = () => undefined
beforeAll(() => {
  stopCourses = startModules(APP_MODULES_WITH_COURSES)
})
afterAll(() => {
  stopCourses()
})

// Cursos as the rest of the app knows it, wherever its code lives: its commands in the palette
// (ids, titles, groups, words, the two whose title says what they will do), where each one is
// offered and what the ones that lead somewhere open, the title of each of its screens, and its row
// in Configurações › Revisão.

let root: Root | undefined

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

async function writeVault(fs: VaultFS): Promise<void> {
  await fs.write(
    'courses/Python/course.md',
    '---\ntype: course\nid: c-py\ntitle: Python\n---\nDo zero.\n\n## Básico\n- [[01-a]]\n## Funções\n- [[02-b]]\n',
  )
  await fs.write(
    'courses/Python/01-a.md',
    '---\ntype: lesson\nid: l-a\ncourse: c-py\ntitle: Variáveis\n---\nUm nome para um valor.\n',
  )
  await fs.write(
    'courses/Python/02-b.md',
    '---\ntype: lesson\nid: l-b\ncourse: c-py\ntitle: Definir funções\n---\nUm nome para um trecho.\n',
  )
}

async function mount(): Promise<void> {
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  const session = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  const theme = createThemeController(
    {
      local: platform.local,
      systemQuery: {
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
      apply: applyThemeToDocument,
    },
    DEFAULT_THEME_SETTING,
  )
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await session.open()
  root.render(
    <App
      platform={platform}
      session={session}
      theme={theme}
      sidebar={createSidebarState(platform.local, false)}
      apple={false}
    />,
  )
  await userEvent.click(page.getByRole('button', { name: 'Começar' }))
  await expect.element(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  const fs = session.vaultFs()
  if (fs === null) throw new Error('no vault')
  await writeVault(fs)
}

const panes = () => [...document.querySelectorAll<HTMLElement>('[data-pane-id]')]

/** The pane with the focus: the only one, or the one marked so among several. */
const focusedPane = () =>
  panes().length === 1 ? panes()[0] : panes().find((pane) => pane.hasAttribute('data-focused'))

/** The title of the screen in the focused pane. */
const heading = () => focusedPane()?.querySelector('h1')?.textContent.trim() ?? null

/** The commands of Cursos, in the order the palette has them. */
const ofCourses = (): Command[] =>
  getCommands().filter(({ id }) => id === 'nav.courses' || id.startsWith('courses.'))

function command(id: string): Command {
  const found = getCommands().find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no command ${id}`)
  return found
}

const described = (commands: readonly Command[]) =>
  commands.map(({ id, title, group, keywords }) => ({ id, title, group, keywords }))

/** The commands of Cursos the palette offers now. */
const offered = (): string[] =>
  ofCourses()
    .filter((candidate) => isAvailable(candidate))
    .map(({ id }) => id)

const ANYWHERE = ['nav.courses', 'courses.new', 'courses.import']

/** The lesson "Variáveis" read on its course's screen, once its text and its marks are there. */
async function readLesson(): Promise<void> {
  location.hash = '#/courses/Python/01-a'
  await expect.element(page.getByText('Um nome para um valor.')).toBeVisible()
  await expect.poll(() => isAvailable(command('courses.marks')), { timeout: 10_000 }).toBe(true)
}

describe('the commands of Cursos', () => {
  it('keep their ids, titles, groups and words', async () => {
    await mount()
    expect(described(ofCourses())).toEqual([
      {
        id: 'nav.courses',
        title: 'Ir para Cursos',
        group: 'Navegação',
        keywords: ['cursos', 'aulas', 'courses', 'estudar'],
      },
      {
        id: 'courses.new',
        title: 'Novo curso',
        group: 'Cursos',
        keywords: ['curso', 'novo', 'gerar', 'ia', 'assistente', 'course'],
      },
      {
        id: 'courses.import',
        title: 'Importar curso ou problema',
        group: 'Cursos',
        keywords: ['importar', 'pacote', 'zip', 'curso', 'problema', 'import'],
      },
      {
        id: 'courses.conclude',
        title: 'Concluir aula',
        group: 'Cursos',
        keywords: ['concluir', 'aula', 'terminar', 'lesson'],
      },
      {
        id: 'courses.write',
        title: 'Escrever no curso',
        group: 'Cursos',
        keywords: ['escrever', 'editar', 'curso', 'aula', 'modo', 'write'],
      },
      {
        id: 'courses.read',
        title: 'Ler o curso',
        group: 'Cursos',
        keywords: ['ler', 'leitura', 'visualizar', 'curso', 'aula', 'modo', 'read'],
      },
      {
        id: 'courses.mark',
        title: 'Marcar trecho selecionado',
        group: 'Cursos',
        keywords: ['marca-texto', 'marcar', 'destacar', 'grifar', 'trecho', 'highlight'],
      },
      {
        id: 'courses.comment',
        title: 'Comentar trecho selecionado',
        group: 'Cursos',
        keywords: ['comentar', 'comentário', 'nota', 'trecho', 'marca-texto', 'comment'],
      },
      {
        id: 'courses.marks',
        title: 'Ver marcas da aula',
        group: 'Cursos',
        keywords: ['marcas', 'marca-texto', 'comentários', 'destaques', 'lista'],
      },
      {
        id: 'courses.notesBeside',
        title: 'Abrir notas ao lado do curso',
        group: 'Cursos',
        keywords: [
          'notas ao lado',
          'bloco de notas',
          'dividir',
          'tela dividida',
          'anotar',
          'curso',
        ],
      },
      {
        id: 'courses.swapBeside',
        title: 'Trocar curso e notas de lado',
        group: 'Cursos',
        keywords: ['trocar', 'lado', 'notas ao lado', 'inverter', 'curso'],
      },
      {
        id: 'courses.trash',
        title: 'Mover curso para a lixeira…',
        group: 'Cursos',
        keywords: ['apagar', 'excluir', 'deletar', 'remover', 'lixeira', 'curso', 'delete'],
      },
      {
        id: 'courses.topics',
        title: 'Recolher tópicos do curso',
        group: 'Cursos',
        keywords: ['tópicos', 'topicos', 'sumário', 'barra', 'curso', 'aulas'],
      },
    ])
  })

  it('are offered where they can act: anywhere, on a course, on a lesson read or written', async () => {
    await mount()
    expect(offered()).toEqual(ANYWHERE)

    location.hash = '#/courses'
    await expect.element(page.getByRole('link', { name: /Python/ }).first()).toBeVisible()
    expect(heading()).toBe('Cursos')
    expect(offered()).toEqual(ANYWHERE)

    // The course's presentation: no lesson to conclude or to mark.
    location.hash = '#/courses/Python'
    await expect.element(page.getByText('Do zero.')).toBeVisible()
    expect(offered()).toEqual([
      ...ANYWHERE,
      'courses.write',
      'courses.notesBeside',
      'courses.trash',
      'courses.topics',
    ])

    // A lesson read: it can be concluded, and its marks listed; marking waits for a selection.
    await readLesson()
    await expect
      .poll(offered, { timeout: 10_000 })
      .toEqual([
        ...ANYWHERE,
        'courses.conclude',
        'courses.write',
        'courses.marks',
        'courses.notesBeside',
        'courses.trash',
        'courses.topics',
      ])

    // The same lesson written: "Ler o curso" in the place of "Escrever no curso", and no marks.
    location.hash = '#/courses/Python/01-a?escrever'
    await expect
      .poll(offered, { timeout: 10_000 })
      .toEqual([
        ...ANYWHERE,
        'courses.conclude',
        'courses.read',
        'courses.notesBeside',
        'courses.trash',
        'courses.topics',
      ])
  })

  it('offer to conclude a lesson shown as a note, and nothing else of the course’s screen', async () => {
    await mount()
    await readLesson()
    await userEvent.click(page.getByRole('button', { name: 'Mais ações do curso' }))
    await userEvent.click(page.getByRole('menuitem', { name: 'Abrir no editor de notas' }))
    await expect.poll(() => location.hash).toBe('#/notes/courses/Python/01-a.md')
    await expect.poll(offered, { timeout: 10_000 }).toEqual([...ANYWHERE, 'courses.conclude'])
  })

  it('go to the list, and show "Novo curso" and the import', async () => {
    await mount()
    expect(runCommand('nav.courses')).toBe(true)
    await expect.poll(() => location.hash).toBe('#/courses')
    await expect.element(page.getByRole('heading', { level: 1, name: 'Cursos' })).toBeVisible()
    expect(runCommand('courses.new')).toBe(true)
    await expect.element(page.getByRole('dialog', { name: 'Novo curso' })).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(page.getByRole('dialog', { name: 'Novo curso' })).not.toBeInTheDocument()
    expect(runCommand('courses.import')).toBe(true)
    await expect
      .element(page.getByRole('dialog', { name: 'Importar cursos e problemas' }))
      .toBeVisible()
  })

  it('switch a lesson between written and read, at its two addresses', async () => {
    await mount()
    await readLesson()
    expect(runCommand('courses.write')).toBe(true)
    await expect.poll(() => location.hash).toBe('#/courses/Python/01-a?escrever')
    await expect.poll(() => isAvailable(command('courses.read'))).toBe(true)
    expect(runCommand('courses.read')).toBe(true)
    await expect.poll(() => location.hash).toBe('#/courses/Python/01-a')
  })

  it('conclude the lesson in the focused pane, once', async () => {
    await mount()
    await readLesson()
    await expect.poll(() => isAvailable(command('courses.conclude'))).toBe(true)
    expect(runCommand('courses.conclude')).toBe(true)
    await expect.element(page.getByText('Aula “Variáveis” concluída.')).toBeVisible()
    await expect
      .poll(() => isAvailable(command('courses.conclude')), { timeout: 10_000 })
      .toBe(false)
  })

  it('fold and unfold the topics, and say which of the two they will do', async () => {
    await mount()
    await readLesson()
    expect(command('courses.topics').title).toBe('Recolher tópicos do curso')
    expect(runCommand('courses.topics')).toBe(true)
    await expect.poll(() => command('courses.topics').title).toBe('Mostrar tópicos do curso')
    expect(runCommand('courses.topics')).toBe(true)
    await expect.poll(() => command('courses.topics').title).toBe('Recolher tópicos do curso')
  })

  it('open the notes beside the course, swap the two, and close them', async () => {
    await mount()
    await readLesson()
    expect(isAvailable(command('courses.swapBeside'))).toBe(false)
    expect(runCommand('courses.notesBeside')).toBe(true)
    await expect.poll(() => panes().length).toBe(2)
    await expect
      .poll(() => command('courses.notesBeside').title)
      .toBe('Fechar notas ao lado do curso')
    await expect.poll(() => isAvailable(command('courses.swapBeside'))).toBe(true)
    // The course stays where it was, on its lesson.
    expect(panes()[0]?.textContent).toContain('Um nome para um valor.')

    expect(runCommand('courses.swapBeside')).toBe(true)
    await expect.poll(() => panes()[1]?.textContent ?? '').toContain('Um nome para um valor.')

    // From the notes' pane too: the command closes them wherever the focus is.
    expect(isAvailable(command('courses.notesBeside'))).toBe(true)
    expect(runCommand('courses.notesBeside')).toBe(true)
    await expect.poll(() => panes().length).toBe(1)
    await expect
      .poll(() => command('courses.notesBeside').title)
      .toBe('Abrir notas ao lado do curso')
    expect(location.hash).toBe('#/courses/Python/01-a')
  })

  it('ask before moving the course in the focused pane to the trash', async () => {
    await mount()
    await readLesson()
    expect(runCommand('courses.trash')).toBe(true)
    const dialog = page.getByRole('alertdialog', { name: 'Mover “Python” para a lixeira?' })
    await expect.element(dialog).toBeVisible()
    await userEvent.click(dialog.getByRole('button', { name: 'Mover para a lixeira' }))
    // The pane that showed the course goes back to the list, which no longer has it.
    await expect.poll(() => location.hash, { timeout: 10_000 }).toBe('#/courses')
    await expect.poll(heading).toBe('Cursos')
    await expect.element(page.getByText('Um nome para um valor.')).not.toBeInTheDocument()
  })
})

describe('the screens of Cursos', () => {
  it('are titled "Cursos" on the list, by the category on a category’s, and by the course and by the lesson on a course', async () => {
    await mount()
    location.hash = '#/courses'
    await expect.poll(heading).toBe('Cursos')
    location.hash = '#/courses?sem-categoria'
    await expect.poll(heading).toBe('Sem categoria')
    location.hash = '#/courses?categoria=Backend%2FPython'
    await expect.poll(heading).toBe('Python')

    location.hash = '#/courses/Python'
    await expect.element(page.getByText('Do zero.')).toBeVisible()
    expect(heading()).toBe('Python')

    await readLesson()
    expect(heading()).toBe('Variáveis')
  })

  it('show a section of the course at the address a roadmap sends to', async () => {
    await mount()
    location.hash = '#/courses/Python?modulo=Fun%C3%A7%C3%B5es'
    await expect.element(page.getByText('Do zero.')).toBeVisible()
    expect(location.hash).toBe('#/courses/Python?modulo=Fun%C3%A7%C3%B5es')
    expect(heading()).toBe('Python')
  })
})

describe('Configurações › Revisão', () => {
  it('has the row "Aulas", with "Perguntar antes da aula" on until it is turned off', async () => {
    await mount()
    location.hash = routeHref({ name: 'settings', section: 'revisao' })
    const toggle = page.getByRole('switch', { name: 'Perguntar antes da aula' })
    await expect.element(toggle).toBeVisible()
    await expect.element(toggle).toBeEnabled()
    await expect.element(toggle).toBeChecked()
    await expect.element(page.getByRole('heading', { name: 'Aulas', exact: true })).toBeVisible()
    await expect.element(page.getByText('Vale neste dispositivo.').first()).toBeVisible()
    await expect
      .element(
        page.getByText(
          'Ao abrir uma aula ainda não concluída, até três perguntas dela aparecem antes do texto.',
        ),
      )
      .toBeVisible()
    await userEvent.click(toggle)
    await expect.element(toggle).not.toBeChecked()
  })
})
