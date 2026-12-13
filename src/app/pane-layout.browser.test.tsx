import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache, createVault } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { initialLayout, openBeside, serializeLayout, type StoredLayout } from './panes/layout'
import { layoutKey } from './panes/store'
import { routeHref } from './router'
import { createNavModeState } from './shell/nav-mode'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// The panes saved on this device come back when the vault opens, however long device storage
// takes to answer (IndexedDB under load took up to 900 ms in the e2e runs), and no change made
// on the way writes over them before they are read.

const SLOW_MS = 1000

let root: Root | undefined

beforeEach(async () => {
  await page.viewport(1440, 900)
  document.documentElement.dataset['motion'] = 'reduce'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
  location.hash = '#/'
})

interface Watched {
  /** When the stored layout was handed to the app (performance.now()), or null until then. */
  readAt: () => number | null
  /** Every layout written to the device, with when it was written. */
  writes: { at: number; value: unknown }[]
}

/** Opens the app over a vault whose device holds `saved`, read back only after SLOW_MS. */
async function mountWithSaved(saved: ReturnType<typeof initialLayout>): Promise<Watched> {
  const platform = createMemoryPlatform()
  const memory = platform.local
  await memory.set(GUIDES_KEY, 'off')
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault storage')
  const { info } = await createVault(fs)
  const key = layoutKey(info.vaultId)
  await memory.set(key, serializeLayout(saved))

  let readAt: number | null = null
  const writes: Watched['writes'] = []
  const local: LocalStore = {
    get: <T,>(asked: string) =>
      asked !== key
        ? memory.get<T>(asked)
        : new Promise<T | undefined>((resolve, reject) => {
            setTimeout(() => {
              memory.get<T>(asked).then((value) => {
                readAt = performance.now()
                resolve(value)
              }, reject)
            }, SLOW_MS)
          }),
    set: (asked, value) => {
      if (asked === key) writes.push({ at: performance.now(), value })
      return memory.set(asked, value)
    },
    delete: (asked) => memory.delete(asked),
  }
  const slowPlatform = { ...platform, local }

  const session = createSession(slowPlatform, {
    save: () => undefined,
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  const theme = createThemeController(
    {
      local,
      systemQuery: {
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
      apply: applyThemeToDocument,
    },
    DEFAULT_THEME_SETTING,
  )
  // The address is the focused pane's, as a reload leaves it.
  const focused = saved.panes.find((pane) => pane.id === saved.focused)
  if (focused === undefined) throw new Error('the saved layout has no focused pane')
  location.hash = routeHref(focused.route)
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await session.open()
  root.render(
    <App
      platform={slowPlatform}
      session={session}
      theme={theme}
      sidebar={createSidebarState(local, false)}
      navMode={createNavModeState(local, 'sidebar')}
      apple={false}
    />,
  )
  return { readAt: () => readAt, writes }
}

const paneIds = () =>
  [...document.querySelectorAll<HTMLElement>('.app-pane')].map((pane) => pane.dataset['paneId'])

const sidebar = () => page.getByRole('navigation', { name: 'Principal' }).first()

/** Início on the left and Revisão beside it, focused: what a reload of that window finds. */
const twoPanes = () =>
  openBeside(initialLayout({ name: 'home' }), {
    name: 'module',
    module: 'review',
    path: [],
    query: '',
  })

describe('panes saved on the device', () => {
  it('come back after a slow read of device storage', async () => {
    await mountWithSaved(twoPanes())

    await expect.element(sidebar()).toBeVisible()
    expect(paneIds()).toEqual(['p1', 'p2'])
    await expect
      .element(page.getByRole('region', { name: /^Painel 2 de 2/u }))
      .toHaveAttribute('data-focused', '')
  })

  it('are never written over before they are read', async () => {
    const watched = await mountWithSaved(twoPanes())

    // A change as soon as the app can take one: the focused pane goes to Tarefas.
    await expect.element(sidebar()).toBeVisible()
    await userEvent.click(sidebar().getByRole('link', { name: 'Tarefas' }))

    await expect.poll(() => location.hash).not.toBe('#/review')
    const tasks = location.hash
    await expect
      .poll(() => (watched.writes.at(-1)?.value as StoredLayout | undefined)?.panes)
      .toEqual([
        { id: 'p1', route: routeHref({ name: 'home' }) },
        { id: 'p2', route: tasks },
      ])
    const readAt = watched.readAt()
    expect(readAt).not.toBeNull()
    for (const write of watched.writes) expect(write.at).toBeGreaterThanOrEqual(readAt ?? Infinity)
  })
})
