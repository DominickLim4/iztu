import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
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

async function mount(): Promise<VaultFS> {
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
  const fs = session.vaultFs()
  if (fs === null) throw new Error('no vault')
  await fs.write('sonda/Nota.md', 'Uma nota da sonda.\n')
  await fs.write('sonda/Escrita.md', 'Começo da escrita.\n')
  location.hash = '#/sonda'
  await expect.element(page.getByText('Nenhum item, aba resumo')).toBeVisible()
  return fs
}

// The notes' reader and writer as the module host lends them, in the real app: the probe's screen
// reads a note with an annotation drawn over it (told the text as read and a click on the mark's
// handle) and writes another on the notes' save pipeline, with its own panel and tool.

describe('the notes’ views lent to a module’s screen', () => {
  it('reads a note, with the annotation drawn over its text, and never edits it', async () => {
    await mount()
    await userEvent.click(page.getByRole('button', { name: 'Mostrar a nota lida' }))
    await expect.element(page.getByText('Texto lido: Uma nota da sonda.')).toBeVisible()
    await expect
      .poll(() => document.querySelector('mark.rm-mark[data-mark="m1"]')?.textContent)
      .toBe('Uma')
    await userEvent.click(page.getByRole('button', { name: 'Marca da sonda' }))
    await expect.element(page.getByText('Marca m1 ativada')).toBeVisible()
    expect(document.querySelector('.ProseMirror[contenteditable="true"]')).toBeNull()
  })

  it('writes a note with the module’s panel and tool, saved as the notes save', async () => {
    const fs = await mount()
    await userEvent.click(page.getByRole('button', { name: 'Mostrar a nota escrita' }))
    await expect.element(page.getByText(/^Painel da sonda/u)).toBeVisible()
    await expect
      .poll(() => document.querySelector('.ProseMirror[contenteditable="true"]')?.textContent)
      .toContain('Começo da escrita.')
    await userEvent.click(page.getByRole('button', { name: 'Bloco da sonda' }))
    await expect
      .poll(async () => (await fs.readText('sonda/Escrita.md')).text, { timeout: 10_000 })
      .toContain('```sonda\ndentro\n```')
  })
})
