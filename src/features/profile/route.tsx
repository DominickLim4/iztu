import { useMemo, useSyncExternalStore } from 'react'
import { placeHref, useModuleHost, usePane, type LogChanges, type ScreenProps } from '@/kernel'
import { useOpenVault } from '@/session'
import { historyPlace } from './history-place'
import { ProfileScreen, type ProfileServices } from './ProfileScreen'

// Perfil's screen in a pane, loaded on first use: its history's links open in the pane, or beside
// it with the modifier.

const NO_LOG: LogChanges = { version: () => 0, subscribe: () => () => undefined }

const revealedKey = (vaultId: string) => `profile-revealed:${vaultId}`

export function ProfileRoute({ headingRef }: ScreenProps<null>) {
  const { announce, local, logChanges = NO_LOG } = useModuleHost()
  const vault = useOpenVault()
  // The numbers are read again after each event this page records.
  const logVersion = useSyncExternalStore(
    logChanges.subscribe,
    logChanges.version,
    logChanges.version,
  )
  const pane = usePane()

  const vaultId = vault.info.vaultId
  const revealed = useMemo(
    () => ({
      read: () => local.get<unknown>(revealedKey(vaultId)),
      write: (value: unknown) => local.set(revealedKey(vaultId), value),
    }),
    [local, vaultId],
  )
  const services = useMemo<ProfileServices>(
    () => ({
      logVersion,
      itemHref: (item) => {
        const place = historyPlace(item)
        return place === null ? null : placeHref(place)
      },
      openItem: (item, beside) => {
        const place = historyPlace(item)
        if (place === null) return
        if (beside) pane.go(place, { beside: true })
        else pane.go(place)
      },
      announce,
      revealed,
    }),
    [announce, logVersion, pane, revealed],
  )

  return <ProfileScreen headingRef={headingRef} services={services} />
}
