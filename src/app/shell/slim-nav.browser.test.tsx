import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { runCommand } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore } from '@/platform/types'
import { createSession, type Session } from '@/session'
import { createIndex, createMemoryIndexCache, createVault } from '@/vault'
import { App } from '@/app/App'
import { GUIDES_KEY } from '@/app/guides/guides'
import { APP_MODULES, startModules } from '@/app/modules'
import { applyThemeToDocument } from '@/app/theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from '@/app/theme/theme'
import { SHIFT_TAB, TAB } from '@/ui/testing/keys'
import { createNavModeState } from './nav-mode'
import { NAV_SLIM_KEY, createSidebarPrefs, loadNavSlim } from './sidebar-prefs'
import { createSidebarState } from './sidebar-state'

// Enxuto (the navigation by its icons alone), the gear of Configurações in the top bar's corner,
// and the sidebar's areas opening their subpages beside them, in the real app over a memory vault.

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

async function mount(
  options: { nav?: 'sidebar' | 'menubar'; slim?: boolean } = {},
): Promise<{ local: LocalStore; reload: () => Promise<void> }> {
  stop = startModules(APP_MODULES)
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  if (options.slim === true) await platform.local.set(NAV_SLIM_KEY, true)
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault storage')
  await createVault(fs)
  await fs.write('notes/Grafos/Busca.md', 'Largura.\n')
  await fs.write('notes/Árvores.md', 'Raiz.\n')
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
      width: null,
      collapsedGroups: new Set(),
      slim: await loadNavSlim(platform.local),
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
    reload: async () => {
      root?.unmount()
      document.body.replaceChildren()
      await render()
    },
  }
}

const sidebarNav = () => page.getByRole('navigation', { name: 'Principal' }).first()
const slimToggle = () => page.getByRole('button', { name: 'Enxuto' })
const asideWidth = () =>
  Math.round(document.querySelector('.app-sidebar')?.getBoundingClientRect().width ?? 0)
const row = (area: string) =>
  document.querySelector<HTMLAnchorElement>(`.app-sidebar a[data-area="${area}"]`)
/** Whether a row shows its name (Enxuto leaves it to screen readers and the tip). */
const nameShown = (area: string) => {
  const label = row(area)?.querySelector('.app-nav-label')
  return label !== null && label !== undefined && label.getBoundingClientRect().width > 4
}
const flyout = (name: string) => page.getByRole('menu', { name })

