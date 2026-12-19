import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands, isAvailable, runCommand, type Command } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { Platform, VaultFS } from '@/platform/types'
import type { Session } from '@/session'
import { createIndex, createMemoryIndexCache, createVault, localDate } from '@/vault'
import { App } from './App'
import { bootstrap } from './bootstrap'
import { GUIDES_KEY } from './guides/guides'

// What the shell shows of the attention mode, fixed from the app before the mode became a module
// (T43): the button in the top bar (only when Configurações shows it), its three commands, Tela
// enxuta (the sidebar, the panes, the numbers, the menu bar) there and back with a reload in the
// middle and a change by hand kept, the strip's next step ticking a task in its note, and news held
// until the break. The app starts as src/main.tsx starts it (bootstrap reads the device), so these
// tests do not depend on how the app hands the mode its state.

const today = localDate(new Date())

const ON = {
  shown: true,
  on: true,
  lean: true,
  time: true,
  step: true,
  resume: true,
  resumeMinutes: 5,
  nudge: false,
  nudgeMinutes: 10,
}

let root: Root | undefined
let session: Session | undefined

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  session?.dispose()
  session = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

/** A platform with a vault already made, holding `files`, and these values on the device. */
async function platformWith(
  device: Record<string, unknown>,
  files: Record<string, string> = {},
): Promise<Platform> {
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  for (const [key, value] of Object.entries(device)) await platform.local.set(key, value)
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault storage')
  await createVault(fs)
  for (const [path, text] of Object.entries(files)) await fs.write(path, text)
  return platform
}

