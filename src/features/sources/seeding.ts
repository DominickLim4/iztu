import { useSyncExternalStore } from 'react'
import type { VaultFS } from '@/platform/types'
import { seedGuides, type SeedResult } from '@/vault/sources'

// Adding the ready-made guides: one run at a time, whichever screen asked, and the run goes on if
// the screen that asked is closed meanwhile. The guides' text comes on demand (./acervo).

let running = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function read(): boolean {
  return running
}

/** Whether the ready-made guides are being added now. */
export function useSeeding(): boolean {
  return useSyncExternalStore(subscribe, read, read)
}

/**
 * Adds the ready-made guides to `fs` (never over a taken name) unless a run is going on; resolves
 * with what it did, or null when another run was going on.
 */
export async function startSeed(fs: VaultFS): Promise<SeedResult | null> {
  if (running) return null
  running = true
  emit()
  try {
    const { ACERVO } = await import('./acervo')
    return await seedGuides(fs, ACERVO)
  } finally {
    running = false
    emit()
  }
}
