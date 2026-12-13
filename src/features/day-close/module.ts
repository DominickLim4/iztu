import { contribute, defineModule, shellSlot, type AnyModule } from '@/kernel'
import { CLOSE_DAY_BLOCK, DAY_CLOSE_ID } from './ids'
import { dayCloseLabels as text } from './labels'
import { DayCloseOverlay } from './overlay'
import { DayCloseProvider } from './provider'

// "Fechar o dia" as the app sees it: no screen and no place in the navigation, but its dialog over
// the shell (drawn once in the shell's `overlay`, its code loaded the first time it opens), its
// block on Início (loaded when Início shows it, under the id the vault already keeps), and its
// command, registered by its provider. This file stays light: it never imports the dialog, the
// block nor ./strings.

export { DAY_CLOSE_ID } from './ids'

export const dayCloseModule: AnyModule = defineModule({
  id: DAY_CLOSE_ID,
  label: text.name,
  provider: { Provider: DayCloseProvider },
  home: [
    {
      // Início's own block until it moved here: arrangements saved before keep it by this id.
      id: CLOSE_DAY_BLOCK,
      label: text.block.name,
      description: text.block.description,
      // Last, after "Continuar" (50), where it has always been.
      order: 60,
      bare: true,
      load: () => import('./HomeBlock').then((module) => ({ Block: module.CloseDayBlock })),
    },
  ],
  slots: [
    contribute(shellSlot, DAY_CLOSE_ID, { place: 'overlay', order: 10, Piece: DayCloseOverlay }),
  ],
})
