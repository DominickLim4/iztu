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

// The trash a module is lent, in the real app: the probe moves a folder of its own to the vault's
// trash as the notes do with a folder (the pane that showed it leaves, the trash lists it), and is
// refused anything else before the vault is touched. Its screen and its provider have it; a part of
// the app outside them (its block on Início) moves nothing.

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
  stop = startModules([...APP_MODULES, createProbeModule({ coursePlaces: true })])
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
  await fs.write('sonda/Grafos/a.md', 'Uma aula.\n')
  await fs.write('sonda/Arvores/a.md', 'Outra aula.\n')
  await fs.write('notes/Outra/b.md', 'Uma nota.\n')
  return fs
}

describe('the trash a module is lent', () => {
  it('moves a folder of its own; the pane on it leaves and the trash lists it', async () => {
    const fs = await mount()
    location.hash = '#/sonda/item/Grafos'
    await expect.element(page.getByText('Item Grafos, aba resumo')).toBeVisible()

    await userEvent.click(page.getByRole('button', { name: 'Mover o item para a lixeira' }))
    await expect.element(page.getByText('“Grafos” foi para a lixeira.')).toBeVisible()
    await expect.poll(() => location.hash).toBe('#/sonda')
    expect(await fs.stat('sonda/Grafos/a.md')).toBeNull()

    location.hash = '#/notes?lixeira'
    await expect.element(page.getByText('Grafos', { exact: true })).toBeVisible()
  })

  it('refuses its own top folder, another area’s folder and a path that leaves its own', async () => {
    const fs = await mount()
    location.hash = '#/sonda/item/Grafos'
    await expect.element(page.getByText('Item Grafos, aba resumo')).toBeVisible()

    for (const label of [
      'Mover a pasta da sonda para a lixeira',
      'Mover uma pasta das notas para a lixeira',
      'Mover por um caminho que sai da sonda',
    ]) {
      await userEvent.click(page.getByRole('button', { name: label }))
      await expect.element(page.getByText('Lixeira: failed')).toBeVisible()
      await userEvent.click(page.getByRole('button', { name: 'Tem o foco' }))
    }
    expect(await fs.stat('sonda/Grafos/a.md')).not.toBeNull()
    expect(await fs.stat('notes/Outra/b.md')).not.toBeNull()
    expect(location.hash).toBe('#/sonda/item/Grafos')
  })

  it('is lent to the module’s provider too, and to no part of the app outside the module', async () => {
    const fs = await mount()
    location.hash = '#/sonda/item/Arvores'
    await expect.element(page.getByText('Item Arvores, aba resumo')).toBeVisible()
    await userEvent.click(
      page.getByRole('button', { name: 'Mover o item para a lixeira pelo provedor' }),
    )
    await expect.element(page.getByText('“Pelo provedor” foi para a lixeira.')).toBeVisible()
    expect(await fs.stat('sonda/Arvores/a.md')).toBeNull()

    location.hash = '#/'
    await userEvent.click(page.getByRole('button', { name: 'Mover pelo Início' }))
    await expect.element(page.getByText('Lixeira no Início: failed')).toBeVisible()
    expect(await fs.stat('sonda/Grafos/a.md')).not.toBeNull()
  })
})
