import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getCommands } from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { navigate } from './router'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// What the shell shows of the music player outside its own screen, fixed from the app before the
// player became a module (T33): the top bar's end, where the dock sits in the window, Configurações
// › Música, and the player's commands. The player is turned on as a person does, by its switch, so
// these tests do not depend on how the app hands the player its state.
//
// The providers are never reached: a policy on this test page refuses every frame.

let root: Root | undefined
let policy: HTMLMetaElement | undefined

beforeAll(() => {
  policy = document.createElement('meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content = "frame-src 'none'"
  document.head.append(policy)
})

afterAll(() => {
  policy?.remove()
})

beforeEach(async () => {
  await page.viewport(1440, 900)
  location.hash = '#/'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

async function mount() {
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
  const sidebar = createSidebarState(platform.local, false)
  const container = document.createElement('div')
  container.id = 'root'
  document.body.append(container)
  root = createRoot(container)
  await session.open()
  root.render(
    <App platform={platform} session={session} theme={theme} sidebar={sidebar} apple={false} />,
  )
  await userEvent.click(page.getByRole('button', { name: 'Começar' }))
  await expect.element(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
}

/** Each child of the element, by its classes (or its tag, without any). */
function childrenOf(selector: string): string[] {
  const element = document.querySelector(selector)
  if (element === null) throw new Error(`no ${selector}`)
  return [...element.children].map((child) =>
    child.className === '' ? child.tagName.toLowerCase() : child.className,
  )
}

async function openMusicSettings() {
  navigate({ name: 'settings', section: 'musica' })
  await expect.element(page.getByRole('heading', { level: 1, name: 'Música' })).toBeVisible()
}

async function turnOn() {
  await openMusicSettings()
  const toggle = page.getByRole('switch', { name: /Ligar o player/ })
  await userEvent.click(toggle)
  await expect.element(toggle).toHaveAttribute('aria-checked', 'true')
}

async function addAndPlay() {
  await userEvent.click(page.getByRole('button', { name: 'Adicionar por link…' }))
  await userEvent.fill(
    page.getByRole('textbox', { name: 'Link' }),
    'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
  )
  await userEvent.fill(page.getByRole('textbox', { name: 'Nome' }), 'Foco')
  await userEvent.click(page.getByRole('button', { name: 'Salvar', exact: true }))
  await userEvent.click(page.getByRole('button', { name: 'Tocar Foco' }))
  await expect.element(page.getByRole('region', { name: 'Foco' })).toBeVisible()
}

const TOP_BAR_END_OFF = [
  'app-notices',
  'app-module app-module-focus',
  'ui-icon-button app-slim-toggle app-desktop-only',
  'ui-icon-button app-settings-link app-desktop-only',
  'app-phone-only',
  'app-phone-only',
  'ui-icon-button app-phone-only',
]

const musicCommands = () =>
  getCommands()
    .filter((command) => command.id.startsWith('music.'))
    .map((command) => [
      command.id.replace(/^music\.play\..+$/u, 'music.play.<item>'),
      command.title,
      command.group,
    ])

// The two run in this order: the first sees the player as a device that never turned it on; the
// second turns it on.
describe('the shell around the music player, as before it became a module', () => {
  it('with the player off: nothing in the top bar nor a dock, Configurações › Música as it was, one command', async () => {
    await mount()
    await expect.poll(() => childrenOf('.app-topbar-end')).toEqual(TOP_BAR_END_OFF)
    expect(document.getElementById('music-dock')).toBeNull()
    await expect
      .poll(musicCommands)
      .toEqual([['music.setup', 'Ligar o player de música…', 'Música']])

    await openMusicSettings()
    expect(
      [...document.querySelectorAll('.settings-tab')].map((tab) => [
        tab.textContent,
        tab.getAttribute('data-tour'),
        tab.getAttribute('href'),
      ]),
    ).toEqual([
      ['Aparência', 'settings-tab-aparencia', '#/configuracoes/aparencia'],
      ['Acessibilidade', 'settings-tab-acessibilidade', '#/configuracoes/acessibilidade'],
      ['Revisão', 'settings-tab-revisao', '#/configuracoes/revisao'],
      ['Música', 'settings-tab-musica', '#/configuracoes/musica'],
      ['Dados', 'settings-tab-dados', '#/configuracoes/dados'],
      ['Plugins', 'settings-tab-plugins', '#/configuracoes/plugins'],
      ['Sobre', 'settings-tab-sobre', '#/configuracoes/sobre'],
    ])
    expect(document.querySelector('.settings-tab[aria-current="page"]')?.textContent).toBe('Música')
    expect(document.querySelector('.settings-lead')?.textContent).toBe(
      'Um player do Spotify ou do YouTube dentro do app. Desligado até você ligar, em cada aparelho.',
    )
    const rows = () =>
      [...document.querySelectorAll('.settings-row .settings-label')].map((label) => [
        label.querySelector('h2')?.textContent,
        label.querySelector('p')?.textContent,
      ])
    await expect.poll(rows).toEqual([
      ['Player de música', 'Ligado ou desligado só neste aparelho.'],
      ['Minhas músicas', 'Guardado com seus dados: vai junto para os outros aparelhos.'],
      [
        'Contas',
        'Spotify ou YouTube vinculados para escolher das suas playlists. O vínculo fica só neste aparelho, nunca junto com seus dados.',
      ],
    ])
    await expect
      .element(page.getByRole('switch', { name: /Ligar o player/ }))
      .toHaveAttribute('aria-checked', 'false')
  })

  it('turned on: its segment after Foco in the top bar, its dock after the sheet, its commands', async () => {
    await mount()
    const off = childrenOf('.app-shell')

    await turnOn()
    await expect
      .poll(() => childrenOf('.app-topbar-end'))
      .toEqual([
        'app-notices',
        'app-module app-module-focus',
        'music-module app-module app-module-music',
        'ui-icon-button app-slim-toggle app-desktop-only',
        'ui-icon-button app-settings-link app-desktop-only',
        'app-phone-only',
        'app-phone-only',
        'ui-icon-button app-phone-only',
      ])
    const trigger = page.getByRole('button', { name: 'Abrir o player de música' })
    await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect.element(trigger).toHaveAttribute('aria-controls', 'music-dock')

    await addAndPlay()
    expect(childrenOf('.app-shell')).toEqual([
      ...off.slice(0, off.indexOf('app-sheet') + 1),
      'music-dock',
      ...off.slice(off.indexOf('app-sheet') + 1),
    ])
    const dock = document.getElementById('music-dock')
    expect(dock?.parentElement?.classList.contains('app-shell')).toBe(true)
    expect(dock?.dataset['state']).toBe('open')
    await expect.poll(musicCommands).toEqual([
      ['music.open', 'Abrir o player de música', 'Música'],
      ['music.hide', 'Esconder o player de música', 'Música'],
      ['music.close', 'Fechar o player de música', 'Música'],
      ['music.add', 'Adicionar música por link…', 'Música'],
      ['music.toggle', 'Continuar a música', 'Música'],
      ['music.play.<item>', 'Tocar Foco', 'Música'],
    ])
  })
})
