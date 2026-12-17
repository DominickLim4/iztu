import type { LocalStore } from '@/platform/types'
import type { PluginManifest, PluginPermissions } from '@/plugins'
import { consentKey } from './ids'

// The person's consent to run a plugin, kept on this device for one vault (plan decision 5): the
// hash of the code accepted (plugin.json and main.js) and the permissions it asked then. A plugin
// runs only while its package hashes to the same value; any change to either file (an edit, a
// sync, another program) asks again, showing what changed in the permissions. Nothing of this is
// written to the vault, which other devices share.

export interface Consent {
  hash: string
  permissions: PluginPermissions
  /** When it was given, ISO 8601. */
  at: string
}

export type Consents = Readonly<Record<string, Consent>>

/** Where a package stands with the person on this device. */
export type ConsentState = 'none' | 'given' | 'changed'

const FLAGS = ['commands', 'panel', 'log', 'settings', 'home'] as const
const LISTS = ['notesRead', 'notesWrite', 'blocks'] as const

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

/** Permissions as kept, read back without trusting the store; null when they are not. */
function readPermissions(value: unknown): PluginPermissions | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const permissions: PluginPermissions = {}
  for (const flag of FLAGS) {
    if (record[flag] === true) permissions[flag] = true
  }
  for (const list of LISTS) {
    const items = record[list]
    if (items === undefined) continue
    if (!isStringList(items)) return null
    permissions[list] = [...items]
  }
  return permissions
}

function readConsent(value: unknown): Consent | null {
  if (typeof value !== 'object' || value === null) return null
  const { hash, permissions, at } = value as Record<string, unknown>
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/u.test(hash) || typeof at !== 'string') {
    return null
  }
  const read = readPermissions(permissions)
  return read === null ? null : { hash, permissions: read, at }
}

/** The consents kept for the vault; what does not read well is left out (and asks again). */
export async function readConsents(local: LocalStore, vaultId: string): Promise<Consents> {
  const stored = await local.get<unknown>(consentKey(vaultId))
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {}
  const consents: Record<string, Consent> = {}
  for (const [id, value] of Object.entries(stored as Record<string, unknown>)) {
    const consent = readConsent(value)
    if (consent !== null) consents[id] = consent
  }
  return consents
}

async function change(
  local: LocalStore,
  vaultId: string,
  edit: (consents: Consents) => Consents,
): Promise<Consents> {
  const consents = edit(await readConsents(local, vaultId))
  if (Object.keys(consents).length === 0) await local.delete(consentKey(vaultId))
  else await local.set(consentKey(vaultId), consents)
  return consents
}

/** Keeps the consent to run `manifest`'s plugin with the code that hashes to `hash`. */
export function grantConsent(
  local: LocalStore,
  vaultId: string,
  manifest: PluginManifest,
  hash: string,
  now: Date = new Date(),
): Promise<Consents> {
  return change(local, vaultId, (consents) => ({
    ...consents,
    [manifest.id]: { hash, permissions: manifest.permissions, at: now.toISOString() },
  }))
}

/** Forgets the consent: the plugin no longer runs on this device. */
export function revokeConsent(local: LocalStore, vaultId: string, id: string): Promise<Consents> {
  return change(local, vaultId, (consents) =>
    Object.fromEntries(Object.entries(consents).filter(([key]) => key !== id)),
  )
}

export function consentState(consent: Consent | undefined, hash: string): ConsentState {
  if (consent === undefined) return 'none'
  return consent.hash === hash ? 'given' : 'changed'
}

/** A permission the person sees in the consent: one line, and whether it is new since the last. */
export interface PermissionChange {
  key: keyof PluginPermissions
  /** Folders or languages, for the lists; empty for a flag. */
  items: string[]
  /** Not in the consent given before (or more items than then); always false without one. */
  added: boolean
}

/** The permissions `manifest` asks, each marked when the consent given before did not have it. */
export function permissionChanges(
  wanted: PluginPermissions,
  before: PluginPermissions | null,
): PermissionChange[] {
  const changes: PermissionChange[] = []
  for (const key of [
    'commands',
    'panel',
    'notesRead',
    'notesWrite',
    'log',
    'settings',
    'home',
    'blocks',
  ] as const) {
    const value = wanted[key]
    if (value === undefined) continue
    if (value === true) {
      changes.push({ key, items: [], added: before !== null && before[key] !== true })
      continue
    }
    const had = before?.[key]
    const old = new Set(Array.isArray(had) ? had : [])
    changes.push({
      key,
      items: [...value],
      added: before !== null && value.some((item) => !old.has(item)),
    })
  }
  return changes
}

/** The permissions given before that the plugin no longer asks. */
export function droppedPermissions(
  wanted: PluginPermissions,
  before: PluginPermissions,
): (keyof PluginPermissions)[] {
  return (Object.keys(before) as (keyof PluginPermissions)[]).filter(
    (key) => wanted[key] === undefined,
  )
}
