import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands, go, isAvailable } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { startModules } from './modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { createSidebarState } from './shell/sidebar-state'
import { createProbeModule } from './testing/probe-module'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// A module asks for a note in the notes' editor (`edit`) in the real app: a lesson's note, which
// asked for as any note is read on its course's screen, stays in the editor.

const LESSON_NOTE = '#/notes/courses/Python/01-a.md'
const LESSON_READ = '#/courses/Python/01-a'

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

async function mount(): Promise<void> {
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
}

/**
 * The probe's screen, once the app knows the lesson as one: "Concluir aula" is offered on it. (A
 * note of courses/ asked for before that opens as a note and, having its tab, stays one.)
 */
async function onTheProbe(): Promise<void> {
  location.hash = LESSON_READ
  await expect.element(page.getByText('Um nome para um valor.')).toBeVisible()
  await expect
    .poll(
      () => {
        const conclude = getCommands().find(({ id }) => id === 'courses.conclude')
        return conclude !== undefined && isAvailable(conclude)
      },
      { timeout: 10_000 },
    )
    .toBe(true)
  location.hash = '#/sonda'
  await expect.element(page.getByRole('heading', { level: 1, name: 'Sonda' })).toBeVisible()
}

/** The lesson's text in the notes' editor. */
const editor = () => page.getByRole('textbox', { name: /Variáveis/ })

describe('a lesson’s note asked for by a module', () => {
  it('is read on its course’s screen when asked for as any note', async () => {
    await mount()
    await onTheProbe()
    await userEvent.click(page.getByRole('button', { name: 'Abrir a aula', exact: true }))
    await expect.poll(() => location.hash, { timeout: 10_000 }).toBe(LESSON_READ)
    await expect.element(page.getByText('Um nome para um valor.')).toBeVisible()
  })

  it('stays in the notes’ editor when asked for there, from the module’s pane', async () => {
    await mount()
    await onTheProbe()
    await userEvent.click(page.getByRole('button', { name: 'Abrir a aula no editor' }))
    await expect.element(editor()).toBeVisible()
    expect(location.hash).toBe(LESSON_NOTE)
    // Still there once the note has its tab and the request is over.
    await expect.element(page.getByRole('tab', { name: /Variáveis/ })).toBeVisible()
    expect(location.hash).toBe(LESSON_NOTE)
  })

  it('stays in the notes’ editor when asked for there, in the focused pane', async () => {
    await mount()
    await onTheProbe()
    go({ name: 'note', path: 'courses/Python/01-a.md', edit: true })
    await expect.element(editor()).toBeVisible()
    expect(location.hash).toBe(LESSON_NOTE)
  })
})
