import { createContext, useContext } from 'react'
import type { MusicEnabledState } from './switch'

// The device's switch of the player, as the module's provider holds it: the row of Configurações
// that turns it on and off reaches it here.

export const MusicSwitchContext = createContext<MusicEnabledState | null>(null)

/** The switch of the provider around; null outside it. */
export function useMusicSwitch(): MusicEnabledState | null {
  return useContext(MusicSwitchContext)
}
