import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { runCommand } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { DesktopShell, ShellMenuCommand } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from '@/app/App'
import { GUIDES_KEY } from '@/app/guides/guides'
import { APP_MODULES, startModules } from '@/app/modules'
import { createSidebarState } from '@/app/shell/sidebar-state'
import { applyThemeToDocument } from '@/app/theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from '@/app/theme/theme'

// ⌘W on a Mac (the menu bar's Fechar Aba) and Ctrl+W on Windows (taken from the page by the
// shell, src/platform/tauri/shell.ts) arrive as the command 'close-tab'. The shell runs the tabs'
// command 'tabs.close' (src/app/panes/tabs-host.tsx), and closes the window, by the way that saves
// first, only when the focused pane has no active tab. In a browser the key stays the browser's.

let root: Root | undefined
const stops: (() => void)[] = []

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  for (const stop of stops.splice(0)) stop()
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

/** The installed app's window: what the system says to the page, and the closes it was asked. */
function appWindow() {
  const listeners = new Set<(command: ShellMenuCommand) => void>()
  let closes = 0
  const desktop: DesktopShell = {
    system: 'windows',
    titleBar: null,
    youtubePlays: true,
    onFullScreen: () => () => undefined,
    dragRegion: () => () => undefined,
    onMenuCommand: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    closeWindow: () => {
      closes++
    },
    onQuit: () => () => undefined,
    location: () => Promise.resolve('installed'),
    setBackground: () => undefined,
    openInBrowser: () => undefined,
  }
  return {
    desktop,
    say: (command: ShellMenuCommand) => {
      for (const listener of listeners) listener(command)
    },
    closes: () => closes,
  }
}

async function mount(desktop: DesktopShell | null, notes: readonly string[] = []): Promise<void> {
  stops.push(startModules(APP_MODULES))
  const platform = createMemoryPlatform(desktop === null ? {} : { desktop })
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

describe('⌘W / Ctrl+W in the installed app', () => {
  it('closes the active tab, and the window only once the focused pane has none', async () => {
    const window = appWindow()
    await mount(window.desktop, ['A', 'B'])
    await open('A')
    await open('B')

    window.say('close-tab')
    await expect.poll(shownTabs).toEqual(['A'])
    // The pane showed B: it shows its neighbour now.
    await expect.element(heading('A')).toBeVisible()
    await expect.element(tab('A')).toHaveAttribute('aria-selected', 'true')
    expect(window.closes()).toBe(0)

    window.say('close-tab')
    await expect.poll(shownTabs).toEqual([])
    await expect.element(heading('Notas')).toBeVisible()
    expect(window.closes()).toBe(0)

    // No tab left in the focused pane: the window closes, by the way that saves first.
    window.say('close-tab')
    expect(window.closes()).toBe(1)
  })

  it('does nothing while the focused pane has tabs but shows another area', async () => {
    const window = appWindow()
    await mount(window.desktop, ['A'])
    await open('A')
    location.hash = '#/'
    await expect.element(heading(/^Bo(m dia|a tarde|a noite)\./u)).toBeVisible()
    await expect.element(tab('A')).toHaveAttribute('aria-selected', 'false')

    window.say('close-tab')
    // Whatever the press might start has had its turn.
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(shownTabs()).toEqual(['A'])
    await expect.element(heading(/^Bo(m dia|a tarde|a noite)\./u)).toBeVisible()
    expect(window.closes()).toBe(0)
  })

  it('is listed among the shortcuts', async () => {
    await mount(appWindow().desktop)
    expect(runCommand('help.shortcuts')).toBe(true)
    const dialog = page.getByRole('dialog', { name: 'Atalhos de teclado' })
    const group = dialog.getByRole('region', { name: 'App de computador' })
    await expect.element(group).toMatchTextContent(/Fechar a aba ativa.*Ctrl\+W/)
    // The list is one for the app and stays open across mounts: closed for the next test.
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
  })
})

describe('⌘W / Ctrl+W in a browser', () => {
  it('is not listed: the key is the browser’s', async () => {
    await mount(null)
    expect(runCommand('help.shortcuts')).toBe(true)
    const dialog = page.getByRole('dialog', { name: 'Atalhos de teclado' })
    await expect.element(dialog.getByRole('region', { name: 'Revisão' })).toBeVisible()
    await expect
      .element(dialog.getByRole('region', { name: 'App de computador' }))
      .not.toBeInTheDocument()
    expect(dialog.element().textContent).not.toMatch(/Ctrl\+W/)
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
  })
})
