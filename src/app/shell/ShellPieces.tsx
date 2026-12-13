import { Fragment, type ReactNode } from 'react'
import { useModules, type ShellPlace } from '@/kernel'

// What the installed modules draw in a place of the shell (`shellSlot`), by their order there. Each
// piece keeps its key for as long as its module is installed, so navigation, a change of pane, of
// theme or of the sidebar never mounts it again (a player's frame would reload). The app's own
// pieces of the place, when it has some, stand among them at their orders (the app's first on a
// tie).

/** The look the shell gives the segments of a place, handed to each piece drawn there. */
const LOOK: Readonly<Partial<Record<ShellPlace, string>>> = { topbar: 'app-module' }

/** One of the app's own pieces of a place: its order among the modules', a key and what it is. */
export interface OwnPiece {
  order: number
  key: string
  node: ReactNode
}

const NONE: readonly OwnPiece[] = []

export function ShellPieces({
  place,
  own = NONE,
}: {
  place: ShellPlace
  own?: readonly OwnPiece[]
}) {
  const pieces = useModules().shell(place)
  const className = LOOK[place]
  const drawn: { order: number; app: boolean; key: string; node: ReactNode }[] = [
    ...own.map((piece) => ({ ...piece, app: true, key: `app:${piece.key}` })),
    ...pieces.map(({ module, key, piece: { order, Piece } }) => ({
      order,
      app: false,
      key: `${module.id}:${key}`,
      node: <Piece {...(className === undefined ? {} : { className })} />,
    })),
  ]
  drawn.sort((a, b) => a.order - b.order || Number(b.app) - Number(a.app))
  return drawn.map(({ key, node }) => <Fragment key={key}>{node}</Fragment>)
}
