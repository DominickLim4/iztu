import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import {
  focusedPlace,
  go,
  installNavigation,
  placeHref,
  useFocusedPlace,
  type Navigation,
  type Place,
} from './places'

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
})

function navigation(prefix: string, focused: Place | null = null) {
  const moves: { place: Place; replace: boolean | undefined }[] = []
  const value: Navigation = {
    href: (place) => `${prefix}${place.name}`,
    go: (place, options) => {
      moves.push({ place, replace: options?.replace })
    },
    focused: () => focused,
  }
  return { value, moves }
}

function install(value: Navigation): () => void {
  const undo = installNavigation(value)
  cleanups.push(undo)
  return undo
}

describe('places', () => {
  it('refuses to navigate before the shell installs a navigation', () => {
    expect(() => placeHref({ name: 'home' })).toThrow(/navigation/)
    expect(() => {
      go({ name: 'home' })
    }).toThrow(/navigation/)
    expect(() => focusedPlace()).toThrow(/navigation/)
  })

  it('hands every call to the navigation installed', () => {
    const shell = navigation('#shell/', { name: 'module', module: 'sonda', path: ['item', 'B'] })
    install(shell.value)

    expect(placeHref({ name: 'note', path: 'notes/a.md' })).toBe('#shell/note')
    go({ name: 'home' })
    go({ name: 'module', module: 'sonda' }, { replace: true })
    expect(shell.moves).toEqual([
      { place: { name: 'home' }, replace: undefined },
      { place: { name: 'module', module: 'sonda' }, replace: true },
    ])
    expect(focusedPlace()).toEqual({ name: 'module', module: 'sonda', path: ['item', 'B'] })
  })

  it('uses the latest navigation, and the one before once the latest is undone', () => {
    const first = navigation('#first/')
    const second = navigation('#second/')
    install(first.value)
    const undoSecond = install(second.value)

    expect(placeHref({ name: 'home' })).toBe('#second/home')
    undoSecond()
    undoSecond()
    expect(placeHref({ name: 'home' })).toBe('#first/home')
  })

  it('keeps the same navigation installed twice until both installs are undone', () => {
    const shell = navigation('#shell/')
    install(shell.value)
    const undoAgain = install(shell.value)

    undoAgain()
    expect(placeHref({ name: 'home' })).toBe('#shell/home')
  })

  it('keeps the latest when an older navigation is undone', () => {
    const first = navigation('#first/')
    const second = navigation('#second/')
    const undoFirst = install(first.value)
    install(second.value)

    undoFirst()
    expect(placeHref({ name: 'home' })).toBe('#second/home')
  })
})

describe('the focused place, for a part drawn outside the panes', () => {
  function Shows() {
    const place = useFocusedPlace()
    return createElement('p', null, place === null ? 'nada' : JSON.stringify(place))
  }

  it('is what the navigation says the focused pane shows, or nothing', () => {
    install(navigation('#a/', { name: 'module', module: 'sonda', query: 'x' }).value)
    expect(renderToString(createElement(Shows))).toBe(
      `<p>${JSON.stringify({ name: 'module', module: 'sonda', query: 'x' }).replaceAll('"', '&quot;')}</p>`,
    )
    install(navigation('#b/').value)
    expect(renderToString(createElement(Shows))).toBe('<p>nada</p>')
  })
})
