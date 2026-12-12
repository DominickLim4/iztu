import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { Platform } from '@/platform/types'
import { createSession, type Session } from '@/session'
import { createIndex, createMemoryIndexCache, createVault, type VaultIndexHandle } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { createSidebarState } from './shell/sidebar-state'
import { FIRST_STEPS_KEY } from './start/FirstSteps'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// Início reads several things once it is drawn (the files and tasks for the greeting, the reviews,
// the notes, the activity of the retention line, whether the first steps are wanted). Nothing that
// is already on the screen moves when they arrive: a click aimed at "Escreva sua primeira nota" or
// at "Para hoje" lands where the person saw it. (The CI's Firefox, at 1280×720: the first steps
// and the retention line came in a second after the greeting, and pushed everything down.)

let root: Root | undefined
let session: Session | undefined

beforeEach(async () => {
  await page.viewport(1280, 720)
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

/**
 * The index answers each kind of question after its own delay, as the worker does: Início's
 * readings arrive one by one, in separate tasks, after the first paint.
 */
const DELAYS: Record<string, number> = {
  tree: 120,
  noteList: 160,
  tasks: 200,
  reviewQueue: 260,
  decks: 300,
  activity: 340,
}

function slowIndex(index: VaultIndexHandle): VaultIndexHandle {
  return new Proxy(index, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver)
      if (typeof value !== 'function' || typeof key !== 'string') return value
      const method = value as (...a: unknown[]) => unknown
      if (key === 'subscribe' || key === 'dispose' || key === 'status') return method.bind(target)
      const delay = DELAYS[key] ?? 80
      return (...args: unknown[]) => {
        const answer = method.apply(target, args)
        if (!(answer instanceof Promise)) return answer
        return answer.then(
          (result: unknown) =>
            new Promise((resolve) => {
              setTimeout(() => {
                resolve(result)
              }, delay)
            }),
        )
      }
    },
  })
}

function render(platform: Platform): void {
  const opened = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) =>
      slowIndex(createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache())),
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
  void opened.open().then(() => {
    root?.render(
      <App
        platform={platform}
        session={opened}
        theme={theme}
        sidebar={createSidebarState(platform.local, false)}
        apple={false}
      />,
    )
  })
}

/** The parts of Início a person aims at, each found as it is drawn. */
const PARTS: Record<string, () => Element | null | undefined> = {
  date: () => document.querySelector('.home-date'),
  'first steps': () => document.querySelector('.first-steps'),
  'retention line': () => document.querySelector('.home-study'),
  'Para hoje': () => document.querySelector('.home-today'),
  Continuar: () => document.querySelector('.home-continue'),
  'Fechar o dia': () => document.querySelector('.home-close'),
  'Organizar Início': () => document.querySelector('.home-foot'),
}

/** Where an element sits in the layout (offsets: the entrance's transforms do not count). */
function layoutTop(element: Element): number {
  let top = 0
  let at: HTMLElement | null = element as HTMLElement
  while (at !== null) {
    top += at.offsetTop
    at = at.offsetParent as HTMLElement | null
  }
  return top
}

/**
 * Each part's top, read at every frame and after every change to the DOM (a change left in place
 * when a task ends can be painted, frame or not), from the first time Início is drawn.
 */
function watchParts(): { stop: () => Record<string, number[]> } {
  const tops: Record<string, number[]> = Object.fromEntries(
    Object.keys(PARTS).map((name) => [name, []]),
  )
  let running = true
  const read = () => {
    if (document.querySelector('.home h1') === null) return
    for (const [name, find] of Object.entries(PARTS)) {
      const element = find()
      // Not on the screen (not drawn yet, or out of sight): nothing to aim at.
      if (element === null || element === undefined || element.getClientRects().length === 0) {
        continue
      }
      const seen = tops[name] ?? []
      const top = layoutTop(element)
      if (seen.at(-1) !== top) seen.push(top)
      tops[name] = seen
    }
  }
  const frame = () => {
    if (!running) return
    read()
    requestAnimationFrame(frame)
  }
  const changes = new MutationObserver(read)
  changes.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  })
  requestAnimationFrame(frame)
  return {
    stop: () => {
      running = false
      changes.disconnect()
      return tops
    },
  }
}

/** The parts drawn in more than one place, with each place in order. */
function moved(tops: Record<string, number[]>): string[] {
  return Object.entries(tops)
    .filter(([, seen]) => seen.length > 1)
    .map(([name, seen]) => `${name}: ${seen.join(' → ')}`)
}

/** Every reading of Início has answered: nothing says it is reading, and the late parts are in. */
async function readingsDone(): Promise<void> {
  await expect
    .poll(
      () =>
        document.querySelector('.first-steps') !== null &&
        document.querySelector('.home-study') !== null &&
        document.querySelector('.home [role="status"]') === null,
      { timeout: 5000 },
    )
    .toBe(true)
  // Longer than the slowest answer, in case something else was still on its way.
  await new Promise((resolve) => setTimeout(resolve, 500))
}

describe('Início, while it reads the vault', () => {
  it('moves nothing already drawn, in a vault just created', async () => {
    const platform = createMemoryPlatform()
    await platform.local.set(GUIDES_KEY, 'off')
    render(platform)
    await userEvent.click(page.getByRole('button', { name: 'Começar' }))
    const watch = watchParts()
    await readingsDone()
    const tops = watch.stop()

    expect(moved(tops)).toEqual([])
    expect(document.querySelector('.home h1')?.textContent).toMatch(/Ainda não há nada guardado/u)
  })

  it('moves nothing already drawn, in a vault with notes and tasks', async () => {
    const platform = createMemoryPlatform()
    await platform.local.set(GUIDES_KEY, 'off')
    // Created on this device a while ago: the first steps are still wanted.
    await platform.local.set(FIRST_STEPS_KEY, 'pending')
    const fs = await platform.restoreVault()
    if (fs === null) throw new Error('no vault storage')
    await createVault(fs)
    for (let n = 1; n <= 6; n++) {
      await fs.write(
        `notes/Nota ${String(n)}.md`,
        `# Nota ${String(n)}\n\n- [ ] tarefa ${String(n)}\n`,
      )
    }
    const watch = watchParts()
    render(platform)
    await readingsDone()
    const tops = watch.stop()

    expect(moved(tops)).toEqual([])
    expect(document.querySelectorAll('.home-recent-item')).toHaveLength(4)
  })
})
