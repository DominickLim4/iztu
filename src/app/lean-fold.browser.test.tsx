import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getModules, makeModuleStarts, readModuleStarts } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { startModules } from './modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { createSidebarState } from './shell/sidebar-state'
import { resetProbeFold } from './testing/probe-fold'
import { createProbeModule } from './testing/probe-module'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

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

async function mount(folded: boolean | null = false) {
  resetProbeFold(folded)
  stop = startModules([...APP_MODULES, createProbeModule({ fold: true })])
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
  // The mode's button shown, as Configurações leaves it, read before the first render.
  await platform.local.set('attention', { shown: true, lean: true })
  const { modules } = getModules()
  const starts = makeModuleStarts(
    modules,
    { local: platform.local, desktop: null, flush: () => session.flushPending() },
    { reads: await readModuleStarts(modules, platform.local) },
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
      starts={starts}
    />,
  )
  await userEvent.click(page.getByRole('button', { name: 'Começar' }))
  await expect.element(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  location.hash = '#/sonda'
  await expect.element(page.getByText('Nenhum item, aba resumo')).toBeVisible()
  return { local: platform.local }
}

// Tela enxuta in the real app, over a module's side list (the probe's, in the leanFoldSlot):
// turning the mode on folds it and remembers how it was; turning it off gives it back, unless the
// person changed it meanwhile. The device keeps it beside the course's topics, by the same rule.

const said = (text: string) => page.getByText(text, { exact: true })

/** Turns the mode on or off by its button, and waits for it to say so. */
async function turn(on: boolean) {
  const button = page.getByRole('button', { name: 'Atenção', exact: true })
  await userEvent.click(button)
  await expect.element(button).toHaveAttribute('aria-pressed', String(on))
}

describe('Tela enxuta over a module’s side list', () => {
  it('folds it when turned on and gives it back when turned off', async () => {
    const { local } = await mount()
    await expect.element(said('Lista da sonda aberta')).toBeVisible()

    await turn(true)
    await expect.element(said('Lista da sonda recolhida')).toBeVisible()
    await expect
      .poll(() => local.get('attention-layout'))
      .toMatchObject({
        memory: {
          before: { sondaCollapsed: false, topicsCollapsed: false },
          applied: { sondaCollapsed: true, topicsCollapsed: true },
        },
      })

    await turn(false)
    await expect.element(said('Lista da sonda aberta')).toBeVisible()
    await expect.poll(() => local.get('attention-layout')).toBeUndefined()
  })

  it('keeps it as the person left it when they changed it during the mode', async () => {
    const { local } = await mount(true)
    await turn(true)
    await expect.poll(() => local.get('attention-layout')).toBeDefined()
    await userEvent.click(page.getByRole('button', { name: 'Mudar a lista da sonda' }))
    await expect.element(said('Lista da sonda aberta')).toBeVisible()

    await turn(false)
    await expect.poll(() => local.get('attention-layout')).toBeUndefined()
    // It was folded before the mode; the person opened it during it: it stays open.
    await expect.element(said('Lista da sonda aberta')).toBeVisible()
  })

  it('leaves alone a list it could not read when the mode began', async () => {
    const { local } = await mount(null)
    await expect.element(said('Lista da sonda sem leitura')).toBeVisible()
    await turn(true)
    await expect
      .poll(() => local.get('attention-layout'))
      .toMatchObject({
        memory: { before: { sondaCollapsed: null }, applied: { sondaCollapsed: null } },
      })
    await expect.element(said('Lista da sonda sem leitura')).toBeVisible()
  })
})
