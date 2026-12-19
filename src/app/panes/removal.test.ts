import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { APP_MODULES, startModules } from '@/app/modules'
import { parseHash, type Route } from '@/app/router'
import { createProbeModule } from '@/app/testing/probe-module'
import { initialLayout, openBeside, type PaneLayout } from './layout'
import { afterRemoval } from './removal'

function layoutOf(...routes: Route[]): PaneLayout {
  const [first, ...rest] = routes
  if (first === undefined) throw new Error('a layout has a pane')
  let layout = initialLayout(first)
  for (const route of rest) layout = openBeside(layout, route)
  return layout
}

const routes = (layout: PaneLayout) => layout.panes.map((pane) => pane.route)

describe('panes after something went to the trash', () => {
  // The app's modules and a probe whose items show the places of a course in sonda/<nome>.
  let stop: () => void = () => undefined
  beforeEach(() => {
    stop = startModules([...APP_MODULES, createProbeModule({ coursePlaces: true })])
  })
  afterEach(() => {
    stop()
  })

  it("sends every pane on the course, or a lesson of it, back to its module's first screen", () => {
    const layout = layoutOf(
      parseHash('#/sonda/item/Grafos'),
      parseHash('#/sonda/item/grafos?aba=detalhe'),
      parseHash('#/sonda/item/Grafos%202'),
      { name: 'notes', resume: false },
    )

    expect(routes(afterRemoval(layout, 'sonda/Grafos'))).toEqual([
      parseHash('#/sonda'),
      parseHash('#/sonda'),
      parseHash('#/sonda/item/Grafos%202'),
      { name: 'notes', resume: false },
    ])
  })

  it('sends a file shown without a tab back to the notes, and leaves the rest', () => {
    const layout = layoutOf({ name: 'file', path: 'courses/Grafos/assets/a.png' }, { name: 'home' })
    expect(routes(afterRemoval(layout, 'courses/Grafos'))).toEqual([
      { name: 'notes', resume: false },
      { name: 'home' },
    ])
    expect(afterRemoval(layout, 'outra')).toBe(layout)
  })
})
