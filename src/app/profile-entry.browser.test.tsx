import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { DEFAULT_READING } from '@/features/settings/reading'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { createSession } from '@/session'
import {
  createIndex,
  createMemoryIndexCache,
  createVault,
  type ProfileSummary,
  type VaultIndexHandle,
} from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { applyReadingToDocument, createReadingState } from './reading-state'
import { createNavModeState } from './shell/nav-mode'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// Perfil's way in, as the shell draws it in three places: at the foot of the sidebar, at the end of
// the menu bar's row and at the foot of the phone's menu. Each is a link to '#/perfil' named by the
// person and the level once the chip is there, marked as the page shown while Perfil is, and the
// phone's menu starts on it then. A new level read while the app is open is said once in the status
// line and lights the chip; with Comemorações off, it is there unsaid. Fixed before Perfil became a
// module (T42) and unchanged by it.

let root: Root | undefined

beforeEach(() => {
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
})

afterEach(async () => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
  applyReadingToDocument(DEFAULT_READING, false)
  delete document.documentElement.dataset['motion']
  await page.viewport(1280, 800)
})

/** The real index, its profile's level as `level.now` says (the real one while it is null). */
function leveled(index: VaultIndexHandle) {
  const level: { now: number | null } = { now: null }
  const proxy = new Proxy(index, {
    get(target, key) {
      if (key === 'profile')
        return async (...args: Parameters<VaultIndexHandle['profile']>) => {
          const summary: ProfileSummary = await target.profile(...args)
          return level.now === null
            ? summary
            : { ...summary, level: { ...summary.level, level: level.now } }
        }
      const value: unknown = Reflect.get(target, key, target)
      return typeof value === 'function' ? (value as () => unknown).bind(target) : value
    },
  })
  return { index: proxy, level }
}

async function mount(
  options: { navMode?: 'sidebar' | 'menubar'; width?: number; celebrations?: boolean } = {},
) {
  await page.viewport(options.width ?? 1280, 800)
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault storage')
  await createVault(fs)
  const opened: { control?: ReturnType<typeof leveled> } = {}
  const session = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => {
      const control = leveled(createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()))
      opened.control = control
      return control.index
    },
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
  const reading = createReadingState(
    platform.local,
    { ...DEFAULT_READING, celebrations: options.celebrations ?? true },
    null,
  )
  const container = document.createElement('div')
  container.id = 'root'
  document.body.append(container)
  root = createRoot(container)
  await session.open()
  root.render(
    <App
      platform={platform}
      session={session}
      theme={theme}
      sidebar={createSidebarState(platform.local, false)}
      navMode={createNavModeState(platform.local, options.navMode ?? 'sidebar')}
      reading={reading}
      apple={false}
    />,
  )
  if (opened.control === undefined) throw new Error('no index')
  return { fs, level: opened.control.level }
}

const sidebarEntry = () =>
  document.querySelector<HTMLAnchorElement>('.app-sidebar nav a[href="#/perfil"]')
const menuBarEntry = () =>
  document.querySelector<HTMLAnchorElement>('.app-menubar-row a[href="#/perfil"]')
const chipOf = (entry: HTMLElement | null) => (entry?.classList.contains('pf-chip') ? entry : null)

/** A note written by hand: the index reports a change, and the profile is read again. */
async function touch(fs: VaultFS, name: string) {
  await fs.write(`${name}.md`, `# ${name}\n`)
}

