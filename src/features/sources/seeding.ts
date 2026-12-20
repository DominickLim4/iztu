import { useSyncExternalStore } from 'react'
import type { VaultFS } from '@/platform/types'
import { seedGuides, type SeedResult } from '@/vault/sources'
import type { Acervo } from './acervos'

// Adding a ready-made collection: one run at a time, whichever screen asked, and the run goes on
// if the screen that asked is closed meanwhile. The collection's text comes on demand (./acervos).
// Only ever when the person asks (the Acervos panel): nothing arrives by itself.

let running: string | null = null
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

function read(): string | null {
  return running
}

/** The id of the collection being added now; null when none is. */
export function useSeeding(): string | null {
  return useSyncExternalStore(subscribe, read, read)
}

/**
 * Adds the collection's categories to `fs` (never over a taken name) unless a run is going on;
 * resolves with what it did, or null when another run was going on. `onWritten` hears what it did
 * before the run is over, so a screen can stay busy until it reads the new files.
 */
export async function startSeed(
  fs: VaultFS,
  acervo: Acervo,
  onWritten?: (result: SeedResult) => void,
): Promise<SeedResult | null> {
  if (running !== null) return null
  running = acervo.id
  emit()
  try {
    const result = await seedGuides(fs, await acervo.categories())
    onWritten?.(result)
    return result
  } finally {
    running = null
    emit()
  }
}
