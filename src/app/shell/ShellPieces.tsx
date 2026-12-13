import { Fragment } from 'react'
import { useModules, type ShellPlace } from '@/kernel'

// What the installed modules draw in a place of the shell (`shellSlot`), by their order there. Each
// piece keeps its key for as long as its module is installed, so navigation, a change of pane, of
// theme or of the sidebar never mounts it again (a player's frame would reload).

/** The look the shell gives the segments of a place, handed to each piece drawn there. */
const LOOK: Readonly<Partial<Record<ShellPlace, string>>> = { topbar: 'app-module' }

export function ShellPieces({ place }: { place: ShellPlace }) {
  const pieces = useModules().shell(place)
  const className = LOOK[place]
  return pieces.map(({ module, key, piece: { Piece } }) => (
    <Fragment key={`${module.id}:${key}`}>
      <Piece {...(className === undefined ? {} : { className })} />
    </Fragment>
  ))
}
