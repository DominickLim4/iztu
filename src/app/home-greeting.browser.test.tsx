import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession, type Session } from '@/session'
import { SETTINGS_PATH, createIndex, createMemoryIndexCache, createVault } from '@/vault'
import { App } from './App'
import { APP_MODULES, startModules } from './modules'
import { createProbeModule } from './testing/probe-module'
import { GUIDES_KEY } from './guides/guides'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// Início's greeting in the real app: the one fact under "Bom dia." says what waits today, from the
// tasks written in the notes and the reviews of today's queue, each left out while its area is
// hidden from the navigation. Fixed here by what a person reads, whoever counts each part.

let root: Root | undefined
let session: Session | undefined
let stopModules: (() => void) | undefined

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
})

/** Takes the app away, with its session: each greeting is read in an app of its own. */
function close(): void {
  root?.unmount()
  root = undefined
  session?.dispose()
  session = undefined
  document.body.replaceChildren()
}

afterEach(() => {
  close()
  stopModules?.()
  stopModules = undefined
  delete document.documentElement.dataset['motion']
})

/** A local date `days` from today, 'AAAA-MM-DD'. */
function day(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const card = (id: string) => ['```card', `id: ${id}`, 'front: Pergunta', 'back: Resposta', '```']

/** Opens the app on a vault holding `files` (path → text) and shows Início's greeting. */
async function greeting(files: Record<string, string>, settings?: unknown): Promise<string> {
  close()
  location.hash = '#/'
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault storage')
  await createVault(fs)
  for (const [path, text] of Object.entries(files)) await fs.write(path, text)
  if (settings !== undefined) await fs.write(SETTINGS_PATH, JSON.stringify(settings))
  const opened = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  session = opened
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
  await opened.open()
  root.render(
    <App
      platform={platform}
      session={opened}
      theme={theme}
      sidebar={createSidebarState(platform.local, false)}
      apple={false}
    />,
  )
  // The fact comes once every part of it was read; the salutation alone before.
  await expect
    .poll(() => document.querySelector('.home h1')?.textContent ?? '', { timeout: 8000 })
    .toMatch(/^(Bom dia|Boa tarde|Boa noite)\. \S/u)
  const text = document.querySelector('.home h1')?.textContent ?? ''
  return text.replace(/^(Bom dia|Boa tarde|Boa noite)\. /u, '').replaceAll('\u00a0', ' ')
}

const hidden = (...areas: string[]) => ({
  navigation: { items: areas.map((area) => ({ area, hidden: true })) },
})

/** A note with tasks: `today` due today, `late` overdue, `later` due in two days, `open` undated. */
function tasks(counts: {
  today?: number
  late?: number
  later?: number
  open?: number
  done?: number
}) {
  const lines = ['# Tarefas', '']
  for (let n = 0; n < (counts.today ?? 0); n++)
    lines.push(`- [ ] hoje ${String(n)} @due(${day(0)})`)
  for (let n = 0; n < (counts.late ?? 0); n++)
    lines.push(`- [ ] antes ${String(n)} @due(${day(-3)})`)
  for (let n = 0; n < (counts.later ?? 0); n++)
    lines.push(`- [ ] depois ${String(n)} @due(${day(2)})`)
  for (let n = 0; n < (counts.open ?? 0); n++) lines.push(`- [ ] sem data ${String(n)}`)
  for (let n = 0; n < (counts.done ?? 0); n++) lines.push(`- [x] feita ${String(n)}`)
  return `${lines.join('\n')}\n`
}

/** A note with `count` new cards: each a review of today. */
function cards(count: number): string {
  const lines = ['# Cartões', '']
  for (let n = 0; n < count; n++) lines.push(...card(`c-${String(n)}`), '')
  return `${lines.join('\n')}\n`
}

describe('Início’s greeting', () => {
  it('says nothing is kept yet in an empty vault', async () => {
    expect(await greeting({})).toBe('Ainda não há nada guardado aqui.')
  })

  it('says no note has a task, with nothing to review', async () => {
    expect(await greeting({ 'notes/A.md': '# A\n\ntexto\n' })).toBe(
      'Nenhuma tarefa escrita nas notas ainda.',
    )
  })

  it('counts the tasks of today and the late ones, then the reviews', async () => {
    expect(
      await greeting({ 'notes/T.md': tasks({ today: 2, late: 1 }), 'notes/C.md': cards(3) }),
    ).toBe('3 tarefas para hoje, 1 atrasada, e 3 revisões.')
    expect(await greeting({ 'notes/T.md': tasks({ today: 1 }), 'notes/C.md': cards(1) })).toBe(
      '1 tarefa para hoje e 1 revisão.',
    )
  })

  it('counts the tasks of today alone when nothing is to be reviewed', async () => {
    expect(await greeting({ 'notes/T.md': tasks({ today: 2, late: 2 }) })).toBe(
      '4 tarefas para hoje, 2 atrasadas.',
    )
    expect(await greeting({ 'notes/T.md': tasks({ today: 1, later: 1 }) })).toBe(
      '1 tarefa para hoje.',
    )
  })

  it('says the reviews alone when no task is for today', async () => {
    expect(await greeting({ 'notes/T.md': tasks({ later: 1 }), 'notes/C.md': cards(2) })).toBe(
      '2 revisões para hoje.',
    )
  })

  it('says what the tasks are when nothing waits today', async () => {
    expect(await greeting({ 'notes/T.md': tasks({ done: 2 }) })).toBe(
      'Todas as tarefas das notas estão concluídas.',
    )
    expect(await greeting({ 'notes/T.md': tasks({ later: 1, open: 1 }) })).toMatch(
      /^Nada vence hoje; a próxima tarefa vence (amanhã|em .+)\.$/u,
    )
    expect(await greeting({ 'notes/T.md': tasks({ open: 2 }) })).toBe(
      'Nada vence hoje; 2 tarefas sem data nas notas.',
    )
  })

  it('leaves the tasks out while Tarefas is hidden', async () => {
    const files = { 'notes/T.md': tasks({ today: 2 }), 'notes/C.md': cards(2) }
    expect(await greeting(files, hidden('tasks'))).toBe('2 revisões para hoje.')
    expect(await greeting({ 'notes/T.md': tasks({ today: 2 }) }, hidden('tasks'))).toBe(
      'Nada vence hoje.',
    )
  })

  it('leaves the reviews out while Revisão is hidden', async () => {
    const files = { 'notes/T.md': tasks({ today: 2 }), 'notes/C.md': cards(2) }
    expect(await greeting(files, hidden('review'))).toBe('2 tarefas para hoje.')
    expect(await greeting({ 'notes/C.md': cards(2) }, hidden('review'))).toBe(
      'Nenhuma tarefa escrita nas notas ainda.',
    )
  })

  it('says nothing waits while both are hidden', async () => {
    const files = { 'notes/T.md': tasks({ today: 2 }), 'notes/C.md': cards(2) }
    expect(await greeting(files, hidden('tasks', 'review'))).toBe('Nada vence hoje.')
  })

  it('joins the part of any module, at its order, and leaves out one that cannot be read', async () => {
    stopModules = startModules([...APP_MODULES, createProbeModule({ greeting: true })])
    const files = {
      'notes/T.md': tasks({ today: 1 }),
      'notes/C.md': cards(2),
      'sonda/A.md': '# A\n',
      'sonda/B.md': '# B\n',
    }
    expect(await greeting(files)).toBe('1 tarefa para hoje, 2 revisões e 2 ensaios.')
    expect(await greeting({ 'sonda/A.md': '# A\n' })).toBe('1 ensaio para hoje.')
    expect(await greeting(files, hidden('sonda'))).toBe('1 tarefa para hoje e 2 revisões.')
    stopModules()
    stopModules = startModules([...APP_MODULES, createProbeModule({ greeting: 'fails' })])
    expect(await greeting(files)).toBe('1 tarefa para hoje e 2 revisões.')
  })
})
