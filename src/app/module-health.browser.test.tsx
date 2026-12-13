import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession, type Session } from '@/session'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { DOMAIN_CONTRIBUTIONS } from '@/vault/contrib/list'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'
import { probeContribution } from './testing/probe-contribution'
import { createProbeModule } from './testing/probe-module'

// Saúde dos dados in the real app, with the probe ("sonda") installed: its domain part reports a
// kind of finding of its own and its definition gives that kind its words. The screen lists it
// after the core's kinds and the three the app's modules report (Problemas, Roadmaps, Leituras),
// each section in its module's words, and the probe's finding opens the probe's item.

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

async function mount(): Promise<Session> {
  stop = startModules([...APP_MODULES, createProbeModule()])
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  const session = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) =>
      createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache(), {
        contributions: [...DOMAIN_CONTRIBUTIONS, probeContribution],
      }),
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
  return session
}

const card = (id: string, back = 'V') => `\`\`\`card\nid: ${id}\nfront: F\nback: ${back}\n\`\`\`\n`

/** One finding of every kind: the core's five, the three of the app's modules, the probe's. */
const VAULT: Record<string, string> = {
  'notes/A.md': 'Primeira linha\n\nver [[B]] e [[Sumida]]\n',
  'notes/B.md': 'Ligada.\n',
  'notes/Solta.md': 'Ninguém me liga.\n',
  'notes/Cartões.md': `[[B]]\n\n${card('c1')}\n\`\`\`card\nid: c2\nfront: F\n\`\`\`\n`,
  'notes/Cópia.md': `[[B]]\n\n${card('c1')}`,
  'notes/Vazia.md': '',
  'problems/two-sum/problem.md':
    '---\ntype: problem\ntitle: Two sum\ndifficulty: impossível\n---\n',
  'tracks/Python.md': '---\ntype: track\ntitle: Python\n---\n- [[B]]\n- [[Inexistente]]\n',
  'reading/Ruim.md': '---\ntype: reading\ntitle: "Ruim"\nurl: "javascript:alert(1)"\n---\n',
  // The probe's own notes: one with something to say, one that is no loose note though it has no
  // link (the probe keeps sonda/).
  'sonda/Aviso-1.md': 'Texto.\n',
  'sonda/Outra.md': 'Texto.\n',
}

const groupKinds = () =>
  [...document.querySelectorAll<HTMLElement>('.hl-group')].map((group) => group.dataset['kind'])

describe('Saúde dos dados with a module’s kind of finding', () => {
  it('lists it after the core’s and the three of the app’s modules, in its module’s words', async () => {
    const session = await mount()
    const fs = session.vaultFs()
    for (const [path, content] of Object.entries(VAULT)) await fs?.write(path, content)
    location.hash = '#/saude'
    await expect
      .element(page.getByRole('heading', { level: 1, name: 'Saúde dos dados' }))
      .toBeVisible()
    await expect
      .poll(groupKinds, { timeout: 10_000 })
      .toEqual([
        'broken-link',
        'orphan',
        'broken-card',
        'duplicate-card',
        'empty-file',
        'problem',
        'track-item',
        'reading',
        'sonda-aviso',
      ])
    const headings = [...document.querySelectorAll('.hl h2')]
    expect(headings.slice(5).map((heading) => heading.textContent)).toEqual([
      'Problemas com erro1',
      'Itens de roadmap sem destino1',
      'Leituras com problema1',
      'Avisos da sonda1',
    ])
    // The orphans are the core's: sonda/Outra.md, with no link, is the probe's.
    await expect
      .element(page.getByRole('region', { name: /^Notas soltas/ }))
      .not.toMatchTextContent(/Outra/u)
    await expect
      .element(page.getByRole('region', { name: /^Problemas com erro/ }))
      .toMatchTextContent(/a dificuldade não é easy, medium ou hard/u)
    await expect
      .element(page.getByRole('region', { name: /^Itens de roadmap sem destino/ }))
      .toMatchTextContent(/Procura “Inexistente”/u)
    await expect
      .element(page.getByRole('region', { name: /^Leituras com problema/ }))
      .toMatchTextContent(/o link não é http nem https e foi ignorado/u)
    const probe = page.getByRole('region', { name: /^Avisos da sonda/ })
    await expect.element(probe).toHaveAccessibleDescription('Notas da sonda que pedem atenção.')
    await expect.element(probe.getByText('Motivo: pede atenção')).toBeVisible()
    await expect.element(page.getByText(/^9 coisas para arrumar: /u)).toBeVisible()

    // The probe's finding opens the thing at its path, as the module keeping sonda/ shows it.
    const open = probe.getByRole('link', { name: 'Aviso-1' })
    await expect.element(open).toHaveAttribute('href', '#/sonda/item/Aviso-1')
    await open.click()
    await expect.poll(() => location.hash).toBe('#/sonda/item/Aviso-1')
    await expect.element(page.getByRole('heading', { level: 1, name: 'Sonda' })).toBeVisible()
  })
})
