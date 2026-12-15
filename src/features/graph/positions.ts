import type { LocalStore, VaultPath } from '@/platform/types'
import { pathKey } from '@/vault'

// Where the notes of the graph were laid out, kept on this device per vault (never in the vault:
// it is a view, and each device draws its own). Reopening the graph starts from them, so it does
// not lay everything out again. The global graph keeps one map for every filter (a note keeps its
// place in any of them); each local graph keeps its own, for the last notes it was drawn around.

/** The places kept for some notes: x, y of `paths[i]` at `xy[2i]`, `xy[2i + 1]`. */
export interface KeptLayout {
  paths: readonly VaultPath[]
  xy: Float32Array
}

/** Which graph a layout is of: the global one, or the local one around a note, at a depth. */
export type LayoutScope = { kind: 'global' } | { kind: 'local'; path: VaultPath; depth: number }

const GLOBAL_LIMIT = 20_000
const LOCAL_LIMIT = 20

const globalKey = (vaultId: string) => `graph-layout:${vaultId}`
const localKey = (vaultId: string) => `graph-layout-local:${vaultId}`

function isLayout(value: unknown): value is KeptLayout {
  if (typeof value !== 'object' || value === null) return false
  const { paths, xy } = value as Partial<KeptLayout>
  return (
    Array.isArray(paths) &&
    paths.every((path) => typeof path === 'string') &&
    xy instanceof Float32Array &&
    xy.length === paths.length * 2
  )
}

interface LocalEntry extends KeptLayout {
  scope: string
}

function localScope(scope: Extract<LayoutScope, { kind: 'local' }>): string {
  return `${String(scope.depth)}:${pathKey(scope.path)}`
}

function localEntries(value: unknown): LocalEntry[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (entry): entry is LocalEntry =>
      isLayout(entry) && typeof (entry as { scope?: unknown }).scope === 'string',
  )
}

/** The layout kept for `scope`, or null (none kept, unreadable, or kept by a later version). */
export async function readLayout(
  local: LocalStore,
  vaultId: string,
  scope: LayoutScope,
): Promise<KeptLayout | null> {
  try {
    if (scope.kind === 'global') {
      const value = await local.get<unknown>(globalKey(vaultId))
      return isLayout(value) ? value : null
    }
    const wanted = localScope(scope)
    const found = localEntries(await local.get<unknown>(localKey(vaultId))).find(
      (entry) => entry.scope === wanted,
    )
    return found === undefined ? null : { paths: found.paths, xy: found.xy }
  } catch {
    return null
  }
}

/** Keeps `layout` for `scope`: merged into the global map, or first among the local ones. */
export async function keepLayout(
  local: LocalStore,
  vaultId: string,
  scope: LayoutScope,
  layout: KeptLayout,
): Promise<void> {
  if (scope.kind === 'global') {
    const before = await readLayout(local, vaultId, scope)
    await local.set(globalKey(vaultId), mergeLayouts(before, layout, GLOBAL_LIMIT))
    return
  }
  const wanted = localScope(scope)
  const others = localEntries(await local.get<unknown>(localKey(vaultId)).catch(() => undefined))
    .filter((entry) => entry.scope !== wanted)
    .slice(0, LOCAL_LIMIT - 1)
  await local.set(localKey(vaultId), [
    { scope: wanted, paths: [...layout.paths], xy: layout.xy },
    ...others,
  ])
}

/** `older` with the places of `newer` over it, the newer first; at most `limit` notes. */
export function mergeLayouts(
  older: KeptLayout | null,
  newer: KeptLayout,
  limit: number,
): KeptLayout {
  const paths: VaultPath[] = []
  const values: number[] = []
  const seen = new Set<VaultPath>()
  const add = (layout: KeptLayout) => {
    for (const [i, path] of layout.paths.entries()) {
      if (paths.length >= limit) break
      if (seen.has(path)) continue
      seen.add(path)
      paths.push(path)
      values.push(layout.xy[2 * i] ?? 0, layout.xy[2 * i + 1] ?? 0)
    }
  }
  add(newer)
  if (older !== null) add(older)
  return { paths, xy: Float32Array.from(values) }
}

/**
 * Where each of `paths` starts from what was kept: x, y pairs with NaN for a note without a place,
 * and how many had one.
 */
export function startingPlaces(
  kept: KeptLayout | null,
  paths: readonly VaultPath[],
): { initial: Float32Array; known: number } {
  const initial = new Float32Array(paths.length * 2).fill(Number.NaN)
  if (kept === null) return { initial, known: 0 }
  const at = new Map<VaultPath, number>()
  kept.paths.forEach((path, i) => at.set(path, i))
  let known = 0
  paths.forEach((path, i) => {
    const from = at.get(path)
    if (from === undefined) return
    const x = kept.xy[2 * from]
    const y = kept.xy[2 * from + 1]
    if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return
    initial[2 * i] = x
    initial[2 * i + 1] = y
    known++
  })
  return { initial, known }
}

/** The heat a layout starts with: none when every note has a place, some for a few new, all for none. */
export function startingHeat(known: number, n: number): number {
  if (n === 0 || known === n) return 0
  if (known === 0) return 1
  return known / n > 0.8 ? 0.3 : 0.6
}
