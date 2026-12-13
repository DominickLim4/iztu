import { useEffect, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { defineModule, runCommand, useModuleHost, type ModuleHost, type ShellPort } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { Platform } from '@/platform/types'
import { createSession, type Session } from '@/session'
import { createIndex, createMemoryIndexCache, createVault, localDate } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { navigate } from './router'
import { createNavModeState } from './shell/nav-mode'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// What the shell lends a module to change for a while and give back (`host.shell`, T43): the
// window as it is arranged (the sidebar, the panes, the notes' backlinks, the navigation, the page
// in focus), the arranging itself, the quiet a module may ask of the frame (no numbers, no menu bar
// row, news held until a break) and the keyboard given back to the focused pane. A module of the
// test's own holds the host its provider is lent.

const today = localDate(new Date())

/** The host the test's module was lent, once its provider is mounted. */
const lent: { host: ModuleHost | null } = { host: null }

function PortProvider({ children }: { children: ReactNode }) {
  const host = useModuleHost()
  useEffect(() => {
    lent.host = host
  }, [host])
  return children
}

const portModule = defineModule({
  id: 'porta',
  label: 'Porta',
  provider: { Provider: PortProvider },
})

let root: Root | undefined
let session: Session | undefined
let stop: (() => void) | undefined

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
  lent.host = null
})

