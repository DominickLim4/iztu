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
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'
import { createProbeModule } from './testing/probe-module'

// A kind of file a module owns (peça 6), in the real app: the probe ("sonda") owns '.ensaio'. The
// tree lists such a file by its name with the kind's icon and offers to create one on a folder;
// opening it shows the module's place, in Notas; only one pane shows it; a note embedding one shows
// the module's preview.

let root: Root | undefined
let stop: (() => void) | undefined

beforeEach(async () => {
  await page.viewport(1280, 800)
  location.hash = '#/'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  stop?.()
  stop = undefined
  document.body.replaceChildren()
})

async function mount(): Promise<VaultFS> {
  stop = startModules([...APP_MODULES, createProbeModule({ files: true })])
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
  await fs.write('notes/Mapa.ensaio', 'um ensaio')
  await fs.write('notes/Leia.md', 'Veja:\n\n![[Mapa.ensaio]]\n')
  return fs
}

const tree = () => page.getByRole('tree')
const shownFile = () => page.getByText('Ensaio notes/Mapa.ensaio')

describe('a kind of file a module owns', () => {
  it('is listed in the tree by its name, with its icon, and opens at the module’s place', async () => {
    await mount()

    const item = tree().getByRole('treeitem', { name: 'Mapa', exact: true })
    await expect.element(item).toBeVisible()
    expect(item.element().querySelector('svg.lucide-test-tube')).not.toBeNull()

    await userEvent.click(item)
    await expect.element(shownFile()).toBeVisible()
    expect(location.hash).toBe('#/sonda/arquivo/notes/Mapa.ensaio')
    // It belongs to Notas, where it is listed, not to the probe's area.
    const nav = page.getByRole('navigation', { name: 'Principal' })
    await expect
      .element(nav.getByRole('link', { name: 'Notas' }))
      .toHaveAttribute('aria-current', 'page')
    expect(nav.getByRole('link', { name: 'Sonda' }).element().getAttribute('aria-current')).toBe(
      null,
    )
  })

  it('opens at the module’s place from the address of any file', async () => {
    await mount()

    location.hash = '#/arquivos/notes/Mapa.ensaio'
    await expect.element(shownFile()).toBeVisible()
    await expect.poll(() => location.hash).toBe('#/sonda/arquivo/notes/Mapa.ensaio')
  })

  it('is shown by one pane only: opening it beside again focuses the pane that shows it', async () => {
    await mount()
    location.hash = '#/notes/notes/Leia.md'
    await expect.element(page.getByRole('heading', { level: 1, name: 'Leia' })).toBeVisible()

    const item = tree().getByRole('treeitem', { name: 'Mapa', exact: true })
    for (let time = 0; time < 2; time += 1) {
      await userEvent.click(item, { button: 'right' })
      await userEvent.click(page.getByRole('menuitem', { name: 'Abrir ao lado' }))
      await expect.element(shownFile()).toBeVisible()
      expect(document.querySelectorAll('.app-pane')).toHaveLength(2)
    }
    await expect.poll(() => location.hash).toBe('#/sonda/arquivo/notes/Mapa.ensaio')
  })

  it('is offered on a folder of the tree, which opens the new one, or says it was not made', async () => {
    const fs = await mount()
    await fs.write('notes/falha/x.md', 'x')
    await fs.write('notes/Aulas/y.md', 'y')

    await userEvent.click(tree().getByRole('treeitem', { name: 'Aulas', exact: true }), {
      button: 'right',
    })
    await userEvent.click(page.getByRole('menuitem', { name: 'Novo ensaio aqui' }))
    await expect.poll(() => location.hash).toBe('#/sonda/arquivo/notes/Aulas/Novo.ensaio')
    await expect.element(page.getByText('Ensaio notes/Aulas/Novo.ensaio')).toBeVisible()

    await userEvent.click(tree().getByRole('treeitem', { name: 'falha', exact: true }), {
      button: 'right',
    })
    await userEvent.click(page.getByRole('menuitem', { name: 'Novo ensaio aqui' }))
    await expect.element(page.getByText('O ensaio não foi criado.')).toBeVisible()
  })

  it('is shown by the module’s preview where a note embeds it', async () => {
    await mount()
    location.hash = '#/notes/notes/Leia.md'

    await expect
      .element(page.getByText('Prévia do ensaio Mapa.ensaio (notes/Mapa.ensaio)'))
      .toBeVisible()
  })
})