describe('Enxuto', () => {
  it('turns the sidebar into a column of icons, names kept for screen readers, until a reload', async () => {
    const { local, reload } = await mount()
    await expect.element(slimToggle()).toHaveAttribute('aria-pressed', 'false')
    await expect.element(sidebarNav().getByRole('link', { name: 'Problemas' })).toBeVisible()
    expect(nameShown('problems')).toBe(true)
    expect(asideWidth()).toBe(224)

    await slimToggle().click()
    await expect.element(slimToggle()).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => nameShown('problems')).toBe(false)
    expect(asideWidth()).toBeLessThanOrEqual(60)
    // No group titles: the lists keep their names for screen readers.
    expect(
      [...document.querySelectorAll('.app-sidebar .app-nav-group-label')].some((label) =>
        label.checkVisibility(),
      ),
    ).toBe(false)
    await expect.element(sidebarNav().getByRole('link', { name: 'Problemas' })).toBeVisible()
    await expect.element(sidebarNav().getByRole('list', { name: 'Prática' })).toBeInTheDocument()
    // Each target is at least 24×24 (WCAG 2.5.8); the column draws them 40×36.
    const box = row('problems')?.getBoundingClientRect()
    expect(box?.width).toBeGreaterThanOrEqual(36)
    expect(box?.height).toBeGreaterThanOrEqual(32)
    await expect.poll(() => local.get(NAV_SLIM_KEY)).toBe(true)

    await reload()
    await expect.element(slimToggle()).toHaveAttribute('aria-pressed', 'true')
    expect(nameShown('problems')).toBe(false)

    await slimToggle().click()
    await expect.element(slimToggle()).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(() => nameShown('problems')).toBe(true)
    await expect.poll(() => local.get(NAV_SLIM_KEY)).toBe(false)
  })

  it('is an icon with no name on screen, just before the gear and drawn like it', async () => {
    await mount()
    const toggle = slimToggle()
    await expect.element(toggle).toBeVisible()
    const button = toggle.element()
    const gear = page.getByRole('banner').getByRole('link', { name: 'Configurações' }).element()
    expect(button.nextElementSibling).toBe(gear)
    expect(button.textContent).toBe('')
    expect(button.getAttribute('class')).toBe('ui-icon-button app-slim-toggle app-desktop-only')
    const box = button.getBoundingClientRect()
    const gearBox = gear.getBoundingClientRect()
    expect([box.width, box.height]).toEqual([gearBox.width, gearBox.height])
    expect(box.top).toBe(gearBox.top)

    // Its name shows as the tip when the keyboard reaches it, as the gear's does.
    gear.focus()
    await userEvent.keyboard(SHIFT_TAB)
    await expect.poll(() => document.activeElement).toBe(button)
    await expect.element(page.getByRole('tooltip', { name: 'Enxuto' })).toBeVisible()

    // On: the tile stays filled away from the pointer, not only a change of colour.
    const fill = () => getComputedStyle(button).backgroundColor
    await userEvent.hover(page.getByRole('main'))
    await expect.poll(fill).toBe(getComputedStyle(gear).backgroundColor)
    const off = fill()
    await userEvent.keyboard('{Enter}')
    await expect.element(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(fill).not.toBe(off)
  })

  it('takes 44 px when large targets are asked for, as the gear does', async () => {
    document.documentElement.dataset['targets'] = 'large'
    try {
      await mount()
      await expect.element(slimToggle()).toBeVisible()
      const box = slimToggle().element().getBoundingClientRect()
      expect([box.width, box.height]).toEqual([44, 44])
    } finally {
      delete document.documentElement.dataset['targets']
    }
  })

  it('is a command of the palette, named by what it does now', async () => {
    await mount()
    await expect.element(slimToggle()).toBeVisible()
    expect(runCommand('nav.slim')).toBe(true)
    await expect.element(slimToggle()).toHaveAttribute('aria-pressed', 'true')
    expect(runCommand('nav.slim')).toBe(true)
    await expect.element(slimToggle()).toHaveAttribute('aria-pressed', 'false')
  })

  it('puts "Minhas notas" beside the column while Notas is on screen, and only then', async () => {
    await mount({ slim: true })
    const tree = page.getByRole('heading', { name: 'Minhas notas' })
    await expect.element(sidebarNav().getByRole('link', { name: 'Início' })).toBeVisible()
    expect(tree.query()?.checkVisibility() ?? false).toBe(false)
    const column = asideWidth()

    location.hash = '#/notes'
    await expect.element(tree).toBeVisible()
    expect(asideWidth()).toBeGreaterThan(column + 200)
    await expect.element(page.getByRole('treeitem', { name: /Árvores/u })).toBeVisible()

    location.hash = '#/'
    await expect.poll(() => tree.query()?.checkVisibility() ?? false).toBe(false)
  })

  it('shows the menu bar by its icons alone, each menu starting with its name', async () => {
    await mount({ nav: 'menubar', slim: true })
    const bar = page.getByRole('menubar', { name: 'Áreas' })
    await expect.element(bar).toHaveAttribute('data-icons-only', '')
    const tasks = bar.getByRole('menuitem', { name: /^Tarefas/u })
    await expect.element(tasks).toBeVisible()
    // The name is there as a tip, out of sight until the item has the keyboard.
    const label = tasks.element().querySelector<HTMLElement>('.ui-menu-label')
    expect(label === null ? '' : getComputedStyle(label).opacity).toBe('0')
    // No rule between groups.
    const starts = [...bar.element().querySelectorAll('[data-group-start]')]
    expect(starts.length).toBeGreaterThan(0)
    expect(starts.every((start) => getComputedStyle(start, '::before').display === 'none')).toBe(
      true,
    )

    tasks.element().focus()
    await userEvent.keyboard('{ArrowDown}')
    const menu = page.getByRole('menu').first()
    await expect.element(menu).toBeVisible()
    expect(menu.element().querySelector('[data-title]')?.textContent).toBe('Tarefas')
  })
})

describe('Configurações, in the top bar', () => {
  it('is a gear beside the help, not in the sidebar, lit while its screen is on', async () => {
    await mount()
    const gear = page.getByRole('banner').getByRole('link', { name: 'Configurações' })
    await expect.element(gear).toBeVisible()
    expect(sidebarNav().getByRole('link', { name: 'Configurações' }).query()).toBeNull()
    await gear.click()
    await expect.element(gear).toHaveAttribute('aria-current', 'page')
    expect(location.hash.startsWith('#/configuracoes')).toBe(true)
  })

  it('is not in the menu bar either', async () => {
    await mount({ nav: 'menubar' })
    const bar = page.getByRole('menubar', { name: 'Áreas' })
    await expect.element(bar.getByRole('menuitem', { name: 'Início' })).toBeVisible()
    expect(bar.getByRole('menuitem', { name: 'Configurações' }).query()).toBeNull()
    await expect
      .element(page.getByRole('banner').getByRole('link', { name: 'Configurações' }))
      .toBeVisible()
  })
})

