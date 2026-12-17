import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession, type Session } from '@/session'
import { SETTINGS_PATH, createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// What the app shows of "Fechar o dia" outside its dialog, pinned before it moved to a module and
// kept after: its block at the end of Início (also where an arrangement saved before kept it, by
// the id `close-day`), its line in "Organizar Início", its command under Início in the palette,
// right after "Organizar Início", and the dialog both open.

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

/** The app on a vault created on the first run; `settings` replaces the vault's settings file. */
async function mount(settings?: unknown): Promise<Session> {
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
  const sidebar = createSidebarState(platform.local, false)
  const container = document.createElement('div')
  container.id = 'root'
  document.body.append(container)
  root = createRoot(container)
  await session.open()
  root.render(
    <App platform={platform} session={session} theme={theme} sidebar={sidebar} apple={false} />,
  )
  await userEvent.click(page.getByRole('button', { name: 'Começar' }))
  await expect.element(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  if (settings !== undefined) {
    await session.vaultFs()?.write(SETTINGS_PATH, JSON.stringify(settings))
  }
  return session
}

/** Início's rows, top to bottom, each as the classes of its blocks. */
// A bare block that draws nothing leaves its row empty, and an empty row is not shown: the block
// of Plugins, with no plugin running, is one.
const blockRows = () =>
  [...document.querySelectorAll('.home-blocks .home-row')]
    .filter((row) => row.children.length > 0)
    .map((row) => [...row.children].map((block) => block.className))

async function storedBlocks(session: Session): Promise<unknown> {
  const fs = session.vaultFs()
  if (fs === null) return null
  const text = (await fs.readText(SETTINGS_PATH)).text
  return (JSON.parse(text) as { home?: { blocks?: unknown } }).home?.blocks
}

const closeDayBlock = () => page.getByRole('region', { name: 'Fechar o dia' })
const dialog = () => page.getByRole('dialog', { name: 'Fechar o dia' })

/** The palette's sections, each as its heading and the names of its options. */
const paletteGroups = () =>
  [...document.querySelectorAll('.app-palette-group')].map((group) => ({
    heading: group.querySelector('[cmdk-group-heading]')?.textContent ?? '',
    options: [...group.querySelectorAll('[cmdk-item]')].map(
      (item) => item.getAttribute('aria-label') ?? item.textContent,
    ),
  }))

describe('"Fechar o dia" on Início', () => {
  it('is the last block, a quiet line with its button, which opens the dialog', async () => {
    await mount()

    await expect
      .poll(blockRows)
      .toEqual([
        ['home-study-now'],
        ['first-steps'],
        ['home-study'],
        ['ui-panel home-today', 'ui-panel home-continue'],
        ['home-close'],
      ])
    const block = closeDayBlock()
    await expect
      .element(block.getByRole('heading', { level: 2, name: 'Fechar o dia' }))
      .toBeInTheDocument()
    await expect.element(block.getByRole('button', { name: 'Fechar o dia' })).toBeVisible()

    await block.getByRole('button', { name: 'Fechar o dia' }).click()
    await expect.element(dialog()).toBeVisible()
    await expect.element(dialog().getByRole('textbox', { name: 'Como foi?' })).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog()).not.toBeInTheDocument()
  })

  it('stands where an arrangement saved before put it, by its id `close-day`', async () => {
    await mount({
      home: {
        blocks: [
          { id: 'close-day' },
          { id: 'study-now' },
          { id: 'first-steps' },
          { id: 'retention' },
          { id: 'continue' },
          { id: 'today', hidden: true },
        ],
      },
    })

    await expect
      .poll(blockRows)
      .toEqual([
        ['home-close'],
        ['home-study-now'],
        ['first-steps'],
        ['home-study'],
        ['ui-panel home-continue'],
      ])
  })

  it('comes right after the block before it by default (Continuar) when a saved arrangement does not name it', async () => {
    await mount({ home: { blocks: [{ id: 'continue' }, { id: 'today' }] } })

    await expect
      .poll(blockRows)
      .toEqual([
        ['home-study-now'],
        ['first-steps'],
        ['home-study'],
        ['ui-panel home-continue'],
        ['home-close'],
        ['ui-panel home-today'],
      ])
  })

  it('is hidden by an arrangement saved before, and shown again from "Organizar Início"', async () => {
    const session = await mount({
      home: { blocks: [{ id: 'close-day', hidden: true }, { id: 'today' }] },
    })
    await expect.element(page.getByRole('region', { name: 'Para hoje' })).toBeVisible()
    expect(document.querySelector('.home-close')).toBeNull()

    await page.getByRole('button', { name: 'Organizar Início' }).click()
    const panel = page.getByRole('region', { name: 'Organizar Início' })
    const toggle = panel.getByRole('switch', { name: 'Fechar o dia' })
    await expect.element(toggle).not.toBeChecked()
    await expect
      .element(
        panel.getByText('O resumo do dia e um espaço para dizer como foi; aparece mais à noite.'),
      )
      .toBeVisible()
    await expect
      .element(panel.getByRole('button', { name: /^Fechar o dia, 4 de 7: mover/u }))
      .toBeVisible()
    await toggle.click()
    await expect.element(toggle).toBeChecked()
    await expect
      .poll(() => storedBlocks(session))
      .toEqual([
        { id: 'study-now' },
        { id: 'first-steps' },
        { id: 'retention' },
        { id: 'close-day' },
        { id: 'plugins' },
        { id: 'today' },
        { id: 'continue' },
      ])
    await panel.getByRole('button', { name: 'Pronto' }).click()
    await expect.element(closeDayBlock()).toBeVisible()
    expect(blockRows()).toEqual([
      ['home-study-now'],
      ['first-steps'],
      ['home-study'],
      ['home-close'],
      ['ui-panel home-today', 'ui-panel home-continue'],
    ])
  })
})

describe('"Fechar o dia" in the palette', () => {
  it('is a command of the Início group, right after "Organizar Início", with its words', async () => {
    await mount()

    const command = () =>
      getCommands()
        .filter((entry) => entry.title === 'Fechar o dia')
        .map(({ title, group, keywords }) => ({ title, group, keywords }))
    await expect.poll(command).toEqual([
      {
        title: 'Fechar o dia',
        group: 'Início',
        keywords: ['fechar', 'dia', 'fechamento', 'resumo', 'como foi', 'diário', 'fim do dia'],
      },
    ])
    const titles = getCommands().map((entry) => entry.title)
    expect(titles[titles.indexOf('Fechar o dia') - 1]).toBe('Organizar Início')

    await userEvent.keyboard('{Control>}k{/Control}')
    const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
    await expect.element(palette).toBeVisible()
    await expect
      .poll(() => paletteGroups().find((group) => group.heading === 'Início')?.options)
      .toEqual(['Organizar Início', 'Fechar o dia'])

    await userEvent.keyboard('fechar o dia')
    await userEvent.keyboard('{Enter}')
    await expect.element(palette).not.toBeInTheDocument()
    await expect.element(dialog()).toBeVisible()
    await expect.element(dialog().getByRole('textbox', { name: 'Como foi?' })).toHaveFocus()
  })
})
