import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { REVIEW_MIX_KEY } from './device-store'
import { GUIDES_KEY } from './guides/guides'
import { routeHref } from './router'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// The activities of Cursos outside its own screen, drawn by whoever provides them for the whole
// app: a quiz in an ordinary note, answered there, and a quiz of a lesson already done, answered
// as loose practice in Revisão. Each answer reaches the event log as the quiz's `activity` event.

let root: Root | undefined

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

const DEVICE = 'web-aaaaaaaaaaaa'

const quiz = (id: string, question: string) =>
  [
    '```quiz',
    `id: ${id}`,
    `question: ${question}`,
    'options: ["Só de vértices", "Vértices e arestas"]',
    'answer: 1',
    '```',
    '',
  ].join('\n')

async function writeVault(fs: VaultFS): Promise<void> {
  await fs.write('notes/Grafos.md', `# Grafos\n\nUma nota solta.\n\n${quiz('q-note', 'Na nota?')}`)
  await fs.write(
    'notes/Cartões.md',
    '# Cartões\n\n```card\nid: c-1\nfront: "Frente um"\nback: Verso\n```\n',
  )
  await fs.write(
    'courses/grafos/course.md',
    '---\ntype: course\nid: c-grafos\ntitle: "Grafos"\n---\n- [[00-intro|Introdução]]\n',
  )
  await fs.write(
    'courses/grafos/00-intro.md',
    `---\ntype: lesson\nid: l-00\ncourse: c-grafos\ntitle: "Introdução"\n---\nUm grafo.\n\n${quiz('q-intro', 'Na aula?')}`,
  )
  const at = new Date(Date.now() - 86_400_000).toISOString()
  const done = {
    v: 1,
    id: '01JC0000000000000000000000',
    at,
    device: DEVICE,
    type: 'lesson-done',
    lesson: 'l-00',
    course: 'c-grafos',
  }
  await fs.write(`.studydom/log/${DEVICE}/${at.slice(0, 7)}.jsonl`, `${JSON.stringify(done)}\n`)
}

async function mount(): Promise<VaultFS> {
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  await platform.local.set(REVIEW_MIX_KEY, true)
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
  await writeVault(fs)
  return fs
}

/** The quizzes answered so far, by the `activity` events of every device's log. */
async function answered(fs: VaultFS): Promise<string[]> {
  const entries = await fs.list('.studydom/log', { recursive: true })
  const found: string[] = []
  for (const entry of entries) {
    if (entry.kind !== 'file' || !entry.path.endsWith('.jsonl')) continue
    const { text } = await fs.readText(entry.path)
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue
      const event = JSON.parse(line) as { type: string; activity?: string }
      if (event.type === 'activity' && event.activity !== undefined) found.push(event.activity)
    }
  }
  return found.sort()
}

describe('the activities of Cursos outside its screen', () => {
  it('answers a quiz in a note and a lesson’s quiz as loose practice in Revisão', async () => {
    const fs = await mount()

    // ---- in an ordinary note ------------------------------------------------------------------
    location.hash = routeHref({ name: 'note', path: 'notes/Grafos.md' })
    const inNote = page.getByRole('region', { name: 'Na nota?' })
    await expect.element(inNote).toBeVisible()
    await userEvent.click(inNote.getByRole('radio', { name: 'Vértices e arestas' }))
    await userEvent.click(inNote.getByRole('button', { name: 'Verificar' }))
    await expect.element(inNote.getByText('Certo.')).toBeVisible()
    await expect.poll(() => answered(fs), { timeout: 5000 }).toEqual(['q-note'])

    // ---- loose practice in Revisão, after the one card -----------------------------------------
    location.hash = routeHref({ name: 'review', start: false })
    await userEvent.click(page.getByRole('button', { name: 'Começar revisão' }))
    const session = page.getByRole('region', { name: 'Sessão de revisão' })
    await expect.element(session.getByText('Frente um')).toBeVisible()
    await userEvent.keyboard(' ')
    await userEvent.keyboard('4')
    const practice = session.getByRole('region', { name: 'Na aula?' })
    await expect.element(practice).toBeVisible()
    await expect.element(session).toMatchTextContent('Prática solta · de Introdução, Grafos')
    await userEvent.click(practice.getByRole('radio', { name: 'Vértices e arestas' }))
    await userEvent.click(practice.getByRole('button', { name: 'Verificar' }))
    await expect.element(practice.getByText('Certo.')).toBeVisible()
    await expect.poll(() => answered(fs), { timeout: 5000 }).toEqual(['q-intro', 'q-note'])
  })
})
