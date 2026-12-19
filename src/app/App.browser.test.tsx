import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { getCommands } from '@/kernel'
import { GUIDES_KEY } from './guides/guides'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// The commands the app registers once a vault is open, in the order they are registered: the
// palette lists them by group, in this order. Moving a command elsewhere in the code must not
// change this list.
const COMMAND_IDS_AFTER_OPENING = [
  'palette.toggle',
  'nav.home',
  'nav.settings',
  'theme.toggle',
  'sidebar.toggle',
  'nav.mode',
  'nav.slim',
  'vault.export',
  'help.shortcuts',
  'nav.notes',
  'notes.new',
  'notes.next',
  'notes.previous',
  'notes.save',
  'notes.explain',
  'notes.face.title.default',
  'notes.face.title.bodoni',
  'notes.face.title.fraunces',
  'notes.face.title.newsreader',
  'notes.face.title.jost',
  'notes.face.title.bricolage',
  'notes.face.title.nunito',
  'notes.face.title.quicksand',
  'notes.face.title.fredoka',
  'notes.face.title.comfortaa',
  'notes.face.title.cormorant',
  'notes.face.title.playfair',
  'notes.face.title.eb-garamond',
  'notes.face.title.dm-serif',
  'notes.face.title.caveat',
  'notes.face.text.default',
  'notes.face.text.bodoni',
  'notes.face.text.fraunces',
  'notes.face.text.newsreader',
  'notes.face.text.jost',
  'notes.face.text.bricolage',
  'notes.face.text.nunito',
  'notes.face.text.quicksand',
  'notes.face.text.cormorant',
  'notes.face.text.eb-garamond',
  // The tabs of the focused pane, the shell's since M2 (closing one was 'notes.close').
  'tabs.close',
  'tabs.close-others',
  'tabs.close-right',
  'tabs.close-all',
  // The vaults kept in this browser (Seus dados): "Novo cofre…"; one "Abrir o cofre …" per other
  // vault joins it when there is one.
  'vault.new',
  'panes.new',
  'panes.close',
  'panes.maximize',
  'panes.focus.next',
  'panes.focus.left',
  'panes.focus.right',
  'panes.focus.up',
  'panes.focus.down',
  'panes.move.left',
  'panes.move.right',
  'panes.move.up',
  'panes.move.down',
  // Perfil's command, declared by its module since T42: first of the modules' block (before, its
  // host registered it right before the panes' commands). Under "Navegação" it still comes right
  // after Notas' and before Revisão's: the palette without a search lists it where it was.
  'nav.profile',
  'nav.study',
  // Revisão's commands, declared by its module since T39: first of the modules' block, right after
  // Estudar agora's (before, the shell registered them right before it).
  'nav.review',
  'review.start',
  // Desenhos' command, declared by its module since T37: right after Revisão's, where it was before
  // it moved. Under "Notas" still.
  'drawings.new',
  'nav.decks',
  'decks.new',
  'decks.newCategory',
  'nav.tracks',
  'tracks.new',
  'tracks.import',
  'tracks.newCategory',
  'tracks.studied',
  'nav.questions',
  'questions.new',
  'questions.newTopic',
  'questions.import',
  'questions.generate',
  'nav.readings',
  'readings.new',
  'nav.blog',
  'blog.newPost',
  'blog.configure',
  'blog.export',
  'nav.problems',
  'problems.new',
  'nav.tasks',
  'tasks.capture',
  // Fontes, in the place of Cursos (2026-12-19); then what stays of Cursos: "Importar curso ou
  // problema", which Problemas' "Importar" runs.
  'nav.references',
  'references.addLink',
  'references.newGuide',
  'references.seed',
  'courses.import',
  'nav.graph',
  'graph.note',
  'nav.interview',
  'interview.review',
  'nav.boards',
  'boards.new',
  'plugins.manage',
  'vault.health',
  'home.arrange',
  'day-close.open',
  'courses.conclude',
  'courses.write',
  'courses.read',
  'courses.mark',
  'courses.comment',
  'courses.marks',
  'courses.notesBeside',
  'courses.swapBeside',
  'courses.trash',
  'courses.topics',
  'problems.run',
  'problems.conclude',
  // Atenção's, by its module since T43: registered whether or not the mode is shown (before, only
  // with the preferences the app gave its host, which this test did not).
  'attention.toggle',
  'attention.step',
  'attention.menubar',
  'notes.daily',
  'files.new-folder',
  'files.view',
  'notes.rename',
  'notes.move',
  'notes.delete',
  'notes.backlinks',
  'notes.trash',
  'index.rebuild',
  'help.guide',
  'music.setup',
  'theme.use.light',
  'theme.use.aurora',
  'theme.use.geada',
  'theme.use.dobra',
  'theme.use.dark',
  'theme.use.ardosia',
  'theme.use.madrugada',
  'theme.use.cerrado',
  'theme.use.dobra-noturna',
  'theme.use.matcha',
  'theme.use.matcha-noturno',
  'theme.use.sakura',
  'theme.use.sakura-noturna',
  'theme.use.lavanda',
  'theme.use.lavanda-noturna',
  'theme.use.cafe',
  'theme.system',
]
// These register once code loaded on demand arrives (the focus timer; the development samples),
// so where they land, among the others and between themselves, depends on timing, today as
// before: only the order of each one's own commands is fixed.
const LATE_COMMAND_IDS = [['focus.start', 'focus.toggle', 'focus.stop'], ['dev.samples.load']]

