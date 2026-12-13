import { contribute, defineModule, defineProvider, shellSlot, type AnyModule } from '@/kernel'
import { loadAttentionCode } from './code'
import { ATTENTION_ID, attentionLabels as text } from './labels'
import { useAttentionMode } from './mode'
import { AttentionStripPiece, AttentionTopBarPiece } from './pieces'
import { AttentionProvider } from './provider'
import { attentionStart } from './start'
import type { AttentionState } from './state'

// The attention mode as the app sees it before its code is loaded: no screen and no place in the
// navigation, but its preferences read before the first render (its start), the provider with its
// commands and Tela enxuta, its button in the top bar and its strip over the panes (drawn once,
// filled when its code arrives), and its row in Configurações › Acessibilidade (part of that code,
// loaded when the section shows). This file stays light: it imports ./index, the settings and
// ./strings only on demand.

export { ATTENTION_ID } from './labels'

export const attentionModule: AnyModule = defineModule({
  id: ATTENTION_ID,
  label: text.name,
  provider: defineProvider<AttentionState>({ Provider: AttentionProvider, start: attentionStart }),
  settings: [
    {
      id: 'mode',
      section: 'acessibilidade',
      // First of the section, where the app had it.
      order: 10,
      title: text.settings.title,
      text: text.settings.text,
      // With the mode's code, as before: its row is part of it.
      load: () =>
        loadAttentionCode().then((code) => ({ Row: code.settingsRowOf(useAttentionMode) })),
    },
  ],
  slots: [
    // Between Foco (10) and the player (30), as before.
    contribute(shellSlot, ATTENTION_ID, {
      place: 'topbar',
      order: 20,
      Piece: AttentionTopBarPiece,
    }),
    // Over the panes, before Estudar agora's strip (10), as before.
    contribute(shellSlot, `${ATTENTION_ID}-strip`, {
      place: 'strip',
      order: 5,
      Piece: AttentionStripPiece,
    }),
  ],
})
