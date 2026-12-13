import { contribute, defineModule, defineProvider, shellSlot, type AnyModule } from '@/kernel'
import { MUSIC_ID, MUSIC_SECTION } from './ids'
import { MusicModuleProvider } from './provider'
import { MusicDockPiece, MusicTopBarPiece } from './shell'
import { MusicAccountsRow, MusicLibraryRow, MusicPlayerRow } from './settings-rows'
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
 * The rows' controls come with the definition, unlike other modules' rows: the player's code is in
 * the first load anyway (its segment shows in the top bar from the first frame), and loading these
 * few apart would split the player's shared code and style into files of their own, which costs
 * more bytes than it saves (measured: +0.8 KB of JS and +0.8 KB of CSS, gzip).
 */
const rows = {
  player: () => Promise.resolve({ Row: MusicPlayerRow }),
  library: () => Promise.resolve({ Row: MusicLibraryRow }),
  accounts: () => Promise.resolve({ Row: MusicAccountsRow }),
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
