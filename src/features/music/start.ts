import type { ModuleStart } from '@/kernel'
import type { MusicAccounts } from './accounts/accounts'
import {
  LOGIN_RETURN_FRAGMENT,
  LOGIN_RETURN_QUERY,
  readLoginReturn,
  type LoginReturn,
} from './accounts/login-return'
import { MUSIC_SECTION } from './ids'
import { createMusicEnabledState, loadMusicEnabled, type MusicEnabledState } from './switch'
import { createPageMusicAccounts, startMusicAccounts } from './wiring'

// What the player makes before the app's first render, for its provider alone: the device's switch
// as read with the app's preferences (so the top bar shows the player from the first frame), the
// linked accounts, and a provider's login return taken out of the address at the page's entry,
// which the accounts check once the switch is read. The tokens live in the accounts; nothing here
// reaches another module or the page.

/** What the provider of the player is handed. */
export interface MusicStart {
  /** The player's switch on this device. */
  state: MusicEnabledState
  /** The linked accounts on this device. */
  accounts: MusicAccounts
  /** Whether YouTube's player plays in this window (not in the app on a Mac). */
  youtubePlays: boolean
}

export const musicStart: ModuleStart<MusicStart, boolean, LoginReturn> = {
  // A provider's return (`?code=…`, `#access_token=…`, `?error=…`) leaves the address as a whole,
  // and the page shows Configurações › Música, where the result is said.
  // The parameters are the player's alone: no other module is shown them.
  capture: {
    query: LOGIN_RETURN_QUERY,
    fragment: LOGIN_RETURN_FRAGMENT,
    take: (href) => {
      const capture = readLoginReturn(href)
      if (!capture.found) return null
      return { value: capture.value, show: { name: 'settings', section: MUSIC_SECTION } }
    },
  },
  read: loadMusicEnabled,
  // Off unless a saved choice says otherwise.
  unread: false,
  make: (enabled, source, loginReturn) => {
    const state = createMusicEnabledState(source.local, enabled)
    const accounts = createPageMusicAccounts({
      local: source.local,
      music: state,
      flush: () => source.flush(),
      desktop: source.desktop,
    })
    void startMusicAccounts(accounts, loginReturn)
    return { state, accounts, youtubePlays: source.desktop?.youtubePlays ?? true }
  },
}