describe('the sidebar’s subpages, beside each area', () => {
  it('open when the pointer rests on an area and close after it leaves', async () => {
    await mount()
    const notes = sidebarNav().getByRole('link', { name: 'Notas' })
    await expect.element(notes).toHaveAttribute('aria-haspopup', 'menu')
    await userEvent.hover(notes)
    const menu = flyout('Notas')
    await expect.element(menu).toBeVisible()
    await expect.element(notes).toHaveAttribute('aria-expanded', 'true')
    await expect.element(menu.getByRole('menuitem', { name: 'Grafos' })).toBeVisible()
    // It opens beside the area, to its right.
    const box = menu.element().getBoundingClientRect()
    expect(box.left).toBeGreaterThanOrEqual(notes.element().getBoundingClientRect().right)

    // The pointer goes into the menu: it stays; leaving everything, it closes.
    await userEvent.hover(menu.getByRole('menuitem', { name: 'Grafos' }))
    await expect.element(menu).toBeVisible()
    await userEvent.hover(page.getByRole('main'))
    await expect.element(menu).not.toBeInTheDocument()
    await expect.element(notes).toHaveAttribute('aria-expanded', 'false')
  })

  it('go to their place when chosen', async () => {
    await mount()
    await userEvent.hover(sidebarNav().getByRole('link', { name: 'Tarefas' }))
    const menu = flyout('Tarefas')
    await expect.element(menu).toBeVisible()
    const first = menu.getByRole('menuitem').first()
    await first.click()
    await expect.element(menu).not.toBeInTheDocument()
    expect(location.hash.startsWith('#/tasks')).toBe(true)
  })

  it('open from the keyboard with Right; Esc and Left close them, back on the area', async () => {
    await mount()
    const notes = sidebarNav().getByRole('link', { name: 'Notas' })
    await expect.element(notes).toBeVisible()
    notes.element().focus()
    await userEvent.keyboard('{ArrowRight}')
    const menu = flyout('Notas')
    await expect.element(menu).toBeVisible()
    await expect.poll(() => menu.element().contains(document.activeElement)).toBe(true)
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.keyboard('{Escape}')
    await expect.element(menu).not.toBeInTheDocument()
    await expect.poll(() => document.activeElement).toBe(notes.element())

    await userEvent.keyboard('{ArrowRight}')
    await expect.element(menu).toBeVisible()
    await userEvent.keyboard('{ArrowLeft}')
    await expect.element(menu).not.toBeInTheDocument()
    await expect.poll(() => document.activeElement).toBe(notes.element())
  })

  it('leave out an area with nothing more to list than itself', async () => {
    await mount()
    const graph = sidebarNav().getByRole('link', { name: 'Grafo' })
    await expect.element(graph).toBeVisible()
    await expect.poll(() => graph.element().hasAttribute('aria-haspopup')).toBe(false)
    graph.element().focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(page.getByRole('menu').query()).toBeNull()
  })

  it('with Enxuto, start with the area’s name, and the keyboard on an area shows it in a tip', async () => {
    await mount({ slim: true })
    const notes = sidebarNav().getByRole('link', { name: 'Notas' })
    await expect.element(notes).toBeVisible()
    await userEvent.hover(notes)
    const menu = flyout('Notas')
    await expect.element(menu).toBeVisible()
    expect(menu.element().querySelector('[data-title]')?.textContent).toBe('Notas')
    await userEvent.hover(page.getByRole('main'))
    await expect.element(menu).not.toBeInTheDocument()

    // Tab onto an area: its name in a tip beside it.
    row('home')?.focus()
    await userEvent.keyboard(TAB)
    await expect.element(page.getByRole('tooltip')).toBeInTheDocument()
    const named = document.activeElement?.getAttribute('data-area') ?? ''
    expect(named).not.toBe('')
    await expect
      .element(page.getByRole('tooltip'))
      .toHaveTextContent(row(named)?.querySelector('.app-nav-label')?.textContent ?? '')
  })
})
