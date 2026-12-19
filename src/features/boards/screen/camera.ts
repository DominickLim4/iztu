import { pathKey } from '@/vault'

// Where each board was looked at last (its camera: the point at the top left and the zoom), kept
// on this device and never in the vault: looking around a board is not a change of it. One value
// per vault on the device, the boards by path, the most recent MAX_CAMERAS kept. Read from the
// device as untrusted: anything that is not a camera is left out.

export interface Camera {
  x: number
  y: number
  zoom: number
}

interface Kept extends Camera {
  /** When it was kept, to forget the oldest. */
  at: number
}

export type Cameras = Readonly<Record<string, Kept>>

/** Zoom from 10% to 400%. */
export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 4
export const MAX_CAMERAS = 200

/** The device key of the cameras of the vault `vaultId`. */
export function cameraKey(vaultId: string): string {
  return `boards-camera:${vaultId}`
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

export function parseCameras(raw: unknown): Cameras {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const out: Record<string, Kept> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== 'object' || value === null) continue
    const { x, y, zoom, at } = value as Record<string, unknown>
    if (!finite(x) || !finite(y) || !finite(zoom) || zoom <= 0 || !finite(at)) continue
    Object.defineProperty(out, key, {
      value: { x, y, zoom: clampZoom(zoom), at },
      enumerable: true,
      writable: true,
      configurable: true,
    })
  }
  return out
}

/** The camera kept for the board at `path`; null when none is. */
export function cameraOf(cameras: Cameras, path: string): Camera | null {
  const key = pathKey(path)
  if (!Object.hasOwn(cameras, key)) return null
  const kept = cameras[key]
  return kept === undefined ? null : { x: kept.x, y: kept.y, zoom: kept.zoom }
}

/** The cameras with the board at `path` looked at as `camera` now (`at`), the oldest forgotten. */
export function withCamera(cameras: Cameras, path: string, camera: Camera, at: number): Cameras {
  const key = pathKey(path)
  const entries = Object.entries(cameras).filter(([other]) => other !== key)
  entries.push([
    key,
    {
      x: Math.round(camera.x * 10) / 10,
      y: Math.round(camera.y * 10) / 10,
      zoom: Math.round(clampZoom(camera.zoom) * 1000) / 1000,
      at,
    },
  ])
  entries.sort((a, b) => a[1].at - b[1].at)
  const out: Record<string, Kept> = {}
  for (const [name, kept] of entries.slice(-MAX_CAMERAS)) {
    Object.defineProperty(out, name, {
      value: kept,
      enumerable: true,
      writable: true,
      configurable: true,
    })
  }
  return out
}
