import { useEffect, useSyncExternalStore } from 'react'
import type { LocalStore } from '@/platform/types'
import { setOpeningShown } from '@/app/guides/guides'
import { loadOpening } from './opening-state'

// The opening plays once per device, after a vault is created there: its code (the safe, the
// balloons, their look) never comes with the first load. It comes before the opening is said to be
// on screen (bootstrap, when an opening is still to play; the first run, when a vault is created),
// so it still covers the app from the first frame; and, anywhere else, when the device says one is
// due. Until it comes, nothing is drawn.

type OpeningCode = typeof import('./Opening')

let code: OpeningCode | null = null
let coming: Promise<OpeningCode> | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getCode = (): OpeningCode | null => code

/** Brings the opening's code: true once it is here, false when it could not come (tried again later). */
export function loadOpeningCode(): Promise<boolean> {
  coming ??= import('./Opening').then(
    (loaded) => {
      code = loaded
      for (const listener of [...listeners]) listener()
      return loaded
    },
    (error: unknown) => {
      coming = null
      throw error
    },
  )
  return coming.then(
    () => true,
    () => false,
  )
}

/**
 * The opening over the open vault, once its code is here. Before that, it asks the device whether
 * one is due: when it is not, the opening is not on screen (as the opening itself says when it finds
 * nothing to play); when it is, the code comes and the opening plays.
 */
export function VaultOpening({ local }: { local: LocalStore }) {
  const loaded = useSyncExternalStore(subscribe, getCode, getCode)
  useEffect(() => {
    if (loaded !== null) return
    let alive = true
    void loadOpening(local).then((due) => {
      if (!alive) return
      if (due) void loadOpeningCode()
      // Creating the vault said it was coming; it is not.
      else setOpeningShown(false)
    })
    return () => {
      alive = false
    }
  }, [loaded, local])
  if (loaded === null) return null
  return <loaded.VaultOpening local={local} />
}
