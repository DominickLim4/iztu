import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { DesktopShell, VaultFS } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// Quitting the installed app (⌘Q, Encerrar in the Dock, closing its window on a Mac, the computer
// shutting down) right after typing in a note: the shell asks the page first (shell.ts hands the
// request to the handler given to onQuit), and the page answers only once the note is on disk.
// A note saves 600 ms after the last key on its own; here the answer comes before that.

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

/** The window of the app on a Mac, keeping the page's answer to a request to quit. */
function macWindow(): { desktop: DesktopShell; quit: () => Promise<boolean> } {
  let handler: (() => Promise<boolean>) | null = null
  const desktop: DesktopShell = {
    system: 'macos',
    titleBar: null,
    youtubePlays: false,
    onFullScreen: () => () => undefined,
    dragRegion: () => () => undefined,
    onMenuCommand: () => () => undefined,
    closeWindow: () => undefined,
    onQuit: (next) => {
      handler = next
      return () => {
        if (handler === next) handler = null
      }
    },
    location: () => Promise.resolve('installed'),
    setBackground: () => undefined,
    openInBrowser: () => undefined,
  }
  return {
    desktop,
    // As the shell does: with no handler, the app quits at once.
    quit: () => handler?.() ?? Promise.resolve(true),
  }
}

async function mount(desktop: DesktopShell): Promise<VaultFS> {
  stop = startModules(APP_MODULES)
  const platform = createMemoryPlatform({ desktop })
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
  return fs
}

const editor = () => page.getByRole('textbox', { name: /^Texto da nota/ })

describe('quitting the installed app right after typing', () => {
  it('answers only once the note is on disk, before the 600 ms save', async () => {
    const window = macWindow()
    const fs = await mount(window.desktop)
    await fs.write('notes/Aula.md', 'Começo da frase.\n')
    location.hash = '#/notes/notes/Aula.md'
    await expect.element(editor()).toHaveTextContent('Começo da frase.')
    // The caret at the end of the text, the way a person puts it there. Setting the page's
    // selection by hand raced the editor, which could put back its own caret at the start before
    // reading the change (the CI's Chromium typed " Fim." before the sentence).
    await userEvent.click(editor())
    await userEvent.keyboard('{End}')

    await userEvent.keyboard(' Fim.')
    await expect.element(editor()).toHaveTextContent('Começo da frase. Fim.')
    const typedAt = performance.now()
    const answer = await window.quit()
    const answeredAt = performance.now()
    // Read before anything else runs: what the answer promised is already there.
    const saved = (await fs.readText('notes/Aula.md')).text

    expect(answer).toBe(true)
    expect(saved).toBe('Começo da frase. Fim.\n')
    // The answer did not wait for the timer: it saved the note itself.
    expect(answeredAt - typedAt).toBeLessThan(600)
  })
})
