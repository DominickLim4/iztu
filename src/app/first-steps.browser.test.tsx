import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { AnyModule } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'
import { createProbeModule } from './testing/probe-module'

// Início's first steps, in the real app, after a vault is created on this device: each step in
// its order, its button doing what it says, and its tick once it happened. A module adds its own
// (the probe declares one), between the app's.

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

async function mount(modules: readonly AnyModule[] = APP_MODULES): Promise<void> {
  stop = startModules(modules)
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
  const sidebar = createSidebarState(platform.local, false)
  const container = document.createElement('div')
  container.id = 'root'
  document.body.append(container)
  root = createRoot(container)
  await session.open()
  root.render(
    <App platform={platform} session={session} theme={theme} sidebar={sidebar} apple={false} />,
  )
  // Creating the vault here is what asks for the first steps.
  await userEvent.click(page.getByRole('button', { name: 'Começar' }))
  await expect.element(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
}

const steps = () => page.getByRole('region', { name: 'Primeiros passos' })
const stepTexts = () =>
  [...document.querySelectorAll('.first-steps-item')].map((item) => item.textContent)

describe('the first steps', () => {
  it('list a note, a pack of flashcards and a review, in that order', async () => {
    await mount()

    await expect.element(steps()).toBeVisible()
    await expect
      .poll(stepTexts)
      .toEqual(['Escreva sua primeira nota', 'Crie um pacote de flashcards', 'Faça uma revisão'])
  })

  it('open "Novo pacote" from the step on packs, and tick it once a pack exists', async () => {
    await mount()

    await userEvent.click(steps().getByRole('button', { name: 'Crie um pacote de flashcards' }))
    const dialog = page.getByRole('dialog', { name: 'Novo pacote de flashcards' })
    await expect.element(dialog).toBeVisible()
    await userEvent.fill(dialog.getByRole('textbox', { name: 'Título' }), 'Verbos')
    await userEvent.click(dialog.getByRole('button', { name: 'Criar pacote' }))
    await expect.element(page.getByRole('heading', { level: 1, name: 'Verbos' })).toBeVisible()

    location.hash = '#/'
    await expect.element(steps()).toBeVisible()
    await expect
      .poll(stepTexts)
      .toEqual([
        'Escreva sua primeira nota',
        'Crie um pacote de flashcards (feito)',
        'Faça uma revisão',
      ])
    await expect
      .element(steps().getByRole('button', { name: 'Crie um pacote de flashcards' }))
      .not.toBeInTheDocument()
  })
})

describe('the first steps of a module', () => {
  it('come at their order among the app’s, and run the module’s command', async () => {
    await mount([...APP_MODULES, createProbeModule({ firstStep: true })])

    await expect
      .poll(stepTexts)
      .toEqual([
        'Escreva sua primeira nota',
        'Crie um pacote de flashcards',
        'Experimente a sonda',
        'Faça uma revisão',
      ])
    await userEvent.click(steps().getByRole('button', { name: 'Experimente a sonda' }))
    // 'sonda.new' goes to a new item of the probe.
    await expect.poll(() => location.hash).toBe('#/sonda/item/nova')
    await expect.element(page.getByRole('heading', { level: 1, name: 'Sonda' })).toBeVisible()
  })
})
