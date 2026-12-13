import { useSyncExternalStore } from 'react'
import type { LocalStore } from '@/platform/types'
import { createDeviceValue, type DeviceValue } from './device-value'
import { studySessionKey } from './labels'
import type { StudyState } from './session'

// The session of each vault on this page, once Estudar agora's code is loaded (./wiring: its
// screen, its strip, the session's rules). The screen and the strip over the panes share it: one
// store per vault, read once from the device. Light: the strip's piece carries it in the first
// load, and it brings the code only when a session is kept or the screen is shown.

export type StudyCode = typeof import('./wiring')

let codePromise: Promise<StudyCode> | null = null

/** The code of the screen and the strip; a failed load is forgotten, so the next try loads again. */
export function loadStudyCode(): Promise<StudyCode> {
  codePromise ??= import('./wiring').catch((error: unknown) => {
    codePromise = null
    throw error
  })
  return codePromise
}

/** A summary older than this is not shown again: the next visit plans a new session. */
const STALE_SUMMARY_MS = 6 * 60 * 60_000

export interface Loaded {
  code: StudyCode
  store: DeviceValue<StudyState>
}

/** The study session of each vault on this page, once its code is loaded; none before. */
const loadedByVault = new Map<string, Loaded>()
const loadListeners = new Set<() => void>()

/**
 * The session of `vaultId`, kept under `study-session:<vaultId>`: its code loaded and what the
 * device keeps read (a summary ended long ago is not), so no screen says "no session" before that.
 */
export async function ensureStudy(local: LocalStore, vaultId: string): Promise<Loaded> {
  const known = loadedByVault.get(vaultId)
  if (known !== undefined) return known
  const code = await loadStudyCode()
  const again = loadedByVault.get(vaultId)
  if (again !== undefined) return again
  const store = createDeviceValue(local, studySessionKey(vaultId), (stored) => {
    const state = code.parseStudyState(stored)
    if (state?.endedAt != null && Date.now() - state.endedAt > STALE_SUMMARY_MS) return null
    return state
  })
  await store.ready
  const settled = loadedByVault.get(vaultId)
  if (settled !== undefined) return settled
  const loaded = { code, store }
  loadedByVault.set(vaultId, loaded)
  for (const listener of [...loadListeners]) listener()
  return loaded
}

/** The session of `vaultId` once ensureStudy has made it; null before. */
export function useLoaded(vaultId: string): Loaded | null {
  return useSyncExternalStore(
    (listener) => {
      loadListeners.add(listener)
      return () => {
        loadListeners.delete(listener)
      }
    },
    () => loadedByVault.get(vaultId) ?? null,
  )
}
