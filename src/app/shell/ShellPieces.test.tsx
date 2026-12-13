import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { contribute, defineModule, installModules, shellSlot } from '@/kernel'
import { ShellPieces } from './ShellPieces'

// The app's own pieces of a place of the shell stand among the modules' at their orders: Atenção,
// the app's, sits at 20 in the top bar, between Foco (10) and the player (30).

let undo: () => void = () => undefined
afterEach(() => {
  undo()
})

const segment = (name: string) =>
  function Segment({ className }: { className?: string }) {
    return <i className={className}>{name}</i>
  }

const at = (id: string, order: number) =>
  defineModule({
    id,
    label: id,
    slots: [contribute(shellSlot, id, { place: 'topbar', order, Piece: segment(id) })],
  })

describe('the pieces of a place of the shell', () => {
  it('draws the app’s own among the modules’ by order, the app’s first on a tie', () => {
    undo = installModules([at('tocador', 30), at('cronometro', 10), at('lista', 40)], {
      slugs: [],
      areas: [],
    })
    const html = renderToString(
      <ShellPieces
        place="topbar"
        own={[
          { order: 20, key: 'atencao', node: <b>atencao</b> },
          { order: 40, key: 'empate', node: <b>empate</b> },
        ]}
      />,
    )
    expect(html).toBe(
      '<i class="app-module">cronometro</i><b>atencao</b><i class="app-module">tocador</i>' +
        '<b>empate</b><i class="app-module">lista</i>',
    )
  })

  it('draws only the modules’ without pieces of its own', () => {
    undo = installModules([at('cronometro', 10)], { slugs: [], areas: [] })
    expect(renderToString(<ShellPieces place="topbar" />)).toBe(
      '<i class="app-module">cronometro</i>',
    )
  })
})
