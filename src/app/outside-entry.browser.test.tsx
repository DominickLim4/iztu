import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { defineModule, installModules, type EntryProps } from '@/kernel'
import { parseHash, type Route } from './router'
import { OutsideEntry } from './shell/OutsideEntry'
import { buildMenus } from './shell/menubar/menus'
import { NO_MENU_DATA } from './shell/menubar/data'

// The shell draws the way in outside the navigation's groups that the registry has, whichever
// module declares it (peça 5): leading to the module's first place, the page shown while one of the
// module's places is, and an item at the end of Início's menu in the menu bar. Nothing without one.

function ProbeEntry({ href, current }: EntryProps) {
  return (
    <a href={href} aria-current={current ? 'page' : undefined}>
      Entrada da sonda
    </a>
  )
}

const probe = defineModule<string>({
  id: 'sonda-entrada',
  label: 'Sonda de entrada',
  route: {
    location: {
      slug: 'sonda-entrada',
      parse: (path) => path.join('/'),
      format: (location) => ({ path: location === '' ? [] : location.split('/'), query: '' }),
    },
    load: () => Promise.resolve({ Screen: () => null }),
    texts: { loading: 'Carregando…', loadFailed: 'Não carregou.' },
  },
  entry: { Entry: ProbeEntry },
})

let root: Root | undefined
let uninstall: () => void = () => undefined

beforeEach(() => {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  root?.unmount()
  root = undefined
  uninstall()
  document.body.replaceChildren()
})

function show(route: Route) {
  root?.render(<OutsideEntry route={route} className="caixa" />)
}

describe('the way in outside the groups, as the registry has it', () => {
  it('leads to the module’s first place, and is the page shown on any of its places', async () => {
    uninstall = installModules([probe])
    show({ name: 'home' })
    const link = page.getByRole('link', { name: 'Entrada da sonda' })
    await expect.element(link).toHaveAttribute('href', '#/sonda-entrada')
    await expect.element(link).not.toHaveAttribute('aria-current')
    expect(document.querySelector('.caixa > a')).not.toBeNull()

    show(parseHash('#/sonda-entrada/algum/lugar'))
    await expect.element(link).toHaveAttribute('aria-current', 'page')
  })

  it('is the last item of Início’s menu, to the module’s first place', () => {
    uninstall = installModules([probe])
    const gone: Route[] = []
    const menus = buildMenus(NO_MENU_DATA, {
      route: { name: 'home' },
      today: '2026-12-13',
      counts: {},
      go: (route) => gone.push(route),
      openDaily: () => undefined,
      revealFolder: () => undefined,
      icons: {},
    })
    const home = menus.find((menu) => menu.id === 'home')
    const last = home?.entries().at(-1)
    expect(last).toMatchObject({
      kind: 'item',
      id: 'home-sonda-entrada',
      label: 'Sonda de entrada',
    })
    if (last?.kind === 'item') last.onActivate?.()
    expect(gone).toEqual([parseHash('#/sonda-entrada')])
  })

  it('is nothing without a module that has one', async () => {
    uninstall = installModules([])
    show({ name: 'home' })
    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(document.querySelector('.caixa')).toBeNull()
    expect(document.querySelector('a')).toBeNull()
  })
})
