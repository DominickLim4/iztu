import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { registerCommands, runCommand } from '@/kernel'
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
// command 'tabs.close' (here a stand-in), and closes the window, by the way that saves first, only
// when the focused pane has no active tab. In a browser the key stays the browser's.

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

/** The tabs' command, standing in for the shell's tab strip: one tab open until it is closed. */
function oneTab() {
  let open = true
  let closed = 0
  stops.push(
    registerCommands([
      {
        id: 'tabs.close',
        title: 'Fechar a aba',
        when: () => open,
        run: () => {
          open = false
          closed++
        },
      },
    ]),
  )
  return { closed: () => closed }
}

async function mount(desktop: DesktopShell | null): Promise<void> {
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
}

describe('⌘W / Ctrl+W in the installed app', () => {
  it('closes the active tab, and the window only once the focused pane has none', async () => {
    const window = appWindow()
    await mount(window.desktop)
    const tabs = oneTab()

    window.say('close-tab')
    expect(tabs.closed()).toBe(1)
    expect(window.closes()).toBe(0)

    window.say('close-tab')
    expect(tabs.closed()).toBe(1)
    expect(window.closes()).toBe(1)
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
