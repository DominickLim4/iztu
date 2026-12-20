import type { LocalStore, VaultPath } from '@/platform/types'
import { pathKey } from '@/vault'
import { shellRadius } from './force'

// Where the notes of the graph were laid out, kept on this device per vault (never in the vault:
// it is a view, and each device draws its own). Reopening the graph starts from them, so it does
// not lay everything out again. The global graph keeps one map for every filter (a note keeps its
// place in any of them); each local graph keeps its own, for the last notes it was drawn around.
//
// Places are x, y, z since the graph became a sphere (2026-12-19). A map kept before then has only
// x, y (a flat picture): it is read all the same, wrapped onto the sphere so notes that were near
// stay near, and marked `flat` so the layout settles it once on the shell.

/** The places kept for some notes: x, y, z of `paths[i]` at `xyz[3i]`, `xyz[3i + 1]`, `xyz[3i + 2]`. */
export interface KeptLayout {
  paths: readonly VaultPath[]
  xyz: Float32Array
  /** Read from a flat map of an older version: the depth was made up, and wants settling. */
  flat?: boolean
}

/** Which graph a layout is of: the global one, or the local one around a note, at a depth. */
export type LayoutScope = { kind: 'global' } | { kind: 'local'; path: VaultPath; depth: number }

const GLOBAL_LIMIT = 20_000
const LOCAL_LIMIT = 20

const globalKey = (vaultId: string) => `graph-layout:${vaultId}`
const localKey = (vaultId: string) => `graph-layout-local:${vaultId}`

function stringList(value: unknown): value is VaultPath[] {
  return Array.isArray(value) && value.every((path) => typeof path === 'string')
}

/**
 * The flat places `xy` wrapped onto a sphere of radius `radius`: the picture's middle faces the
 * viewer (−z) and its rim goes round to the back. Lambert's azimuthal equal-area projection, read
 * backwards: areas keep their share, and neighbours on the plane stay neighbours on the sphere.
 */
export function wrapFlat(xy: Float32Array, radius: number): Float32Array {
  const n = Math.floor(xy.length / 2)
  const xyz = new Float32Array(3 * n)
  if (n === 0) return xyz
  let mx = 0
  let my = 0
  let finite = 0
  for (let i = 0; i < n; i++) {
    const x = xy[2 * i] ?? Number.NaN
    const y = xy[2 * i + 1] ?? Number.NaN
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    mx += x
    my += y
    finite++
  }
  mx /= Math.max(finite, 1)
  my /= Math.max(finite, 1)
  let far = 0
  for (let i = 0; i < n; i++) {
    const x = (xy[2 * i] ?? Number.NaN) - mx
    const y = (xy[2 * i + 1] ?? Number.NaN) - my
    if (Number.isFinite(x) && Number.isFinite(y)) far = Math.max(far, Math.hypot(x, y))
  }
  // The whole picture fits in a disc of radius 1.9 (2 would close it on the back's one point).
  const scale = far > 0 ? 1.9 / far : 0
  for (let i = 0; i < n; i++) {
    const x = ((xy[2 * i] ?? Number.NaN) - mx) * scale
    const y = ((xy[2 * i + 1] ?? Number.NaN) - my) * scale
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      xyz.fill(Number.NaN, 3 * i, 3 * i + 3)
      continue
    }
    const rho2 = x * x + y * y
    const factor = Math.sqrt(Math.max(0, 1 - rho2 / 4))
    xyz[3 * i] = x * factor * radius
    xyz[3 * i + 1] = y * factor * radius
    xyz[3 * i + 2] = (-1 + rho2 / 2) * radius
  }
  return xyz
}

/** A layout as stored, of this version (x, y, z) or of an older one (x, y), or null. */
function asLayout(value: unknown): KeptLayout | null {
  if (typeof value !== 'object' || value === null) return null
  const { paths, xyz, xy, flat } = value as {
    paths?: unknown
    xyz?: unknown
    xy?: unknown
    flat?: unknown
  }
  if (!stringList(paths)) return null
  if (xyz instanceof Float32Array && xyz.length === paths.length * 3) {
    return flat === true ? { paths, xyz, flat: true } : { paths, xyz }
  }
  if (xy instanceof Float32Array && xy.length === paths.length * 2) {
    return { paths, xyz: wrapFlat(xy, shellRadius(paths.length)), flat: true }
  }
  return null
}

