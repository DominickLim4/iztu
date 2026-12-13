import { createContext, useContext } from 'react'
import type { LocalStore } from '@/platform/types'
import type { AttentionCode } from './code'
import { DEFAULT_ATTENTION, type AttentionPrefs } from './prefs'

// The mode as its provider (./provider) hands it to the pieces the shell draws (./pieces) and to
// its row in Configurações (./settings-row, part of the mode's code, given this hook by the
// definition).

export interface AttentionMode {
  prefs: AttentionPrefs
  /** The mode's code, once it arrived. */
  code: AttentionCode | null
  /** The mode is on with Tela enxuta. */
  lean: boolean
  update: (patch: Partial<AttentionPrefs>) => Promise<boolean>
  toggle: () => void
  /** Bumped when the palette or the reminder asks to set the next step. */
  pickRequest: number
  /** The device store (the step is kept there). */
  local: LocalStore | null
}

/** Outside the provider: the button stays hidden. */
const NO_MODE: AttentionMode = {
  prefs: DEFAULT_ATTENTION,
  code: null,
  lean: false,
  update: () => Promise.resolve(false),
  toggle: () => undefined,
  pickRequest: 0,
  local: null,
}

export const AttentionContext = createContext<AttentionMode>(NO_MODE)

export function useAttentionMode(): AttentionMode {
  return useContext(AttentionContext)
}
