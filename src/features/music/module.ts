import { contribute, defineModule, defineProvider, shellSlot, type AnyModule } from '@/kernel'
import { MUSIC_ID, MUSIC_SECTION } from './ids'
import { MusicModuleProvider } from './provider'
import { MusicDockPiece, MusicTopBarPiece } from './shell'
import { musicStart, type MusicStart } from './start'
import { musicStrings } from './strings'

// Música (the player) as the app sees it: no screen of its own and no place in the navigation, but
// a provider made before the first render (the device's switch, the linked accounts, a login's
// return taken out of the address), its section of Configurações with three rows, and what it
// draws in the shell (its segment in the top bar and its dock). Its commands are registered by the
// provider, as they follow its state.

export { MUSIC_ID, MUSIC_SECTION } from './ids'

const text = musicStrings.section

/**
 * The rows' controls come when Configurações › Música shows, as other modules' rows do, together
 * with the dock's lists (which they share) and the player's look apart from its top bar segment
 * (music.css). Measured when the dock moved out of the first load too (T39): 5.7 KB of JS and
 * 1.4 KB of CSS less in the first load, gzip; while the dock was in it, the rows apart cost more
 * than they saved (+0.8 KB of JS and of CSS).
 */
const rows = {
  player: () => import('./settings-rows').then((loaded) => ({ Row: loaded.MusicPlayerRow })),
  library: () => import('./settings-rows').then((loaded) => ({ Row: loaded.MusicLibraryRow })),
  accounts: () => import('./settings-rows').then((loaded) => ({ Row: loaded.MusicAccountsRow })),
}

export const musicModule: AnyModule = defineModule({
  id: MUSIC_ID,
  label: musicStrings.module.label,
  provider: defineProvider<MusicStart>({ Provider: MusicModuleProvider, start: musicStart }),
  // Between Revisão (30) and Dados (40), where it has always been.
  settingsSections: [
    { id: MUSIC_SECTION, label: text.label, lead: text.lead, order: 35, tour: text.tour },
  ],
  settings: [
    {
      id: 'player',
      section: MUSIC_SECTION,
      order: 10,
      title: text.playerTitle,
      text: text.playerText,
      load: rows.player,
    },
    {
      id: 'library',
      section: MUSIC_SECTION,
      order: 20,
      title: text.libraryTitle,
      text: text.libraryText,
      load: rows.library,
    },
    {
      id: 'accounts',
      section: MUSIC_SECTION,
      order: 30,
      title: text.accountsTitle,
      text: text.accountsText,
      // On the computer the vault is a folder the person picks; linking an account there would
      // need the window to leave for the provider's page, which the installed app does not allow.
      only: 'browser',
      load: rows.accounts,
    },
  ],
  slots: [
    // After Foco (10) and Atenção (20), as before.
    contribute(shellSlot, MUSIC_ID, { place: 'topbar', order: 30, Piece: MusicTopBarPiece }),
    contribute(shellSlot, `${MUSIC_ID}-dock`, { place: 'dock', order: 10, Piece: MusicDockPiece }),
  ],
})
