import { useSyncExternalStore } from 'react'

// What the palette and "Novo" ask of Fontes' screen: add a link (to a guide, when one is shown),
// make a guide, or add the ready-made guides. The command sets the request and goes to the area;
// the screen takes it once it is shown, and clears it. Light: the definition imports it.

export type SourcesRequest =
  { kind: 'link'; guide: string | null } | { kind: 'guide' } | { kind: 'seed' }

let pending: SourcesRequest | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

export function askSources(request: SourcesRequest): void {
  pending = request
  emit()
}

/** Takes the request (once): the screen calls it when it acts on one. */
export function takeSourcesRequest(): SourcesRequest | null {
  const request = pending
  if (request !== null) {
    pending = null
    emit()
  }
  return request
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function read(): SourcesRequest | null {
  return pending
}

/** The request waiting for the screen, if any; re-renders when one comes or is taken. */
export function useSourcesRequest(): SourcesRequest | null {
  return useSyncExternalStore(subscribe, read, read)
}
