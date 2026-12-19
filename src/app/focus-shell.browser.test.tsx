import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands, isAvailable, type Command } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { Platform } from '@/platform/types'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache, loadFocusSession } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// What the shell shows of the focus timer outside a screen, fixed from the app before the timer
// became a module (T38): its segment at the start of the top bar's modules, its three commands in
// the palette (offered by the session's state, once the timer's code arrives), and a session
// started from the palette on what the focused pane shows, paused, resumed and ended.

let root: Root | undefined

beforeEach(async () => {
  await page.viewport(1440, 900)
  location.hash = '#/'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

async function mount(): Promise<{ platform: Platform; vaultId: () => string }> {
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  let vaultId: string | null = null
  const session = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => {
      vaultId = vault.info.vaultId
      return createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache())
    },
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
  await fs.write('notes/Uma nota.md', 'Uma nota para estudar.\n')
  return {
    platform,
    vaultId: () => {
      if (vaultId === null) throw new Error('no index made')
      return vaultId
    },
  }
}

/** The focus commands registered now, in order: id, title, group, and whether the palette offers it. */
const focusCommands = () =>
  getCommands()
    .filter((command) => command.id.startsWith('focus.'))
    .map((command) => [command.id, command.title, command.group, isAvailable(command)])

function command(id: string): Command {
  const found = getCommands().find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no command ${id}`)
  return found
}

/** With no session: only Iniciar is offered. */
const IDLE = [
  ['focus.start', 'Iniciar foco', 'Foco', true],
  ['focus.toggle', 'Pausar foco', 'Foco', false],
  ['focus.stop', 'Encerrar foco', 'Foco', false],
]

const trigger = () => document.querySelector('.app-topbar-end .focus-trigger')

describe('the shell around the focus timer, as before it became a module', () => {
  it('draws its segment in the top bar, first of the modules’ segments, once its code arrives', async () => {
    await mount()
    await expect.poll(() => trigger()?.getAttribute('aria-label')).toBe('Foco: iniciar uma sessão')
    const segment = trigger()?.closest('.app-topbar-end > *')
    expect(segment?.className).toBe('app-module app-module-focus')
    // Right after the app's own notices and Enxuto, before any module's segment, Configurações
    // and the phone's buttons.
    expect(segment?.previousElementSibling?.className).toBe(
      'app-module app-module-slim app-desktop-only',
    )
    expect(segment?.previousElementSibling?.previousElementSibling?.className).toBe('app-notices')
    expect(segment?.nextElementSibling?.className).toBe(
      'ui-icon-button app-settings-link app-desktop-only',
    )
  })

  it('offers its commands by the session’s state and starts a session on the focused note', async () => {
    const { platform, vaultId } = await mount()
    location.hash = '#/notes/notes/Uma%20nota.md'
    await expect.element(page.getByRole('heading', { level: 1, name: 'Uma nota' })).toBeVisible()

    await expect.poll(focusCommands).toEqual(IDLE)

    await command('focus.start').run()
    await expect.element(page.getByText('Sessão de foco de 25 min iniciada.')).toBeVisible()
    const started = await loadFocusSession(platform.local, vaultId())
    expect(started?.plannedMs).toBe(25 * 60_000)
    expect(started?.subject).toEqual({ kind: 'note', path: 'notes/Uma nota.md' })
    await expect.poll(focusCommands).toEqual([
      ['focus.start', 'Iniciar foco', 'Foco', false],
      ['focus.toggle', 'Pausar foco', 'Foco', true],
      ['focus.stop', 'Encerrar foco', 'Foco', true],
    ])
    await expect.poll(() => trigger()?.getAttribute('aria-label')).toMatch(/^Foco: faltam /u)

    await command('focus.toggle').run()
    await expect.poll(focusCommands).toEqual([
      ['focus.start', 'Iniciar foco', 'Foco', false],
      ['focus.toggle', 'Retomar foco', 'Foco', true],
      ['focus.stop', 'Encerrar foco', 'Foco', true],
    ])
    await expect.poll(() => trigger()?.getAttribute('aria-label')).toMatch(/^Foco pausado: /u)

    await command('focus.toggle').run()
    await expect.poll(() => command('focus.toggle').title).toBe('Pausar foco')

    // Ended before a minute: nothing is recorded, the session is forgotten, Iniciar is back.
    await command('focus.stop').run()
    await expect
      .element(
        page.getByText('Sessão de foco com menos de 1 min: descartada, nada foi registrado.'),
      )
      .toBeVisible()
    expect(await loadFocusSession(platform.local, vaultId())).toBeNull()
    await expect.poll(focusCommands).toEqual(IDLE)
    await expect.poll(() => trigger()?.getAttribute('aria-label')).toBe('Foco: iniciar uma sessão')
  })

  it('starts a session about nothing where the focused pane shows no subject', async () => {
    const { platform, vaultId } = await mount()
    await expect.poll(focusCommands).toEqual(IDLE)
    await command('focus.start').run()
    await expect.element(page.getByText('Sessão de foco de 25 min iniciada.')).toBeVisible()
    const started = await loadFocusSession(platform.local, vaultId())
    expect(started).not.toBeNull()
    expect(started?.subject).toBeUndefined()
    await command('focus.stop').run()
    await expect.poll(focusCommands).toEqual(IDLE)
  })
})
