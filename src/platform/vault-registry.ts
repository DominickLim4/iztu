import { z } from 'zod'
import type { VaultFS } from '@/platform/types'
import {
  MAX_VAULT_INFO_BYTES,
  parseVaultInfo,
  VAULT_INFO_PATH,
  type VaultInfo,
} from '@/vault/vault'

// The registry of the vaults a platform keeps itself (browser, memory): which vault folders are
// the person's, so that only folders nobody registered are ever collected. It sits next to the
// active vault pointer and changes only under the same lock as the pointer.
//
// Since B4 (T-B4-2) it lists every vault kept side by side (platform Workspaces), the active one
// among them. Its first job is to protect: a version that keeps several vaults relies on every
// version since the registry (v0.31.0) never collecting them.

/** The id of a vault folder (a ULID), the same pattern the pointer holds. */
export const VAULT_FOLDER_ID = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/

const folderId = z.string().regex(VAULT_FOLDER_ID)

/**
 * Strict on purpose: a field this version does not know (a later version's) makes the whole
 * registry unreadable to it, and an unreadable registry is neither collected by nor rewritten.
 */
const entrySchema = z.strictObject({
  /** The vault folder. */
  id: folderId,
  /** The vaultId of the folder's vault.json; null until that file exists and reads well. */
  vaultId: folderId.nullable(),
  /** When the folder was registered (ms since the epoch); informative only. */
  since: z.number().int().nonnegative().optional(),
})

const registrySchema = z
  .strictObject({
    v: z.literal(1),
    vaults: z.array(entrySchema).max(10_000),
    /**
     * Written before a replacing commit switches the pointer and removed right after it: if the
     * commit stops in between, the next restore knows which of the two vaults the person keeps.
     */
    replacing: z.strictObject({ from: folderId, to: folderId }).optional(),
  })
  .refine(
    (registry) => new Set(registry.vaults.map((entry) => entry.id)).size === registry.vaults.length,
    {
      error: 'a vault folder is listed twice',
    },
  )

export type VaultRegistry = z.infer<typeof registrySchema>
export type VaultRegistryEntry = VaultRegistry['vaults'][number]

export const EMPTY_REGISTRY: VaultRegistry = { v: 1, vaults: [] }

export type RegistryRead =
  /** No registry yet: an origin used only by versions before registries, or a new one. */
  | { status: 'absent' }
  /** An empty file: the very first write stopped before it closed (writes replace on close). */
  | { status: 'blank' }
  | { status: 'ok'; registry: VaultRegistry }
  /** Not JSON, not this version's shape, or not readable at all: nothing may be collected. */
  | { status: 'unreadable'; reason: string }

export function parseRegistry(text: string): RegistryRead {
  if (text.trim() === '') return { status: 'blank' }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { status: 'unreadable', reason: 'not JSON' }
  }
  const parsed = registrySchema.safeParse(data)
  if (!parsed.success) return { status: 'unreadable', reason: z.prettifyError(parsed.error) }
  return { status: 'ok', registry: parsed.data }
}

export function serializeRegistry(registry: VaultRegistry): string {
  return `${JSON.stringify(registry, null, 2)}\n`
}

export function sameRegistry(a: VaultRegistry, b: VaultRegistry): boolean {
  return serializeRegistry(a) === serializeRegistry(b)
}

/**
 * Brings a registry read from storage in line with what storage holds: finishes or undoes a
 * replacing commit that stopped halfway, drops folders that are gone (quietly: there is nothing
 * left to protect) and lists the active vault, with its vaultId once known.
 *
 * `present` is a complete listing of the vault folders, taken under the pointer lock.
 */