let root: Root | undefined

beforeEach(async () => {
  await page.viewport(1280, 800)
  location.hash = '#/'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

async function mount(options: { prefersDark?: boolean } = {}) {
  const platform = createMemoryPlatform()
  // No opening or guide over the screens these tests drive (as in the end-to-end fixture).
  await platform.local.set(GUIDES_KEY, 'off')
  // The Home's greeting reads the index, so the session gets one, in-process.
  const session = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  const theme = createThemeController(
    {
      local: platform.local,
      systemQuery: {
        matches: options.prefersDark ?? false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
      apply: applyThemeToDocument,
    },
    DEFAULT_THEME_SETTING,
  )
  const sidebar = createSidebarState(platform.local, false)
  const container = document.createElement('div')
  container.id = 'root'
  document.body.append(container)
  root = createRoot(container)
  await session.open()
  root.render(
    <App platform={platform} session={session} theme={theme} sidebar={sidebar} apple={false} />,
  )
  return { platform, session, theme, sidebar }
}

async function createVaultFromFirstRun() {
  await userEvent.click(page.getByRole('button', { name: 'Começar' }))
  await expect
    .element(page.getByRole('heading', { level: 1, name: /Ainda não há nada guardado/ }))
    .toBeVisible()
}

describe('the app in a real browser', () => {
  it('opens on the first run and creates the vault', async () => {
    await mount()

    await expect
      .element(page.getByRole('heading', { level: 1, name: 'Seus estudos ficam guardados aqui' }))
      .toBeVisible()
    await createVaultFromFirstRun()
    await expect.element(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  })

  it('runs commands from the palette with the keyboard alone', async () => {
    await mount()
    await createVaultFromFirstRun()

    await userEvent.keyboard('{Control>}k{/Control}')
    const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
    await expect.element(palette).toBeVisible()
    await expect.element(page.getByRole('combobox')).toHaveFocus()

    await userEvent.keyboard('configura')
    await userEvent.keyboard('{Enter}')

    await expect.element(palette).not.toBeInTheDocument()
    const heading = page.getByRole('heading', { level: 1, name: 'Aparência' })
    await expect.element(heading).toBeVisible()
    await expect.element(heading).toHaveFocus()
    expect(location.hash).toBe('#/configuracoes/aparencia')
  })

  it('registers the same commands, in the same order, once the vault is open', async () => {
    await mount()
    await createVaultFromFirstRun()

    const ids = () => getCommands().map((command) => command.id)
    const late = LATE_COMMAND_IDS.flat()
    await expect
      .poll(
        () =>
          ids()
            .filter((id) => late.includes(id))
            .sort(),
        { timeout: 5000 },
      )
      .toEqual([...late].sort())
    for (const together of LATE_COMMAND_IDS) {
      expect(ids().filter((id) => together.includes(id))).toEqual(together)
    }
    expect(ids().filter((id) => !late.includes(id))).toEqual(COMMAND_IDS_AFTER_OPENING)
  })

  it('names the commands of Flashcards, under their groups, with their keywords', async () => {
    await mount()
    await createVaultFromFirstRun()

    const decks = () =>
      getCommands()
        .filter((command) => ['nav.decks', 'decks.new', 'decks.newCategory'].includes(command.id))
        .map(({ id, title, group, keywords }) => ({ id, title, group, keywords }))
    await expect.poll(decks).toEqual([
      {
        id: 'nav.decks',
        title: 'Ir para Flashcards',
        group: 'Navegação',
        keywords: ['flashcards', 'pacotes', 'cartoes', 'baralho', 'decks'],
      },
      {
        id: 'decks.new',
        title: 'Novo pacote de flashcards',
        group: 'Flashcards',
        keywords: ['pacote', 'flashcards', 'novo', 'criar', 'cartoes', 'deck'],
      },
      {
        id: 'decks.newCategory',
        title: 'Nova categoria de flashcards',
        group: 'Flashcards',
        keywords: ['categoria', 'flashcards', 'nova', 'pasta', 'pacotes'],
      },
    ])
  })

  it('names the command of Desenhos under Notas, where it has always been in that group', async () => {
    await mount()
    await createVaultFromFirstRun()

    const notes = () =>
      getCommands()
        .filter((command) => command.group === 'Notas')
        .map((command) => command.id)
    await expect.poll(() => notes().includes('notes.daily')).toBe(true)
    // Between the faces of the notes' text and the daily note, as before it moved (T37).
    const at = notes().indexOf('drawings.new')
    expect(notes().slice(at - 1, at + 2)).toEqual([
      'notes.face.text.eb-garamond',
      'drawings.new',
      'notes.daily',
    ])
    expect(getCommands().find((command) => command.id === 'drawings.new')).toMatchObject({
      title: 'Novo desenho',
      group: 'Notas',
      keywords: ['desenho', 'diagrama', 'excalidraw', 'novo', 'criar', 'drawing'],
    })
  })

  it('closes the palette with Escape and gives focus back', async () => {
    await mount()
    await createVaultFromFirstRun()
    const trigger = page.getByRole('button', { name: /Buscar comando/ })
    await userEvent.click(trigger)
    await expect.element(page.getByRole('dialog')).toBeVisible()

    await userEvent.keyboard('{Escape}')

    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  })

  it('moves through the palette with the arrow keys', async () => {
    await mount()
    await createVaultFromFirstRun()
    await userEvent.keyboard('{Control>}k{/Control}')
    const first = page.getByRole('option', { name: 'Ir para Início' })
    await expect.element(first).toHaveAttribute('aria-selected', 'true')

    await userEvent.keyboard('{ArrowDown}')

    await expect
      .element(page.getByRole('option', { name: /Ir para Configurações/ }))
      .toHaveAttribute('aria-selected', 'true')
    await expect.element(first).toHaveAttribute('aria-selected', 'false')
  })

  it('toggles the theme from the palette', async () => {
    await mount({ prefersDark: false })
    await createVaultFromFirstRun()
    expect(document.documentElement.dataset['theme']).toBe('dobra')

    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.keyboard('tema')
    // Enter runs the row chosen on screen: wait until the filter has put this one there.
    await expect
      .element(page.getByRole('option', { name: /Alternar tema/ }))
      .toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')

    // The command runs once the palette has closed, and the theme shows once it is saved.
    await expect
      .poll(() => document.documentElement.dataset['theme'], { timeout: 5000 })
      .toBe('dobra-noturna')
  })

  it('collapses and restores the sidebar with Ctrl+B, and remembers it', async () => {
    const { sidebar } = await mount()
    await createVaultFromFirstRun()
    const shell = document.querySelector('.app-shell')

    await userEvent.keyboard('{Control>}b{/Control}')
    await expect.poll(() => shell?.getAttribute('data-sidebar')).toBe('collapsed')
    expect(sidebar.getSnapshot()).toBe(true)

    await userEvent.keyboard('{Control>}b{/Control}')
    await expect.poll(() => sidebar.getSnapshot()).toBe(false)
  })

  it('opens settings with Ctrl+comma and shows the data section', async () => {
    await mount()
    await createVaultFromFirstRun()

    await userEvent.keyboard('{Control>},{/Control}')
    await expect.element(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeVisible()

    await userEvent.click(page.getByRole('link', { name: 'Dados' }))
    await expect.element(page.getByRole('heading', { level: 1, name: 'Dados' })).toBeVisible()
    await expect.element(page.getByText('1 arquivo,', { exact: false })).toBeVisible()
  })
})

describe('the app on a phone', () => {
  it('folds the navigation into a menu that opens and closes', async () => {
    await page.viewport(390, 844)
    await mount()
    await createVaultFromFirstRun()
    const menuButton = page.getByRole('button', { name: 'Abrir menu' })

    await userEvent.click(menuButton)
    const menu = page.getByRole('dialog', { name: 'Iztu' })
    await expect.element(menu).toBeVisible()
    await expect.element(menu.getByRole('link', { name: 'Início' })).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    await expect.element(menu).not.toBeInTheDocument()
    await expect.element(menuButton).toHaveFocus()
  })
})
