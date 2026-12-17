import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { makeModuleStarts, runCommand, type AnyModule } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { loadDevicePreferences } from './preferences'
import { navigate } from './router'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'
import { createProbeModule } from './testing/probe-module'
import { PROBE_START_KEY } from './testing/probe-provider'

// What a module draws in the shell outside its screen (the top bar, the strip over the panes, the
// dock, an overlay), what its start makes before the first render for its provider alone, and a
// section of Configurações of its own: the probe ("sonda") does each, in the real app.

let root: Root | undefined
const undo: (() => void)[] = []

beforeEach(async () => {
  await page.viewport(1440, 900)
  location.hash = '#/'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  for (const step of undo.splice(0).reverse()) step()
  document.body.replaceChildren()
})

async function mount(
  modules: readonly AnyModule[],
  options: { startKey?: string; read?: boolean; browser?: boolean } = {},
) {
  undo.push(startModules(modules))
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  if (options.startKey !== undefined) await platform.local.set(PROBE_START_KEY, options.startKey)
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
  // As the bootstrap does: the starts read with the preferences, made before the first render.
  const starts =
    options.read === true
      ? makeModuleStarts(
          modules,
          { local: platform.local, desktop: null, flush: () => session.flushPending() },
          { reads: (await loadDevicePreferences(platform.local, modules)).modules },
        )
      : undefined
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
      apple={false}
      {...(starts === undefined ? {} : { starts })}
    />,
  )
  await userEvent.click(page.getByRole('button', { name: 'Começar' }))
  await expect.element(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
}

const piece = (place: string) => document.querySelector(`[data-testid="probe-shell-${place}"]`)

describe('pieces of the shell', () => {
  it('draws nothing of a module in the shell without the module', async () => {
    await mount(APP_MODULES)
    expect(document.querySelector('.probe-shell')).toBeNull()
  })

  it('draws a module’s piece in each place of the shell, where that place is', async () => {
    await mount([...APP_MODULES, createProbeModule({ shell: true })])
    await expect.poll(() => piece('topbar')).not.toBeNull()

    // The top bar: after Foco (and the player, off here), before the phone's buttons, with the
    // look of the bar's segments.
    const top = piece('topbar')
    expect(top?.parentElement?.classList.contains('app-topbar-end')).toBe(true)
    expect(top?.previousElementSibling?.classList.contains('app-module-focus')).toBe(true)
    expect(top?.classList.contains('app-module')).toBe(true)
    // The strip: on the sheet, after the app's strips and before the panes.
    const strip = piece('strip')
    const sheet = document.querySelector('.app-sheet')
    expect(strip?.parentElement).toBe(sheet)
    expect(sheet?.lastElementChild).not.toBe(strip)
    expect(strip?.nextElementSibling?.classList.contains('probe-shell')).toBe(false)
    expect(strip?.classList.contains('app-module')).toBe(false)
    // The dock and the overlay: on the window, the overlay after the dock.
    const dock = piece('dock')
    const overlay = piece('overlay')
    expect(dock?.parentElement?.classList.contains('app-shell')).toBe(true)
    expect(overlay?.parentElement?.classList.contains('app-shell')).toBe(true)
    if (dock === null || overlay === null) throw new Error('no dock or overlay piece')
    expect(dock.compareDocumentPosition(overlay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('draws them inside the module’s provider, and never mounts them again on the way', async () => {
    await mount([...APP_MODULES, createProbeModule({ shell: true })])
    await expect.poll(() => piece('dock')?.textContent).toBe('Sonda em dock: 0; início não lido')
    const before = ['topbar', 'strip', 'dock', 'overlay'].map(piece)

    expect(runCommand('sonda.contar')).toBe(true)
    await expect
      .poll(() => piece('overlay')?.textContent)
      .toBe('Sonda em overlay: 1; início não lido')

    navigate({ name: 'settings', section: 'aparencia' })
    await expect.element(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeVisible()
    navigate({ name: 'module', module: 'sonda', path: ['item', 'a'], query: '' })
    await expect.element(page.getByRole('heading', { level: 1, name: /Sonda/u })).toBeVisible()
    expect(['topbar', 'strip', 'dock', 'overlay'].map(piece)).toEqual(before)
  })
})

describe('what a module’s start makes before the first render', () => {
  it('reaches the module’s provider, read from the device with the preferences', async () => {
    await mount([...APP_MODULES, createProbeModule({ shell: true })], {
      startKey: 'lido',
      read: true,
    })
    await expect.poll(() => piece('topbar')?.textContent).toBe('Sonda em topbar: 0; início lido')
  })

  it('stands for what was not read where the app read nothing', async () => {
    await mount([...APP_MODULES, createProbeModule({ shell: true })], { startKey: 'lido' })
    await expect
      .poll(() => piece('topbar')?.textContent)
      .toBe('Sonda em topbar: 0; início não lido')
  })
})

describe('a section of Configurações a module adds', () => {
  it('is a tab at its order, with its title, its line and its rows', async () => {
    await mount([...APP_MODULES, createProbeModule({ section: true })])
    navigate({ name: 'settings', section: 'sonda' })
    await expect.element(page.getByRole('heading', { level: 1, name: 'Sonda' })).toBeVisible()
    expect([...document.querySelectorAll('.settings-tab')].map((tab) => tab.textContent)).toEqual([
      'Aparência',
      'Acessibilidade',
      'Revisão',
      'Música',
      'Dados',
      'Plugins',
      'Sonda',
      'Sobre',
    ])
    expect(document.querySelector('.settings-lead')?.textContent).toBe('A seção da sonda.')
    await expect
      .poll(() =>
        [...document.querySelectorAll('.settings h2')].map((heading) => heading.textContent),
      )
      .toEqual(['Linha da sonda'])
  })

  it('is not there without the module: its address opens Início', async () => {
    await mount(APP_MODULES)
    location.hash = '#/configuracoes/sonda'
    await expect
      .element(page.getByRole('heading', { level: 1, name: /Ainda não há nada guardado/u }))
      .toBeVisible()
    expect(document.querySelector('.settings-tab')).toBeNull()
  })
})
