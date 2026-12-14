import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// The panes' tabs in the real app (M2): a strip above whatever a pane shows, where a note's tab
// stays while the pane goes to another area, closed by its ×, the middle button, its menu (by the
// pointer and by the keyboard) and the palette, never dropping text it could not save.

let root: Root | undefined
let stop: (() => void) | undefined

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  stop?.()
  stop = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

async function mount(notes: readonly string[]): Promise<VaultFS> {
  stop = startModules(APP_MODULES)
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
  for (const name of notes) await fs.write(`notes/${name}.md`, `${name}, o começo.\n`)
  return fs
}

const tab = (name: string) => page.getByRole('tab', { name, exact: true })
const heading = (name: string | RegExp) => page.getByRole('heading', { level: 1, name })

async function open(name: string): Promise<void> {
  location.hash = `#/notes/notes/${encodeURIComponent(name)}.md`
  await expect.element(heading(name)).toBeVisible()
  await expect.element(tab(name)).toHaveAttribute('aria-selected', 'true')
}

function shownTabs(): string[] {
  return [...document.querySelectorAll('[role="tab"]')].map((each) => each.textContent)
}

describe('the panes’ tabs', () => {
  it('keep a note while the pane shows another area, with none selected, and go back to it', async () => {
    await mount(['Grafos', 'Heaps'])
    await open('Grafos')
    await open('Heaps')

    location.hash = '#/'
    await expect.element(heading(/^Bo(m dia|a tarde|a noite)\./u)).toBeVisible()
    await expect.element(page.getByRole('tablist', { name: 'Abas abertas' })).toBeVisible()
    expect(shownTabs()).toEqual(['Grafos', 'Heaps'])
    await expect.element(tab('Grafos')).toHaveAttribute('aria-selected', 'false')
    await expect.element(tab('Heaps')).toHaveAttribute('aria-selected', 'false')
    // With no tab selected, the first one is the strip's tab stop.
    await expect.element(tab('Grafos')).toHaveAttribute('tabindex', '0')
    expect(document.querySelector('[role="tabpanel"]')).toBeNull()

    await userEvent.click(tab('Grafos'))
    await expect.element(heading('Grafos')).toBeVisible()
    await expect.element(tab('Grafos')).toHaveAttribute('aria-selected', 'true')
    const panel = document.querySelector('[role="tabpanel"]')
    expect(panel?.getAttribute('aria-labelledby')).toBe(tab('Grafos').element().id)
  })

  it('close one with its ×, and the one under the pointer with the middle button', async () => {
    await mount(['A', 'B', 'C'])
    for (const name of ['A', 'B', 'C']) await open(name)

    await userEvent.click(page.getByTitle('Fechar C'))
    // The pane showed C: it shows its neighbour now.
    await expect.element(heading('B')).toBeVisible()
    expect(shownTabs()).toEqual(['A', 'B'])

    await userEvent.click(tab('A'), { button: 'middle' })
    await expect.poll(shownTabs).toEqual(['B'])
    // The middle button opened nothing: the pane still shows B.
    await expect.element(heading('B')).toBeVisible()
    expect(location.hash).toBe('#/notes/notes/B.md')
  })

  it('close the others, the ones on the right and all of them from a tab’s menu', async () => {
    await mount(['A', 'B', 'C', 'D', 'E'])
    for (const name of ['A', 'B', 'C', 'D', 'E']) await open(name)

    await userEvent.click(tab('C'), { button: 'right' })
    await userEvent.click(page.getByRole('menuitem', { name: 'Fechar as da direita' }))
    await expect.poll(shownTabs).toEqual(['A', 'B', 'C'])
    // The pane showed E, which closed: it shows the nearest tab left, on its left.
    await expect.element(heading('C')).toBeVisible()

    await userEvent.click(tab('B'), { button: 'right' })
    await userEvent.click(page.getByRole('menuitem', { name: 'Fechar as outras' }))
    await expect.poll(shownTabs).toEqual(['B'])
    await expect.element(heading('B')).toBeVisible()

    await userEvent.click(tab('B'), { button: 'right' })
    await expect
      .element(page.getByRole('menuitem', { name: 'Fechar as da direita' }))
      .toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(page.getByRole('menuitem', { name: 'Fechar todas' }))
    await expect.poll(shownTabs).toEqual([])
    // No tab is left: the pane shows the recent notes.
    await expect.element(heading('Notas')).toBeVisible()
  })

  it('reach the menu, move and close by the keyboard', async () => {
    await mount(['A', 'B', 'C'])
    for (const name of ['A', 'B', 'C']) await open(name)

    tab('C').element().focus()
    await userEvent.keyboard('{Home}')
    await expect.element(tab('A')).toHaveFocus()
    await userEvent.keyboard('{End}')
    await expect.element(tab('C')).toHaveFocus()
    await userEvent.keyboard('{Alt>}{Shift>}{ArrowLeft}{/Shift}{/Alt}')
    await expect.poll(shownTabs).toEqual(['A', 'C', 'B'])
    await expect.element(tab('C')).toHaveFocus()

    await userEvent.keyboard('{Shift>}{F10}{/Shift}')
    const menu = page.getByRole('menu', { name: 'C' })
    await expect.element(menu).toBeVisible()
    // Esc leaves the menu and gives the focus back to its tab.
    await userEvent.keyboard('{Escape}')
    await expect.element(menu).not.toBeInTheDocument()
    await expect.element(tab('C')).toHaveFocus()

    await userEvent.keyboard('{Shift>}{F10}{/Shift}')
    await expect.element(menu).toBeVisible()
    await userEvent.click(menu.getByRole('menuitem', { name: 'Fechar as outras' }))
    await expect.poll(shownTabs).toEqual(['C'])

    tab('C').element().focus()
    await userEvent.keyboard('{Delete}')
    await expect.poll(shownTabs).toEqual([])
    await expect.element(heading('Notas')).toBeVisible()
  })

  it('offer the palette’s ways of closing only where they apply, in the focused pane', async () => {
    await mount(['A', 'B'])
    await open('A')
    await open('B')
    const command = (id: string) => getCommands().find((each) => each.id === id)
    const applies = (id: string) => command(id)?.when?.() ?? true

    expect(applies('tabs.close')).toBe(true)
    expect(applies('tabs.close-others')).toBe(true)
    expect(applies('tabs.close-right')).toBe(false)
    expect(applies('tabs.close-all')).toBe(true)

    location.hash = '#/'
    await expect.element(heading(/^Bo(m dia|a tarde|a noite)\./u)).toBeVisible()
    // The pane shows no tab: nothing to close but all of them.
    expect(applies('tabs.close')).toBe(false)
    expect(applies('tabs.close-others')).toBe(false)
    expect(applies('tabs.close-right')).toBe(false)
    expect(applies('tabs.close-all')).toBe(true)

    await command('tabs.close-all')?.run()
    await expect.poll(shownTabs).toEqual([])
    // Closing tabs never takes the pane away from the area it shows.
    await expect.element(heading(/^Bo(m dia|a tarde|a noite)\./u)).toBeVisible()
  })

  it('ask before dropping text that could not be saved, and keep the tab when told to', async () => {
    const fs = await mount(['A', 'B'])
    await open('A')
    await open('B')
    await expect
      .poll(() => document.querySelector('.ProseMirror[contenteditable="true"]')?.textContent)
      .toContain('B, o começo.')
    const editor = document.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]')
    editor?.focus()
    await userEvent.keyboard('A minha linha. ')
    // Another program changes the note before the edit is saved: a conflict, nothing is written.
    await fs.write('notes/B.md', 'B, versão de fora.\n')
    await expect
      .element(page.getByText('Esta nota mudou em outro lugar enquanto você editava'))
      .toBeVisible()

    await userEvent.click(page.getByTitle('Fechar B'))
    const ask = page.getByRole('alertdialog', { name: 'Esta aba tem texto que não foi salvo' })
    await expect.element(ask).toBeVisible()
    await userEvent.click(ask.getByRole('button', { name: 'Manter aberta' }))
    expect(shownTabs()).toEqual(['A', 'B'])
    await expect.element(heading('B')).toBeVisible()
    expect((await fs.readText('notes/B.md')).text).toBe('B, versão de fora.\n')

    await userEvent.click(page.getByTitle('Fechar B'))
    await userEvent.click(page.getByRole('button', { name: 'Fechar e descartar' }))
    await expect.poll(shownTabs).toEqual(['A'])
    await expect.element(heading('A')).toBeVisible()
    expect((await fs.readText('notes/B.md')).text).toBe('B, versão de fora.\n')
  })
})
