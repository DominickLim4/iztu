import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands, go, isAvailable } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache, readEvents } from '@/vault'
import type { VaultFS } from '@/platform/types'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
import { createProbeModule } from './testing/probe-module'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// A lesson's note in the real app since the Cursos area went (2026-12-19): asked for by a module,
// as any note or in the editor, it opens in the notes; "Concluir aula" is offered on it once.

const LESSON_NOTE = '#/notes/courses/Python/01-a.md'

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
  await fs.write(
    'courses/Python/course.md',
    '---\ntype: course\nid: c-py\ntitle: Python\n---\nDo zero.\n\n## Básico\n- [[01-a]]\n',
  )
  await fs.write(
    'courses/Python/01-a.md',
    '---\ntype: lesson\nid: l-a\ncourse: c-py\ntitle: Variáveis\n---\nUm nome para um valor.\n',
  )
  return fs
}

/** "Concluir aula" as the palette has it now: registered, and offered where the focus is. */
function concludeOffered(): boolean {
  const conclude = getCommands().find(({ id }) => id === 'courses.conclude')
  return conclude !== undefined && isAvailable(conclude)
}

/** The probe's screen, from where its buttons ask for the lesson's note. */
async function onTheProbe(): Promise<void> {
  location.hash = '#/sonda'
  await expect.element(page.getByRole('heading', { level: 1, name: 'Sonda' })).toBeVisible()
}

/** The lesson's text in the notes' editor, titled by its file as any note (no module types it). */
const editor = () => page.getByRole('textbox', { name: 'Texto da nota 01-a' })

describe('a lesson’s note, since the Cursos area went', () => {
  it('opens in the notes when asked for as any note: no area keeps courses/', async () => {
    await mount()
    await onTheProbe()
    await userEvent.click(page.getByRole('button', { name: 'Abrir a aula', exact: true }))
    await expect.element(editor()).toBeVisible()
    expect(location.hash).toBe(LESSON_NOTE)
  })

  it('opens in the notes’ editor when asked for there, from the pane or the focused pane', async () => {
    await mount()
    await onTheProbe()
    await userEvent.click(page.getByRole('button', { name: 'Abrir a aula no editor' }))
    await expect.element(editor()).toBeVisible()
    expect(location.hash).toBe(LESSON_NOTE)
    go({ name: 'note', path: 'courses/Python/01-a.md', edit: true })
    await expect.element(editor()).toBeVisible()
    expect(location.hash).toBe(LESSON_NOTE)
  })

  it('offers "Concluir aula" on it, records it once, and no more once it is done', async () => {
    const fs = await mount()
    location.hash = LESSON_NOTE
    await expect.element(editor()).toBeVisible()
    await expect.poll(concludeOffered, { timeout: 10_000 }).toBe(true)
    const conclude = getCommands().find(({ id }) => id === 'courses.conclude')
    await conclude?.run()
    await expect.element(page.getByText('Aula “Variáveis” concluída.')).toBeVisible()
    const done = async () =>
      (await readEvents(fs)).events.filter((event) => event.type === 'lesson-done')
    await expect.poll(async () => (await done()).length).toBe(1)
    expect(await done()).toEqual([expect.objectContaining({ lesson: 'l-a', course: 'c-py' })])
    await expect.poll(concludeOffered, { timeout: 10_000 }).toBe(false)
  })

  it('does not offer "Concluir aula" on a note outside courses/', async () => {
    await mount()
    await onTheProbe()
    expect(concludeOffered()).toBe(false)
  })
})