/** The app on `platform`, as a page load starts it: the device read first, then the first render. */
async function load(platform: Platform): Promise<VaultFS> {
  root?.unmount()
  session?.dispose()
  document.body.replaceChildren()
  const props = await bootstrap(platform, {
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  session = props.session
  const container = document.createElement('div')
  container.id = 'root'
  document.body.append(container)
  root = createRoot(container)
  root.render(<App {...props} />)
  await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect.poll(() => props.session.vaultFs()).not.toBeNull()
  const fs = props.session.vaultFs()
  if (fs === null) throw new Error('no vault')
  return fs
}

const button = () => page.getByRole('button', { name: 'Atenção', exact: true })
const shell = () => document.querySelector<HTMLElement>('.app-shell')
const sidebarState = () => shell()?.dataset['sidebar']
const lean = () => shell()?.hasAttribute('data-lean') ?? false

function command(id: string): Command {
  const found = getCommands().find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no command ${id}`)
  return found
}

/** Each child of the top bar's end, by its classes (or its tag, without any). */
function topBarEnd(): string[] {
  const end = document.querySelector('.app-topbar-end')
  if (end === null) throw new Error('no top bar')
  return [...end.children].map((child) =>
    child.className === '' ? child.tagName.toLowerCase() : child.className,
  )
}

describe('the attention mode’s button', () => {
  it('is not in the top bar until Configurações shows it', async () => {
    await load(await platformWith({ 'nav-mode': 'sidebar' }))
    await expect.element(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
    expect(topBarEnd()).not.toContain('app-module app-module-attention')
    expect(document.querySelectorAll('.app-attention-trigger')).toHaveLength(0)
    // The commands are there, offered only once the button is.
    expect(isAvailable(command('attention.toggle'))).toBe(false)
  })

  it('stands after Foco’s segment, with its name, its state and its tooltip', async () => {
    await load(await platformWith({ 'nav-mode': 'sidebar', attention: { ...ON, on: false } }))
    await expect.element(button()).toHaveAttribute('aria-pressed', 'false')
    expect(topBarEnd()).toEqual([
      'app-notices',
      'app-module app-module-focus',
      'app-module app-module-attention',
      'ui-icon-button app-slim-toggle app-desktop-only',
      'ui-icon-button app-settings-link app-desktop-only',
      'app-phone-only',
      'app-phone-only',
      'ui-icon-button app-phone-only',
    ])
    await userEvent.hover(button())
    await expect
      .element(page.getByRole('tooltip', { name: 'Modo Atenção: desligado' }))
      .toBeVisible()
    await userEvent.click(button())
    await expect.element(button()).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelector('.app-module-attention')?.hasAttribute('data-on')).toBe(true)
  })
})

describe('the attention mode’s commands', () => {
  it('keep their ids, titles, group and words, offered as the mode stands', async () => {
    await load(await platformWith({ 'nav-mode': 'sidebar', attention: { ...ON, on: false } }))
    await expect.element(button()).toBeVisible()
    const described = () =>
      getCommands()
        .filter((candidate) => candidate.id.startsWith('attention.'))
        .map(({ id, title, group, keywords }) => ({ id, title, group, keywords }))
    expect(described()).toEqual([
      {
        id: 'attention.toggle',
        title: 'Ligar o modo Atenção',
        group: 'Atenção',
        keywords: ['atencao', 'tdah', 'foco', 'modo', 'enxuta', 'distracao'],
      },
      {
        id: 'attention.step',
        title: 'Definir o próximo passo',
        group: 'Atenção',
        keywords: ['passo', 'proximo', 'tarefa', 'agora', 'atencao'],
      },
      {
        id: 'attention.menubar',
        title: 'Mostrar a barra de menus',
        group: 'Atenção',
        keywords: ['barra de menus', 'menu', 'navegacao', 'atencao'],
      },
    ])
    // Together, in this order. Where they stand among the others depends on timing, today as
    // before: they register again (at the end) as the mode's state and its memory arrive.
    const ids = getCommands().map((candidate) => candidate.id)
    const at = ids.indexOf('attention.toggle')
    expect(ids.slice(at, at + 3)).toEqual([
      'attention.toggle',
      'attention.step',
      'attention.menubar',
    ])
    expect(isAvailable(command('attention.toggle'))).toBe(true)
    expect(isAvailable(command('attention.step'))).toBe(false)
    expect(isAvailable(command('attention.menubar'))).toBe(false)

    expect(runCommand('attention.toggle')).toBe(true)
    await expect.element(button()).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => command('attention.toggle').title).toBe('Desligar o modo Atenção')
    expect(isAvailable(command('attention.step'))).toBe(true)
    // In the sidebar's navigation there is no menu bar to bring back.
    expect(isAvailable(command('attention.menubar'))).toBe(false)
  })
})

describe('Tela enxuta', () => {
  it('folds the sidebar and the numbers away and gives them back, across a reload', async () => {
    const platform = await platformWith(
      { 'nav-mode': 'sidebar', attention: { ...ON, on: false } },
      { 'notes/Plano.md': `- [ ] Ler o capítulo 3 @due(${today})\n` },
    )
    await load(platform)
    const tasks = page.getByRole('link', { name: 'Tarefas, 1 tarefa para hoje' })
    await expect.element(tasks).toBeVisible()
    expect(sidebarState()).toBe('expanded')
    expect(lean()).toBe(false)

    await userEvent.click(button())
    await expect.poll(sidebarState).toBe('collapsed')
    expect(lean()).toBe(true)
    await expect
      .poll(() => document.querySelectorAll('.app-nav-count:not(.pf-chip-level)').length)
      .toBe(0)
    // The profile's level goes with the numbers.
    for (const level of document.querySelectorAll('.pf-chip-level')) {
      expect(getComputedStyle(level).display).toBe('none')
    }
    await expect
      .poll(() => platform.local.get('attention-layout'))
      .toMatchObject({
        memory: { before: { sidebarCollapsed: false }, applied: { sidebarCollapsed: true } },
        menuBarShown: false,
      })

    // A reload during the mode: still on, still quiet, and it still knows how it was.
    await load(platform)
    await expect.element(button()).toHaveAttribute('aria-pressed', 'true')
    expect(sidebarState()).toBe('collapsed')
    expect(lean()).toBe(true)

    await userEvent.click(button())
    await expect.element(button()).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(sidebarState).toBe('expanded')
    expect(lean()).toBe(false)
    await expect.element(tasks).toBeVisible()
    await expect.poll(() => platform.local.get('attention-layout')).toBeUndefined()
  })

  it('keeps what the person changed during the mode, and maximizes the focused pane', async () => {
    const platform = await platformWith({ 'nav-mode': 'sidebar', attention: { ...ON, on: false } })
    await load(platform)
    expect(runCommand('panes.new')).toBe(true)
    const first = page.getByRole('region', { name: /^Painel 1 de 2:/ })
    const second = page.getByRole('region', { name: /^Painel 2 de 2:/ })
    await expect.element(first).toBeVisible()
    await expect.element(second).toBeVisible()
    // Collapsed before the mode.
    expect(runCommand('sidebar.toggle')).toBe(true)
    await expect.poll(sidebarState).toBe('collapsed')

    await userEvent.click(button())
    await expect.element(first).not.toBeInTheDocument()
    await expect.element(second).toBeVisible()
    // Shown by hand during the mode.
    await expect.poll(() => platform.local.get('attention-layout')).toBeDefined()
    expect(runCommand('sidebar.toggle')).toBe(true)
    await expect.poll(sidebarState).toBe('expanded')

    await userEvent.click(button())
    await expect.element(first).toBeVisible()
    await expect.element(second).toBeVisible()
    await expect.poll(() => platform.local.get('attention-layout')).toBeUndefined()
    expect(sidebarState()).toBe('expanded')
  })

  it('puts the menu bar away; the palette brings it back, and turning off leaves it', async () => {
    const platform = await platformWith({ 'nav-mode': 'menubar', attention: { ...ON, on: false } })
    await load(platform)
    const bar = page.getByRole('menubar', { name: 'Áreas' })
    await expect.element(bar).toBeVisible()

    await userEvent.click(button())
    await expect.element(bar).not.toBeInTheDocument()
    expect(shell()?.dataset['menubarRow']).toBe('hidden')
    expect(isAvailable(command('attention.menubar'))).toBe(true)
    expect(runCommand('attention.menubar')).toBe(true)
    await expect.element(bar).toBeVisible()
    await expect.poll(() => isAvailable(command('attention.menubar'))).toBe(false)

    await userEvent.click(button())
    await expect.element(button()).toHaveAttribute('aria-pressed', 'false')
    await expect.element(bar).toBeVisible()
    expect(shell()?.dataset['menubarRow']).toBeUndefined()
  })
})

describe('the strip at the top of the work area', () => {
  it('takes the next step from a task and ticks the task in its note when done', async () => {
    const platform = await platformWith(
      { 'nav-mode': 'sidebar', attention: ON },
      { 'notes/Plano.md': `- [ ] Ler o capítulo 3 @due(${today})\n- [ ] Outra coisa\n` },
    )
    const fs = await load(platform)
    const row = page.getByRole('region', { name: 'Próximo passo' })
    await expect.element(row).toMatchTextContent(/Qual é o próximo passo\?/)
    // At the top of the sheet, before the panes.
    expect(document.querySelector('.app-sheet')?.firstElementChild?.className).toBe('att-strip')

    expect(runCommand('attention.step')).toBe(true)
    const picker = page.getByRole('dialog', { name: 'Próximo passo' })
    await userEvent.click(picker.getByRole('button', { name: /Ler o capítulo 3/ }))
    await expect.element(row).toMatchTextContent(/Ler o capítulo 3/)
    await userEvent.click(row.getByRole('button', { name: 'Feito' }))
    await expect
      .poll(async () => (await fs.readText('notes/Plano.md')).text)
      .toMatch(/^- \[x\] Ler o capítulo 3 .*\n- \[ \] Outra coisa\n$/u)
    await expect.element(row).toMatchTextContent(/Qual é o próximo passo\?/)
  })
})

describe('news while the screen is quiet', () => {
  it('waits for the break and comes out once, then flows again', async () => {
    const platform = await platformWith({ 'nav-mode': 'sidebar', attention: ON })
    await load(platform)
    await expect.element(button()).toHaveAttribute('aria-pressed', 'true')
    const line = () => document.querySelector('.app-topbar .app-announcement-line')?.textContent

    expect(runCommand('notes.save')).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(line()).not.toContain('Tudo salvo.')

    await userEvent.click(button())
    await expect.poll(line).toBe('Enquanto você focava: Tudo salvo.')

    expect(runCommand('notes.save')).toBe(true)
    await expect.poll(line).toBe('Tudo salvo.')
  })
})
