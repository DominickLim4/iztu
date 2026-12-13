import type { ComponentType } from 'react'
import { AttentionSettings } from './AttentionSettings'
import type { AttentionMode } from './mode'

// Configurações › Acessibilidade: the mode's own choices, part of the mode's code (loaded when the
// section shows). They save on this device through the mode's provider, which applies them once
// saved. The definition hands the way to read the mode (./mode), which stays with the first page:
// imported from here, it would be shared with the code loaded on demand and split into a file of
// its own there.

export function settingsRowOf(useMode: () => AttentionMode): ComponentType {
  return function AttentionSettingsRow() {
    const { prefs, update } = useMode()
    return <AttentionSettings prefs={prefs} onChange={update} />
  }
}
