import { useSyncExternalStore } from 'react'

// What the browser says about the network, for any part of the app that changes with it.

/** How often the network state is read again, for a change whose event never arrived. */
export const ONLINE_RECHECK_MS = 2000

function subscribeOnline(listener: () => void): () => void {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  // The events are not dependable: Firefox does not always send 'online' to a page that was loaded
  // without network (seen under Playwright). Reading the state again now and then covers that.
  const timer = setInterval(listener, ONLINE_RECHECK_MS)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
    clearInterval(timer)
  }
}

/** What the browser says about the network (true when it does not know). */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  )
}
