import { contribute, defineModule, focusTimerSlot, shellSlot, type AnyModule } from '@/kernel'
import { FOCUS_ID, focusLabels as text } from './labels'
import { FocusTopBarPiece } from './piece'
import { FocusProvider } from './provider'
import { focusTimer } from './timer'

// The focus timer as the app sees it before its code is loaded: no screen and no place in the
// navigation, but its segment in the top bar (drawn once, filled when its code arrives), the
// provider that makes the timer and registers its commands, and the timer itself for the parts of
// the app that start, end or show a session (`focusTimerSlot`: Estudar agora, the strip of the
// Atenção mode). What a session is about comes from the module of the place in focus (its
// `subjects`), asked through the host. This file stays light: it never imports ./index, the
// controller, the timer's panel nor ./strings.

export { FOCUS_ID } from './labels'

export const focusModule: AnyModule = defineModule({
  id: FOCUS_ID,
  label: text.name,
  provider: { Provider: FocusProvider },
  slots: [
    // First of the top bar's segments, before Atenção (20) and the player (30), as before.
    contribute(shellSlot, FOCUS_ID, { place: 'topbar', order: 10, Piece: FocusTopBarPiece }),
    contribute(focusTimerSlot, 'timer', focusTimer),
  ],
})
