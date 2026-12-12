import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
import { createProbeModule } from './testing/probe-module'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// The notes' code asked for ahead by a module's screen (`host.notes.prefetch()`), in the real app:
// nothing brings it while the probe's screen shows; asking brings it, with no view of a note on
// screen. In a file of its own: the page keeps a module once it arrived, for the next tests of a file.

let root: Root | undefined
let stop: (() => void) | undefined
let observer: PerformanceObserver | undefined

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
})

afterEach(() => {
  observer?.disconnect()
  observer = undefined
  root?.unmount()
  root = undefined
  stop?.()
  stop = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

/** The notes feature's entry, as the page fetches it when its code is asked for. */
const NOTES_ENTRY = '/src/features/notes/index.ts'

describe('the notes’ code asked for ahead by a module’s screen', () => {
  it('arrives when asked for, before any view of a note shows', async () => {
    // Every file the page fetches from now on (the observer sees them past the timeline's buffer).
    const fetched: string[] = []
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) fetched.push(new URL(entry.name).pathname)
    })
    observer.observe({ type: 'resource', buffered: true })

    stop = startModules([...APP_MODULES, createProbeModule()])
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
    location.hash = '#/sonda'
    await expect.element(page.getByText('Nenhum item, aba resumo')).toBeVisible()
    // The probe's screen is up and nothing asked for the notes.
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(fetched).not.toContain(NOTES_ENTRY)

    await userEvent.click(page.getByRole('button', { name: 'Preparar as notas' }))
    await expect.poll(() => fetched.includes(NOTES_ENTRY), { timeout: 10_000 }).toBe(true)
    expect(document.querySelector('.ProseMirror')).toBeNull()
  })
})
