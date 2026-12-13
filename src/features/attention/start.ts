import type { ModuleStart } from '@/kernel'
import { loadAttentionCode } from './code'
import { DEFAULT_ATTENTION, type AttentionPrefs } from './prefs'
import { createAttentionState, loadAttentionPrefs, type AttentionState } from './state'

// What the attention mode reads before the app's first render: its preferences on this device, so
// the first frame already has the button (and the mode) as they were left. When the button is
// shown, the mode's code is asked for at once, to arrive right after the first screen.

export const attentionStart: ModuleStart<AttentionState, AttentionPrefs> = {
  read: loadAttentionPrefs,
  unread: DEFAULT_ATTENTION,
  make(read, source) {
    if (read.shown) void loadAttentionCode().catch(() => undefined)
    return createAttentionState(source.local, read)
  },
}
