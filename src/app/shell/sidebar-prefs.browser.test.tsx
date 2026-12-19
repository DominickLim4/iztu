import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore } from '@/platform/types'
import { createSession, type Session } from '@/session'
import { createIndex, createMemoryIndexCache, createVault } from '@/vault'
import { App } from '@/app/App'
import { GUIDES_KEY } from '@/app/guides/guides'
import { APP_MODULES, startModules } from '@/app/modules'
import { applyThemeToDocument } from '@/app/theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from '@/app/theme/theme'
import { createNavModeState, type NavModeState } from './nav-mode'
import { NavList } from './NavList'
import {
  NAV_GROUPS_KEY,
  SIDEBAR_WIDTH_KEY,
  SIDEBAR_WIDTH_MIN,
  createSidebarPrefs,
  loadCollapsedGroups,
  loadSidebarWidth,
  sidebarWidthMax,
} from './sidebar-prefs'
import { createSidebarState } from './sidebar-state'

// The sidebar's width, dragged by its edge or moved from the keyboard, and the navigation's groups
// folded to their titles, in the sidebar and in the menu bar: each saved on the device and brought
// back by a reload (a new App over what the device keeps, as bootstrap reads it).

let root: Root | undefined
let stop: (() => void) | undefined

beforeEach(async () => {
  await page.viewport(1440, 900)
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

interface Mounted {
  local: LocalStore
  navMode: NavModeState
  /** Mounts the app again over what the device keeps, as a reload does. */
  reload: () => Promise<void>
}

async function mount(options: { nav?: 'sidebar' | 'menubar' } = {}): Promise<Mounted> {
  stop = startModules(APP_MODULES)
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault storage')
  await createVault(fs)
  await fs.write('notes/Grafos.md', 'Vértices.\n')
  const session: Session = createSession(platform, {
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
  await session.open()
  const navMode = createNavModeState(platform.local, options.nav ?? 'sidebar')
  const render = async () => {
    const prefs = createSidebarPrefs(platform.local, {
      width: await loadSidebarWidth(platform.local),
      collapsedGroups: await loadCollapsedGroups(platform.local),
    })
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    root.render(
      <App
        platform={platform}
        session={session}
        theme={theme}
        sidebar={createSidebarState(platform.local, false)}
        sidebarPrefs={prefs}
        navMode={navMode}
        apple={false}
      />,
    )
  }
  await render()
  return {
    local: platform.local,
    navMode,
    reload: async () => {
      root?.unmount()
      document.body.replaceChildren()
      await render()
    },
  }
}

const sidebarNav = () => page.getByRole('navigation', { name: 'Principal' }).first()
const edge = () => page.getByRole('separator', { name: 'Largura da barra lateral' })
/** Whether an area's link in the sidebar is on screen (a folded group's are in the page, hidden). */
const linkShown = (area: string) =>
  document.querySelector(`.app-sidebar a[data-area="${area}"]`)?.checkVisibility() === true
const asideWidth = () =>
  Math.round(document.querySelector('.app-sidebar')?.getBoundingClientRect().width ?? 0)

describe('the sidebar’s width', () => {
  it('is a separator the keyboard moves, saved before it shows', async () => {
    const { local } = await mount()
    const separator = edge()
    await expect.element(separator).toBeVisible()
    const element = separator.element()
    expect(element.getAttribute('aria-orientation')).toBe('vertical')
    expect(element.getAttribute('aria-valuemin')).toBe(String(SIDEBAR_WIDTH_MIN))
    expect(element.getAttribute('aria-valuemax')).toBe(String(sidebarWidthMax(innerWidth)))
    expect(element.getAttribute('aria-controls')).toBe(
      document.querySelector('.app-sidebar')?.id ?? 'none',
    )
    await expect.element(separator).toHaveAttribute('aria-valuenow', '224')

    element.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(separator).toHaveAttribute('aria-valuenow', '232')
    expect(asideWidth()).toBe(232)
    expect(await local.get(SIDEBAR_WIDTH_KEY)).toBe(232)

    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    await expect.element(separator).toHaveAttribute('aria-valuenow', '200')

    await userEvent.keyboard('{Home}')
    await expect.element(separator).toHaveAttribute('aria-valuenow', String(SIDEBAR_WIDTH_MIN))
    await userEvent.keyboard('{ArrowLeft}')
    expect(await local.get(SIDEBAR_WIDTH_KEY)).toBe(SIDEBAR_WIDTH_MIN)

    await userEvent.keyboard('{End}')
    await expect
      .element(separator)
      .toHaveAttribute('aria-valuenow', String(sidebarWidthMax(innerWidth)))
    expect(asideWidth()).toBe(sidebarWidthMax(innerWidth))
  })

  it('follows the pointer while dragged, keeps the width after a reload, and a double click resets it', async () => {
    const { local, reload } = await mount()
    const separator = edge()
    await expect.element(separator).toBeVisible()
    const sheet = page.getByRole('main')
    const box = sheet.element().getBoundingClientRect()
    // From the edge to 76px right of the sheet's left side: the sidebar grows by about that.
    await userEvent.dragAndDrop(separator, sheet, {
      targetPosition: { x: 80, y: box.height / 2 },
    })
    await expect.poll(() => local.get(SIDEBAR_WIDTH_KEY)).toBeGreaterThan(280)
    const saved = (await local.get<number>(SIDEBAR_WIDTH_KEY)) ?? 0
    expect(saved).toBeLessThan(320)
    await expect.poll(asideWidth).toBe(saved)
    expect(document.querySelector('.app-shell')?.hasAttribute('data-sidebar-resizing')).toBe(false)

    await reload()
    await expect.element(edge()).toHaveAttribute('aria-valuenow', String(saved))
    expect(asideWidth()).toBe(saved)

    await userEvent.dblClick(edge())
    await expect.element(edge()).toHaveAttribute('aria-valuenow', '224')
    expect(await local.get(SIDEBAR_WIDTH_KEY)).toBeUndefined()
  })

  it('goes with the sidebar when it is collapsed, and is not in the menu bar mode', async () => {
    await mount()
    await expect.element(edge()).toBeVisible()
    await page.getByRole('button', { name: 'Recolher barra lateral' }).click()
    await expect.element(edge()).not.toBeInTheDocument()
    await page.getByRole('button', { name: 'Mostrar barra lateral' }).click()
    await expect.element(edge()).toBeVisible()
  })

  it('is not there with the menu bar, whose Notas keeps the default width', async () => {
    const { local } = await mount({ nav: 'menubar' })
    await local.set(SIDEBAR_WIDTH_KEY, 320)
    location.hash = '#/notes'
    await expect.element(page.getByRole('heading', { name: 'Minhas notas' })).toBeVisible()
    expect(document.querySelector('.app-sidebar-edge')).toBeNull()
    expect(asideWidth()).toBe(224)
  })

  it('is not on a phone', async () => {
    await page.viewport(390, 844)
    await mount()
    await expect.element(page.getByRole('button', { name: 'Abrir menu' })).toBeVisible()
    expect(document.querySelector('.app-sidebar-edge')?.checkVisibility() ?? false).toBe(false)
  })
})

describe('folded groups, in the sidebar', () => {
  it('fold to their titles by a button, are kept after a reload, and unfold again', async () => {
    const { local, reload } = await mount()
    const library = sidebarNav().getByRole('button', { name: 'Biblioteca' })
    await expect.element(library).toHaveAttribute('aria-expanded', 'true')
    const list = document.getElementById(library.element().getAttribute('aria-controls') ?? '')
    expect(list?.tagName).toBe('UL')
    await expect.element(sidebarNav().getByRole('link', { name: 'Fontes' })).toBeVisible()

    await library.click()
    await expect.element(library).toHaveAttribute('aria-expanded', 'false')
    await expect.poll(() => linkShown('references')).toBe(false)
    // The other groups stay as they were.
    await expect.element(sidebarNav().getByRole('link', { name: 'Problemas' })).toBeVisible()
    expect(await local.get(NAV_GROUPS_KEY)).toEqual({ v: 1, collapsed: ['library'] })

    await reload()
    const again = sidebarNav().getByRole('button', { name: 'Biblioteca' })
    await expect.element(again).toHaveAttribute('aria-expanded', 'false')
    await expect.poll(() => linkShown('references')).toBe(false)

    // The keyboard: a button, Enter and Space.
    again.element().focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(again).toHaveAttribute('aria-expanded', 'true')
    await expect.element(sidebarNav().getByRole('link', { name: 'Fontes' })).toBeVisible()
    await userEvent.keyboard(' ')
    await expect.element(again).toHaveAttribute('aria-expanded', 'false')
  })

  it('marks the group that holds the area on screen, without opening it', async () => {
    await mount()
    location.hash = '#/fontes'
    const library = sidebarNav().getByRole('button', { name: /^Biblioteca/u })
    await library.click()
    await expect.element(library).toHaveAttribute('aria-expanded', 'false')
    await expect
      .element(sidebarNav().getByRole('button', { name: 'Biblioteca, você está em Fontes' }))
      .toHaveAttribute('data-holds-current', '')
    await expect.poll(() => linkShown('references')).toBe(false)
  })

  it('folds "Minhas notas" by its title, keeping its options', async () => {
    const { local, reload } = await mount()
    const tree = page.getByRole('button', { name: 'Minhas notas' })
    await expect.element(tree).toHaveAttribute('aria-expanded', 'true')
    await expect.element(page.getByRole('treeitem', { name: /Grafos/u })).toBeVisible()

    await tree.click()
    await expect.element(tree).toHaveAttribute('aria-expanded', 'false')
    await expect.element(page.getByRole('treeitem', { name: /Grafos/u })).not.toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: 'Opções de Minhas notas' })).toBeVisible()
    expect(await local.get(NAV_GROUPS_KEY)).toEqual({ v: 1, collapsed: ['files'] })

    await reload()
    await expect
      .element(page.getByRole('button', { name: 'Minhas notas' }))
      .toHaveAttribute('aria-expanded', 'false')

    // A new folder asked for from its options unfolds it, to name the folder there.
    await page.getByRole('button', { name: 'Opções de Minhas notas' }).click()
    await page.getByRole('menuitem', { name: 'Nova pasta' }).click()
    await expect
      .element(page.getByRole('button', { name: 'Minhas notas' }))
      .toHaveAttribute('aria-expanded', 'true')
    await expect
      .poll(
        () => document.activeElement?.closest('.files') !== null && document.activeElement?.tagName,
      )
      .toBe('INPUT')
  })

  it('are plain titles in the phone menu', async () => {
    await page.viewport(390, 844)
    await mount()
    await page.getByRole('button', { name: 'Abrir menu' }).click()
    const menu = page.getByRole('dialog')
    await expect.element(menu.getByRole('link', { name: 'Fontes' })).toBeVisible()
    expect(menu.element().querySelector('.app-nav-group-toggle')).toBeNull()
  })
})

describe('folded groups, in the menu bar', () => {
  it('show as one menu that lists the group’s areas, and the bar shows them again', async () => {
    const { local } = await mount({ nav: 'menubar' })
    await local.set(NAV_GROUPS_KEY, { v: 1, collapsed: [] })
    const bar = page.getByRole('menubar', { name: 'Áreas' })
    await expect.element(bar.getByRole('menuitem', { name: 'Fontes' })).toBeVisible()

    // A right click on an area folds its group.
    await bar.getByRole('menuitem', { name: 'Fontes' }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Recolher o grupo Biblioteca' }).click()
    const library = bar.getByRole('menuitem', { name: /^Biblioteca/u })
    await expect.element(library).toBeVisible()
    await expect.element(bar.getByRole('menuitem', { name: 'Fontes' })).not.toBeInTheDocument()
    expect(await local.get(NAV_GROUPS_KEY)).toEqual({ v: 1, collapsed: ['library'] })
    await expect.element(library).toHaveAttribute('aria-haspopup', 'menu')

    // A click opens its menu (it is no place); an area there goes to its place.
    await library.click()
    const menu = page.getByRole('menu')
    await expect.element(menu.getByRole('menuitem', { name: 'Notas' })).toBeVisible()
    await menu.getByRole('menuitem', { name: 'Fontes' }).click()
    await expect.element(page.getByRole('heading', { level: 1, name: 'Fontes' })).toBeVisible()
    await expect.element(library).toHaveAttribute('data-holds-current', '')

    // From the keyboard: Enter opens it, the arrows go through it.
    library.element().focus()
    await userEvent.keyboard('{Enter}')
    await expect
      .element(page.getByRole('menu').getByRole('menuitem', { name: 'Notas' }))
      .toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await expect.element(library).toHaveFocus()

    // Its menu ends with the way back.
    await library.click()
    await page.getByRole('menuitem', { name: 'Mostrar Biblioteca na barra' }).click()
    await expect.element(bar.getByRole('menuitem', { name: 'Fontes' })).toBeVisible()
    await expect.element(library).not.toBeInTheDocument()
    expect(await local.get(NAV_GROUPS_KEY)).toEqual({ v: 1, collapsed: [] })
  })

  it('shares the folded groups with the sidebar: one choice, both modes', async () => {
    const { navMode } = await mount()
    await sidebarNav().getByRole('button', { name: 'Prática' }).click()
    await expect
      .element(sidebarNav().getByRole('button', { name: 'Prática' }))
      .toHaveAttribute('aria-expanded', 'false')
    await navMode.setMode('menubar')
    const bar = page.getByRole('menubar', { name: 'Áreas' })
    await expect.element(bar.getByRole('menuitem', { name: 'Prática' })).toBeVisible()
    await expect.element(bar.getByRole('menuitem', { name: 'Problemas' })).not.toBeInTheDocument()
    await expect.element(bar.getByRole('menuitem', { name: 'Fontes' })).toBeVisible()
  })
})

describe('a folded group’s title, alone', () => {
  it('carries the sum of its areas’ counts, said area by area', async () => {
    stop = startModules(APP_MODULES)
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    root.render(
      <nav aria-label="Principal">
        <NavList
          current={{ name: 'settings', section: 'aparencia' }}
          counts={{ tasks: 3, review: 2 }}
          folded={new Set(['today'])}
          onFold={() => undefined}
        />
      </nav>,
    )
    const today = page.getByRole('button', {
      name: 'Hoje, Tarefas, 3 tarefas para hoje; Revisão, 2 revisões para hoje',
    })
    await expect.element(today).toBeVisible()
    expect(today.element().querySelector('.app-nav-count')?.textContent).toBe('5')
    expect(today.element().hasAttribute('data-holds-current')).toBe(false)
    // Unfolded groups show no sum: their areas show their own counts.
    const library = page.getByRole('button', { name: 'Biblioteca' })
    expect(library.element().querySelector('.app-nav-count')).toBeNull()
  })
})