interface LocalEntry extends KeptLayout {
  scope: string
}

function localScope(scope: Extract<LayoutScope, { kind: 'local' }>): string {
  return `${String(scope.depth)}:${pathKey(scope.path)}`
}

function localEntries(value: unknown): LocalEntry[] {
  if (!Array.isArray(value)) return []
  const entries: LocalEntry[] = []
  for (const entry of value) {
    const scope = (entry as { scope?: unknown } | null)?.scope
    const layout = asLayout(entry)
    if (layout !== null && typeof scope === 'string') entries.push({ ...layout, scope })
  }
  return entries
}

/** The layout kept for `scope`, or null (none kept, unreadable, or kept by a later version). */
export async function readLayout(
  local: LocalStore,
  vaultId: string,
  scope: LayoutScope,
): Promise<KeptLayout | null> {
  try {
    if (scope.kind === 'global') return asLayout(await local.get<unknown>(globalKey(vaultId)))
    const wanted = localScope(scope)
    const found = localEntries(await local.get<unknown>(localKey(vaultId))).find(
      (entry) => entry.scope === wanted,
    )
    if (found === undefined) return null
    return {
      paths: found.paths,
      xyz: found.xyz,
      ...(found.flat === true ? { flat: true } : {}),
    }
  } catch {
    return null
  }
}

/**
 * What is written: the places, always of this version; a map wrapped from an older flat one says
 * so, so that it is still settled when its graph is opened.
 */
function stored(layout: KeptLayout): { paths: VaultPath[]; xyz: Float32Array; flat?: true } {
  return {
    paths: [...layout.paths],
    xyz: layout.xyz,
    ...(layout.flat === true ? { flat: true as const } : {}),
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
    await local.set(globalKey(vaultId), stored(mergeLayouts(before, layout, GLOBAL_LIMIT)))
    return
  }
  const wanted = localScope(scope)
  const others = localEntries(await local.get<unknown>(localKey(vaultId)).catch(() => undefined))
    .filter((entry) => entry.scope !== wanted)
    .slice(0, LOCAL_LIMIT - 1)
  await local.set(localKey(vaultId), [
    { scope: wanted, ...stored(layout) },
    ...others.map((entry) => ({ scope: entry.scope, ...stored(entry) })),
  ])
}

/**
 * `older` with the places of `newer` over it, the newer first; at most `limit` notes. An older
 * flat map is left out: its made-up depth would not match the newer places.
 */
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
      values.push(layout.xyz[3 * i] ?? 0, layout.xyz[3 * i + 1] ?? 0, layout.xyz[3 * i + 2] ?? 0)
    }
  }
  add(newer)
  if (older !== null && older.flat !== true) add(older)
  return { paths, xyz: Float32Array.from(values) }
}

/**
 * Where each of `paths` starts from what was kept: x, y, z triples with NaN for a note without a
 * place, how many had one, and whether those came from a flat map.
 */
export function startingPlaces(
  kept: KeptLayout | null,
  paths: readonly VaultPath[],
): { initial: Float32Array; known: number; flat: boolean } {
  const initial = new Float32Array(paths.length * 3).fill(Number.NaN)
  if (kept === null) return { initial, known: 0, flat: false }
  const at = new Map<VaultPath, number>()
  kept.paths.forEach((path, i) => at.set(path, i))
  let known = 0
  paths.forEach((path, i) => {
    const from = at.get(path)
    if (from === undefined) return
    const x = kept.xyz[3 * from]
    const y = kept.xyz[3 * from + 1]
    const z = kept.xyz[3 * from + 2]
    if (
      x === undefined ||
      y === undefined ||
      z === undefined ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z)
    ) {
      return
    }
    initial[3 * i] = x
    initial[3 * i + 1] = y
    initial[3 * i + 2] = z
    known++
  })
  return { initial, known, flat: kept.flat === true }
}

/**
 * The heat a layout starts with: none when every note has a place, some for a few new, all for
 * none; a flat map from an older version is warmed enough to settle onto the shell.
 */
export function startingHeat(known: number, n: number, flat = false): number {
  if (n === 0) return 0
  if (known === 0) return 1
  if (flat) return 0.6
  if (known === n) return 0
  return known / n > 0.8 ? 0.3 : 0.6
}
