import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands, go, isAvailable, runCommand, type Command } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
import { createProbeModule } from './testing/probe-module'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// A module that shows the places of a course, in the real app: a lesson of a folder it keeps opens
// on its screen, and the panes treat that screen as a course's (the notes beside it are its
// companion, which the commands of "Notas ao lado" swap and close), and lend its pane "Notas ao
// lado" (open, swap, fold the screen's list beside them, close), kept with the device's prefs.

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

async function mount(): Promise<ReturnType<typeof createMemoryPlatform>> {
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
  await fs.write('sonda/Nota.md', 'Uma nota da sonda.\n')
  return platform
}

const panes = () => [...document.querySelectorAll<HTMLElement>('[data-pane-id]')]

function command(id: string): Command {
  const found = getCommands().find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no command ${id}`)
  return found
}

describe('a module that shows the places of a course', () => {
  it('opens a lesson of a folder it keeps on its own screen', async () => {
    await mount()
    go({ name: 'lesson', course: 'sonda/Grafos', lesson: 'detalhe' })
    await expect.poll(() => location.hash).toBe('#/sonda/item/Grafos?aba=detalhe')
    await expect.element(page.getByText('Item Grafos, aba detalhe')).toBeVisible()
    go({ name: 'course', course: 'sonda/Grafos' })
    await expect.poll(() => location.hash).toBe('#/sonda/item/Grafos')
    await expect.element(page.getByText('Item Grafos, aba resumo')).toBeVisible()
  })

  it('has the notes opened beside its screen as the companion of a course', async () => {
    await mount()
    location.hash = '#/sonda/item/Grafos'
    await expect.element(page.getByText('Item Grafos, aba resumo')).toBeVisible()
    expect(isAvailable(command('courses.swapBeside'))).toBe(false)

    await userEvent.click(page.getByRole('button', { name: 'Abrir a nota ao lado e ficar' }))
    await expect.poll(() => panes().length).toBe(2)
    await expect.poll(() => isAvailable(command('courses.swapBeside'))).toBe(true)
    await expect
      .poll(() => command('courses.notesBeside').title)
      .toBe('Fechar notas ao lado do curso')
    expect(panes()[0]?.textContent).toContain('Item Grafos, aba resumo')

    expect(runCommand('courses.swapBeside')).toBe(true)
    await expect.poll(() => panes()[1]?.textContent ?? '').toContain('Item Grafos, aba resumo')

    expect(runCommand('courses.notesBeside')).toBe(true)
    await expect.poll(() => panes().length).toBe(1)
    await expect.element(page.getByText('Item Grafos, aba resumo')).toBeVisible()
    expect(location.hash).toBe('#/sonda/item/Grafos')
  })

  it('leaves the list of the module, which shows no course, without a companion', async () => {
    await mount()
    location.hash = '#/sonda'
    await expect.element(page.getByText('Nenhum item, aba resumo')).toBeVisible()
    await userEvent.click(page.getByRole('button', { name: 'Abrir a nota ao lado e ficar' }))
    await expect.poll(() => panes().length).toBe(2)
    await expect.element(page.getByText('Uma nota da sonda.')).toBeVisible()
    expect(isAvailable(command('courses.swapBeside'))).toBe(false)
    expect(command('courses.notesBeside').title).toBe('Abrir notas ao lado do curso')
  })
})

describe('"Notas ao lado" lent to the pane of a screen that shows a course', () => {
  /** What the probe's screen says of the notes beside its pane. */
  const said = (text: string) => page.getByText(text, { exact: true })

  it('opens, swaps, folds the list and closes them, and the device keeps the side and the list', async () => {
    const platform = await mount()
    location.hash = '#/sonda/item/Grafos'
    await expect
      .element(said('Notas ao lado fora do par, não juntas, à direita, lista aberta'))
      .toBeVisible()

    await userEvent.click(page.getByRole('button', { name: 'Abrir as notas ao lado' }))
    await expect.poll(() => panes().length).toBe(2)
    await expect
      .element(said('Notas ao lado em par, juntas, à direita, lista aberta'))
      .toBeVisible()
    expect(panes()[0]?.textContent).toContain('Item Grafos, aba resumo')

    await userEvent.click(page.getByRole('button', { name: 'Trocar as notas de lado' }))
    await expect
      .element(said('Notas ao lado em par, juntas, à esquerda, lista aberta'))
      .toBeVisible()
    await expect.poll(() => panes()[1]?.textContent ?? '').toContain('Item Grafos, aba resumo')

    await userEvent.click(page.getByRole('button', { name: 'Mudar a lista ao lado das notas' }))
    await expect
      .element(said('Notas ao lado em par, juntas, à esquerda, lista recolhida'))
      .toBeVisible()
    await expect
      .poll(() => platform.local.get('notes-beside'))
      .toMatchObject({ v: 1, side: 'left', topics: false })

    await userEvent.click(page.getByRole('button', { name: 'Fechar as notas ao lado' }))
    await expect.poll(() => panes().length).toBe(1)
    await expect
      .element(said('Notas ao lado fora do par, não juntas, à direita, lista recolhida'))
      .toBeVisible()
  })

  it('is not lent where the screen shows no course', async () => {
    await mount()
    location.hash = '#/sonda'
    await expect.element(page.getByText('Nenhum item, aba resumo')).toBeVisible()
    await expect.element(said('Sem notas ao lado')).toBeVisible()
    expect(page.getByRole('button', { name: 'Abrir as notas ao lado' }).query()).toBeNull()
  })

  it('is lent but not paired while another pane beside it is not the notes', async () => {
    await mount()
    location.hash = '#/sonda/item/Grafos'
    await expect.element(page.getByText('Item Grafos, aba resumo')).toBeVisible()
    await userEvent.click(page.getByRole('button', { name: 'Abrir o item C ao lado' }))
    await expect.poll(() => panes().length).toBe(2)
    await expect
      .element(said('Notas ao lado fora do par, não juntas, à direita, lista aberta').first())
      .toBeVisible()
  })
})