describe('Perfil’s way in', () => {
  it('stands in the sidebar’s foot, before Configurações, as the page shown while Perfil is', async () => {
    await mount()
    await expect.poll(() => chipOf(sidebarEntry())).not.toBeNull()
    const entry = sidebarEntry()
    if (entry === null) throw new Error('no entry')
    // Its own item of the list, right before Configurações, the last.
    const items = [...(entry.closest('ul')?.children ?? [])]
    const own = entry.closest('li')
    expect(items.indexOf(own as Element)).toBe(items.length - 2)
    expect(items.at(-1)?.querySelector('a')?.getAttribute('href')).toBe('#/configuracoes/aparencia')
    expect(entry.getAttribute('aria-current')).toBeNull()
    // Named by the person (none yet: "Perfil") and the level, said in full.
    await expect.poll(() => entry.dataset['level']).toBe('1')
    // (Chromium joins the flex row's parts with a space: "Perfil , nível 1".)
    await expect
      .element(page.getByRole('link', { name: /^Perfil\s?, nível 1$/u }))
      .toHaveAttribute('href', '#/perfil')

    location.hash = '#/perfil'
    await expect.element(page.getByRole('heading', { level: 1, name: 'Perfil' })).toBeVisible()
    await expect.poll(() => sidebarEntry()?.getAttribute('aria-current')).toBe('page')
    expect(document.querySelectorAll('.app-sidebar nav [aria-current="page"]')).toHaveLength(1)

    location.hash = '#/'
    await expect.poll(() => sidebarEntry()?.getAttribute('aria-current') ?? null).toBeNull()
  })

  it('stands at the end of the menu bar’s row, marked while Perfil is shown', async () => {
    await mount({ navMode: 'menubar' })
    await expect.poll(() => chipOf(menuBarEntry())).not.toBeNull()
    const entry = menuBarEntry()
    expect(entry?.closest('.app-menubar-entry')).not.toBeNull()
    expect(entry?.getAttribute('aria-current')).toBeNull()

    location.hash = '#/perfil'
    await expect.element(page.getByRole('heading', { level: 1, name: 'Perfil' })).toBeVisible()
    await expect.poll(() => menuBarEntry()?.getAttribute('aria-current')).toBe('page')
  })

  it('stands at the foot of the phone’s menu, which starts on it while Perfil is shown', async () => {
    await mount({ width: 390 })
    location.hash = '#/perfil'
    await expect.element(page.getByRole('heading', { level: 1, name: 'Perfil' })).toBeVisible()
    await userEvent.click(page.getByRole('button', { name: 'Abrir menu' }))
    const sheet = page.getByRole('dialog')
    await expect.element(sheet).toBeVisible()
    const entry = () =>
      document.querySelector<HTMLAnchorElement>('.app-phone-nav a[href="#/perfil"]')
    await expect.poll(() => entry()?.getAttribute('aria-current')).toBe('page')
    await expect.poll(() => document.activeElement === entry()).toBe(true)

    // Going elsewhere from it closes the menu; back on Início it is not the page shown.
    location.hash = '#/'
    await expect.poll(() => entry()?.getAttribute('aria-current') ?? null).toBeNull()
  })

  it('opens Perfil at its address, from the entry', async () => {
    await mount()
    await expect.poll(() => chipOf(sidebarEntry())).not.toBeNull()
    await userEvent.click(page.getByRole('link', { name: /^Perfil/ }))
    await expect.element(page.getByRole('heading', { level: 1, name: 'Perfil' })).toBeVisible()
    expect(location.hash).toBe('#/perfil')
  })
})

describe('a new level read while the app is open', () => {
  it('is said once in the status line and lights the chip', async () => {
    const { fs, level } = await mount()
    await expect.poll(() => sidebarEntry()?.dataset['level']).toBe('1')
    // The first reading is the baseline: nothing is said for it.
    expect(document.querySelector('.app-announcement-line')?.textContent ?? '').not.toMatch(/Nível/)
    level.now = 2
    await touch(fs, 'um')
    await expect.poll(() => sidebarEntry()?.dataset['level'], { timeout: 10_000 }).toBe('2')
    await expect
      .poll(() => document.querySelector('.app-announcement-line')?.textContent ?? '')
      .toContain('Nível 2!')
    await expect.poll(() => document.querySelectorAll('.app-sidebar .pf-chip-glow')).toHaveLength(1)
  })

  it('is there unsaid, without a glow, with Comemorações off', async () => {
    const { fs, level } = await mount({ celebrations: false })
    await expect.poll(() => sidebarEntry()?.dataset['level']).toBe('1')
    level.now = 2
    await touch(fs, 'dois')
    await expect.poll(() => sidebarEntry()?.dataset['level'], { timeout: 10_000 }).toBe('2')
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(document.querySelector('.app-announcement-line')?.textContent ?? '').not.toMatch(/Nível/)
    expect(document.querySelectorAll('.pf-chip-glow')).toHaveLength(0)
  })
})
