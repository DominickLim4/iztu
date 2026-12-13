import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getModules } from '@/kernel'
import { startModules } from './modules'
import { initialLayout, openBeside, parseLayout, serializeLayout } from './panes/layout'
import { parseHash, routeHref } from './router'
import { routeLabel } from './shell/NavList'
import { areaOf } from './shell/nav-model'

// Estudar agora as the shell shows it, whoever declares it: its address, the area it belongs to,
// the name its pane goes by, and a pane on it kept on the device. Fixed before it became a module
// (T40), so that move changes none of it.

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules()
})
afterEach(() => {
  stop()
})

describe('Estudar agora in the shell', () => {
  it('lives at #/estudar, with or without the last slash, and is written back so', () => {
    for (const address of ['#/estudar', '#/estudar/']) {
      const route = parseHash(address)
      expect(route.name).not.toBe('home')
      expect(routeHref(route)).toBe('#/estudar')
    }
  })

  it('belongs to Início: the navigation marks Início and the pane goes by its name', () => {
    const route = parseHash('#/estudar')
    expect(areaOf(route)).toBe('home')
    expect(routeLabel(route)).toBe('Início')
  })

  it('stays where it was in a layout of panes kept on the device', () => {
    const layout = openBeside(initialLayout({ name: 'home' }), parseHash('#/estudar'))
    const read = parseLayout(JSON.parse(JSON.stringify(serializeLayout(layout))))
    expect(read?.panes.map((pane) => routeHref(pane.route))).toEqual(['#/', '#/estudar'])
  })
})

describe('Estudar agora as a module (since T40)', () => {
  it('opens its screen below its address too, as other modules do (before: Início)', () => {
    expect(routeHref(parseHash('#/estudar/qualquer?coisa'))).toBe('#/estudar')
  })

  it('declares "Estudar agora" first of the modules’ commands, where the shell registered it', () => {
    const commands = getModules().commands.map(({ command }) => command.id)
    // Perfil's (since T42) goes before it, under "Navegação", a group already listed by then.
    expect(commands.slice(0, 4)).toEqual(['nav.profile', 'nav.study', 'nav.review', 'review.start'])
    expect(getModules().commands[0]?.command.group).toBe('navigation')
    const study = getModules().commands[1]
    expect(study?.command.title).toBe('Estudar agora')
    // Under its own name in the palette, the group "Estudar agora" of before.
    expect(study?.command.group).toBeUndefined()
    expect(study?.module.label).toBe('Estudar agora')
  })

  it('draws its strip over the panes and its block first on Início, by the id the vault keeps', () => {
    expect(
      getModules()
        .shell('strip')
        .map(({ module, key }) => [module.id, key]),
    ).toEqual([
      // Atenção's strip comes first (order 5), as when the shell drew it (since T43).
      ['attention', 'attention-strip'],
      ['study', 'study'],
    ])
    const block = getModules().home.find(({ block: given }) => given.id === 'study-now')
    expect(block?.module.id).toBe('study')
    expect(block?.block.order).toBe(10)
    expect(block?.block.label).toBe('Estudar agora')
  })
})
