import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { contribute, defineModule, installModules, shellSlot } from '@/kernel'
import { ShellPieces } from './ShellPieces'

// The pieces of a place of the shell, by their orders there, each with the look the shell gives
// the place: in the top bar, Foco (10), Atenção (20) and the player (30), all modules since T43.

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
  it('draws the modules’ pieces by order, with the look of the place', () => {
    undo = installModules(
      [at('tocador', 30), at('cronometro', 10), at('atencao', 20), at('lista', 40)],
      { slugs: [], areas: [] },
    )
    expect(renderToString(<ShellPieces place="topbar" />)).toBe(
      '<i class="app-module">cronometro</i><i class="app-module">atencao</i>' +
        '<i class="app-module">tocador</i><i class="app-module">lista</i>',
    )
  })

  it('draws nothing where no module has a piece', () => {
    undo = installModules([at('cronometro', 10)], { slugs: [], areas: [] })
    expect(renderToString(<ShellPieces place="dock" />)).toBe('')
  })
})