afterEach(() => {
  root?.unmount()
  root = undefined
  session?.dispose()
  session = undefined
  stop?.()
  stop = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

async function platformWith(files: Record<string, string> = {}): Promise<Platform> {
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault storage')
  await createVault(fs)
  for (const [path, text] of Object.entries(files)) await fs.write(path, text)
  return platform
}

/** The app with the test's module, in the sidebar or the menu bar; the shell lent to the module. */
async function mount(
  options: { nav?: 'sidebar' | 'menubar'; files?: Record<string, string> } = {},
): Promise<{ shell: ShellPort; host: ModuleHost; platform: Platform }> {
  stop = startModules([...APP_MODULES, portModule])
  const platform = await platformWith(options.files)
  const opened = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  session = opened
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
  await opened.open()
  root.render(
    <App
      platform={platform}
      session={opened}
      theme={theme}
      sidebar={createSidebarState(platform.local, false)}
      navMode={createNavModeState(platform.local, options.nav ?? 'sidebar')}
      apple={false}
    />,
  )
  await expect
    .element(
      options.nav === 'menubar'
        ? page.getByRole('menubar', { name: 'Áreas' })
        : page.getByRole('navigation', { name: 'Principal' }).first(),
    )
    .toBeVisible()
  await expect.poll(() => lent.host).not.toBeNull()
  const host = lent.host as unknown as ModuleHost
  if (host.shell === undefined) throw new Error('the shell lends no port')
  return { shell: host.shell, host, platform }
}

const shellElement = () => document.querySelector<HTMLElement>('.app-shell')
const line = () => document.querySelector('.app-topbar .app-announcement-line')?.textContent ?? ''
const counts = () => document.querySelectorAll('.app-nav-count:not(.pf-chip-level)').length

describe('the window as the shell lends it to a module', () => {
  it('reads how it is arranged now and calls back when it changes', async () => {
    const { shell } = await mount()
    const now = shell.read()
    expect(now).toMatchObject({
      sidebarCollapsed: false,
      maximized: null,
      navigation: 'sidebar',
      page: { key: '#/', title: 'Início' },
    })
    expect(now.panes).toEqual([now.focused])
    expect(now.room).toBeGreaterThanOrEqual(2)

    let calls = 0
    const unsubscribe = shell.subscribe(() => {
      calls++
    })
    navigate({ name: 'settings', section: 'aparencia' })
    await expect.poll(() => shell.read().page.key).toBe('#/configuracoes/aparencia')
    expect(shell.read().page.title).toBe('Configurações')
    await expect.poll(() => calls).toBeGreaterThan(0)
    unsubscribe()
  })

  it('arranges the sidebar and maximizes only the focused pane among several', async () => {
    const { shell, platform } = await mount()
    await shell.arrange({ sidebarCollapsed: true })
    expect(shell.read().sidebarCollapsed).toBe(true)
    await expect.poll(() => shellElement()?.dataset['sidebar']).toBe('collapsed')
    expect(await platform.local.get('sidebar-collapsed')).toBe(true)

    // One pane is never maximized.
    await shell.arrange({ maximized: shell.read().focused })
    expect(shell.read().maximized).toBeNull()

    expect(runCommand('panes.new')).toBe(true)
    await expect.poll(() => shell.read().panes.length).toBe(2)
    const { focused, panes } = shell.read()
    const other = panes.find((id) => id !== focused) ?? ''
    await shell.arrange({ maximized: other })
    expect(shell.read().maximized).toBeNull()
    await shell.arrange({ maximized: focused })
    expect(shell.read().maximized).toBe(focused)
    await expect
      .element(page.getByRole('region', { name: /^Painel 1 de 2:/ }))
      .not.toBeInTheDocument()
    await shell.arrange({ maximized: null, sidebarCollapsed: false })
    expect(shell.read()).toMatchObject({ maximized: null, sidebarCollapsed: false })
    await expect.element(page.getByRole('region', { name: /^Painel 1 de 2:/ })).toBeVisible()
  })

  it('knows the notes’ backlinks once the notes area is there, and arranges them', async () => {
    const { shell } = await mount({ files: { 'notes/Grafos.md': 'Vértices.\n' } })
    navigate({ name: 'note', path: 'notes/Grafos.md' })
    await expect.poll(() => shell.read().backlinksOpen).not.toBeNull()
    await shell.arrange({ backlinksOpen: false })
    expect(shell.read().backlinksOpen).toBe(false)
    await shell.arrange({ backlinksOpen: true })
    expect(shell.read().backlinksOpen).toBe(true)
  })

  it('gives the keyboard back to the focused pane', async () => {
    const { shell } = await mount()
    ;(document.activeElement as HTMLElement | null)?.blur()
    shell.focusPane()
    await expect
      .poll(() => document.activeElement?.closest<HTMLElement>('[data-pane-id]')?.dataset['paneId'])
      .toBe(shell.read().focused)
  })
})

describe('the quiet a module asks of the shell', () => {
  it('puts the numbers away while any module asks, and back once every one lets go', async () => {
    const { shell } = await mount({
      files: { 'notes/Plano.md': `- [ ] Ler o capítulo 3 @due(${today})\n` },
    })
    await expect
      .element(page.getByRole('link', { name: 'Tarefas, 1 tarefa para hoje' }))
      .toBeVisible()
    const first = shell.quiet({ counts: true })
    await expect.poll(counts).toBe(0)
    expect(shellElement()?.hasAttribute('data-lean')).toBe(true)
    const second = shell.quiet({ counts: true })
    first()
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(counts()).toBe(0)
    second()
    await expect.poll(counts).toBe(1)
    expect(shellElement()?.hasAttribute('data-lean')).toBe(false)
    // Letting go twice changes nothing.
    second()
    expect(counts()).toBe(1)
  })

  it('puts the menu bar’s row away and gives it back', async () => {
    const { shell } = await mount({ nav: 'menubar' })
    const bar = page.getByRole('menubar', { name: 'Áreas' })
    const release = shell.quiet({ menuBar: true })
    await expect.element(bar).not.toBeInTheDocument()
    expect(shellElement()?.dataset['menubarRow']).toBe('hidden')
    release()
    await expect.element(bar).toBeVisible()
    expect(shellElement()?.dataset['menubarRow']).toBeUndefined()
  })

  it('holds the news until the module lets go, which is a break', async () => {
    const { shell, host } = await mount()
    const hold = host.newsHold
    if (hold === undefined) throw new Error('no news hold')
    const breaks = hold.breaks()
    const release = shell.quiet({ news: true })
    await expect.poll(() => hold.holding()).toBe(true)
    host.announce('Algo novo.', 'positive')
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(line()).not.toContain('Algo novo.')

    release()
    await expect.poll(line).toBe('Enquanto você focava: Algo novo.')
    expect(hold.holding()).toBe(false)
    expect(hold.breaks()).toBe(breaks + 1)
  })

  it('does not let the news out when a module changes what it asks in one step', async () => {
    const { shell, host } = await mount()
    const first = shell.quiet({ news: true, counts: true })
    await expect.poll(() => host.newsHold?.holding()).toBe(true)
    host.announce('Algo novo.', 'positive')
    first()
    const second = shell.quiet({ news: true })
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(line()).not.toContain('Algo novo.')
    expect(host.newsHold?.holding()).toBe(true)
    second()
    await expect.poll(line).toBe('Enquanto você focava: Algo novo.')
  })
})
