import { defineModule, go, type AnyModule } from '@/kernel'
import { ProfileEntry } from './entry'
import {
  PROFILE_ID,
  PROFILE_SLUG,
  profileLabels as text,
  profilePlace,
  profileTour,
} from './labels'
import { ProfileProvider } from './provider'

// Perfil (who, how far, the numbers, the year of study, the badges, the points and the history) as
// the app sees it before its screen is loaded: its address, its way in outside the navigation's
// groups (the chip at the foot of the sidebar and of the phone's menu, at the end of the menu bar's
// row), its command in the palette, its guide, and its provider (the chip and the watcher that
// says a new level or badge, which come right after the first screen). The screen comes on demand
// from ./route. This file stays light: it never imports ./index, ./chip, ./route, ./session nor
// ./strings.
//
// Perfil has one place: whatever follows its segment is read as it ('#/perfil/x' is Perfil). A
// pane on it is titled by the area; nothing of it is remembered among the recents.

export { PROFILE_ID } from './labels'

export const profileModule: AnyModule = defineModule<null>({
  id: PROFILE_ID,
  label: text.name,
  route: {
    location: {
      slug: PROFILE_SLUG,
      parse: () => null,
      format: () => ({ path: [], query: '' }),
    },
    load: () => import('./route').then((loaded) => ({ Screen: loaded.ProfileRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  provider: { Provider: ProfileProvider },
  entry: { Entry: ProfileEntry },
  commands: [
    {
      id: 'nav.profile',
      title: text.goProfile,
      group: 'navigation',
      keywords: text.keywords,
      run: () => {
        go(profilePlace)
      },
    },
  ],
  // The id stays 'profile', the area's: the guide a device has seen stays seen.
  tour: { steps: profileTour },
})
