import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore, VaultFS } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// A note's header in the real app: the title the note keeps for itself (`title:`, one its file
// name cannot hold) on the heading and the tab, the line with when it was edited and created, and
// the text's width, chosen in the note's ⋯ menu and kept for this device with the courses'.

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

async function mount(): Promise<{ fs: VaultFS; local: LocalStore }> {
  stop = startModules(APP_MODULES)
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
  await fs.write(
    'notes/Aula 1.md',
    '---\ncreated: 2026-12-03T10:15:00-03:00\ntitle: "Aula #1"\n---\nO começo.\n',
  )
  return { fs, local: platform.local }
}

const heading = () => page.getByRole('heading', { level: 1, name: 'Aula #1' })

describe('a note’s header', () => {
  it('shows the note’s own title and when it was edited and created', async () => {
    await mount()
    location.hash = '#/notes/notes/Aula%201.md'
    await expect.element(heading()).toBeVisible()
    await expect.element(page.getByRole('tab', { name: /Aula #1/u })).toBeVisible()
    const line = page.getByText(/^Editada hoje às \d{1,2}:\d{2}/u)
    await expect.element(line).toBeVisible()
    const dates = document.querySelector<HTMLElement>('.note-dates')
    // The creation date is read by screen readers with the line, and reached by Tab.
    expect(dates?.textContent).toMatch(/Criada em 3 de dezembro de 2026 às \d{1,2}:15$/u)
    expect(dates?.tabIndex).toBe(0)
    dates?.focus()
    await userEvent.keyboard('{Escape}')
    expect(dates?.dataset['dismissed']).toBe('true')
  })

  it('moves the edited time with each save', async () => {
    const { fs } = await mount()
    location.hash = '#/notes/notes/Aula%201.md'
    await expect.element(heading()).toBeVisible()
    const time = () => document.querySelector('.note-dates time')?.getAttribute('dateTime')
    await expect.poll(time).toBeTruthy()
    const before = time()
    await expect
      .poll(() => document.querySelector('.ProseMirror[contenteditable="true"]')?.textContent)
      .toContain('O começo.')
    const editor = document.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]')
    editor?.focus()
    await userEvent.keyboard('{End} e o resto')
    await expect
      .poll(async () => (await fs.readText('notes/Aula 1.md')).text, { timeout: 10_000 })
      .toContain('e o resto')
    await expect.poll(time).not.toBe(before)
    // The note keeps its title through the save.
    expect((await fs.readText('notes/Aula 1.md')).text).toContain('title: "Aula #1"')
  })

  it('keeps the width chosen in the ⋯ menu for this device, the courses’ too', async () => {
    const { local } = await mount()
    location.hash = '#/notes/notes/Aula%201.md'
    await expect.element(heading()).toBeVisible()
    const article = () => document.querySelector<HTMLElement>('article.note')
    expect(article()?.dataset['width']).toBe('comfortable')
    await userEvent.click(page.getByRole('button', { name: 'Mais ações: Aula #1' }))
    await userEvent.click(page.getByRole('menuitemradio', { name: /Ampla/u }))
    await expect.poll(() => article()?.dataset['width']).toBe('wide')
    await expect.poll(() => local.get('reading-width')).toEqual({ v: 1, width: 'wide' })
  })
})