export function settleRegistry(
  registry: VaultRegistry,
  active: string,
  present: ReadonlySet<string>,
  activeVaultId: string | null,
  now: number,
): VaultRegistry {
  let vaults = registry.vaults
  const replacing = registry.replacing
  if (replacing !== undefined) {
    // The pointer tells which side of the switch the commit stopped on. On neither side (another
    // version switched meanwhile), both stay listed: when in doubt, nothing becomes collectable.
    if (active === replacing.to) vaults = vaults.filter((entry) => entry.id !== replacing.from)
    else if (active === replacing.from) vaults = vaults.filter((entry) => entry.id !== replacing.to)
  }
  vaults = vaults.filter((entry) => entry.id === active || present.has(entry.id))
  const own = vaults.find((entry) => entry.id === active)
  if (own === undefined) {
    vaults = [...vaults, { id: active, vaultId: activeVaultId, since: now }]
  } else if (own.vaultId === null && activeVaultId !== null) {
    vaults = vaults.map((entry) => (entry === own ? { ...own, vaultId: activeVaultId } : entry))
  }
  return { v: 1, vaults }
}

/** Is the active vault's entry still waiting for its vaultId? Saves reading vault.json otherwise. */
export function needsVaultId(registry: VaultRegistry | null, active: string): boolean {
  const own = registry?.vaults.find((entry) => entry.id === active)
  return own === undefined || own.vaultId === null
}

/**
 * The two registries of a replacing commit: `during` is written before the pointer switches and
 * still lists both vaults with the switch marked; `after` is written once the pointer names `to`,
 * and only then may `from` be removed.
 */
export function replaceInRegistry(
  settled: VaultRegistry,
  from: string,
  to: string,
  toVaultId: string | null,
  now: number,
): { during: VaultRegistry; after: VaultRegistry } {
  const others = settled.vaults.filter((entry) => entry.id !== to)
  const added: VaultRegistryEntry = { id: to, vaultId: toVaultId, since: now }
  const during: VaultRegistry = { v: 1, vaults: [...others, added], replacing: { from, to } }
  const after: VaultRegistry = {
    v: 1,
    vaults: [...others.filter((entry) => entry.id !== from), added],
  }
  return { during, after }
}

/** `registry` with the vault in folder `id` kept too (a new vault, or one added by an import). */
export function addToRegistry(
  registry: VaultRegistry,
  id: string,
  vaultId: string | null,
  now: number,
): VaultRegistry {
  const others = registry.vaults.filter((entry) => entry.id !== id)
  return { v: 1, vaults: [...others, { id, vaultId, since: now }] }
}

/** `registry` without the vault in folder `id` (a vault forgotten). */
export function removeFromRegistry(registry: VaultRegistry, id: string): VaultRegistry {
  return { v: 1, vaults: registry.vaults.filter((entry) => entry.id !== id) }
}

/**
 * The kept vault, other than the folders in `except`, whose vaultId is `vaultId`: two folders with
 * one vaultId would share what the device keeps by vaultId, so a vault is never added twice.
 */
export function keptWithVaultId(
  registry: VaultRegistry,
  vaultId: string | null,
  except: ReadonlySet<string> = new Set(),
): VaultRegistryEntry | undefined {
  if (vaultId === null) return undefined
  return registry.vaults.find((entry) => entry.vaultId === vaultId && !except.has(entry.id))
}

/** The folders a collection must leave alone: every registered one and the active one. */
export function sparedFolders(registry: VaultRegistry, active: string): Set<string> {
  return new Set([active, ...registry.vaults.map((entry) => entry.id)])
}

/**
 * The vault.json of `fs`, or null when there is none yet or it does not read well. Never throws:
 * the registry records the vaultId when it can and fills it in at a later opening.
 */
export async function readVaultInfo(fs: VaultFS): Promise<VaultInfo | null> {
  try {
    const stat = await fs.stat(VAULT_INFO_PATH)
    if (stat === null || stat.size > MAX_VAULT_INFO_BYTES) return null
    const parsed = parseVaultInfo((await fs.readText(VAULT_INFO_PATH)).text)
    return parsed.status === 'ok' ? parsed.info : null
  } catch {
    return null
  }
}

/** The vaultId in the vault.json of `fs`; null as for readVaultInfo. */
export async function readVaultId(fs: VaultFS): Promise<string | null> {
  return (await readVaultInfo(fs))?.vaultId ?? null
}
