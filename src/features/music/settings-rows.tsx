import { MusicAccountSettings } from './MusicAccountSettings'
import { MusicLibrarySetting, MusicPlayerSetting } from './MusicSettings'
import { useMusicSwitch } from './switch-context'

// The controls of the player's rows in Configurações › Música.

/** The switch, and in plain words what leaves the app when it is on. */
export function MusicPlayerRow() {
  const state = useMusicSwitch()
  if (state === null) return null
  return <MusicPlayerSetting onEnabledChange={state.setEnabled} />
}

/** The saved list. */
export function MusicLibraryRow() {
  return <MusicLibrarySetting />
}

/** The linked accounts (only where the vault lives in the browser). */
export function MusicAccountsRow() {
  return <MusicAccountSettings />
}
