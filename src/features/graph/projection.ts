import type { Camera } from './motion'

// The sphere of notes seen from the screen: the layout's points (x, y, z) turned by the orbit (yaw
// around the vertical axis, then pitch around the horizontal one), seen in perspective from a
// little way in front, then placed by the 2D camera (zoom and pan, motion.ts). Plain numbers, no
// DOM: the view projects every note once a frame with `projectAll`, into arrays made once.
//
// Axes: x to the right, y down (as the screen), z away from the viewer. The front of the sphere is
// −z; a point there projects onto the camera's middle when the orbit is still.

/** How the sphere is turned: yaw around the vertical axis, pitch around the horizontal one (rad). */
export interface Orbit {
  yaw: number
  pitch: number
}

/** The middle of the notes and the distance of the farthest from it (layout units). */
export interface Sphere {
  cx: number
  cy: number
  cz: number
  radius: number
}

/** The farthest the sphere tips up or down: never over a pole, where up would turn upside down. */
export const PITCH_LIMIT = 1.35
/** The eye's distance from the middle, in radii: the near side a little larger, the far smaller. */
const DISTANCE = 3.2

/** The middle of `n` points (x, y, z triples) and how far the farthest lies from it. */
export function sphereOf(xyz: Float32Array, n: number): Sphere {
  let cx = 0
  let cy = 0
  let cz = 0
  for (let i = 0; i < n; i++) {
    cx += xyz[3 * i] ?? 0
    cy += xyz[3 * i + 1] ?? 0
    cz += xyz[3 * i + 2] ?? 0
  }
  const count = Math.max(n, 1)
  cx /= count
  cy /= count
  cz /= count
  let far = 0
  for (let i = 0; i < n; i++) {
    const dx = (xyz[3 * i] ?? 0) - cx
    const dy = (xyz[3 * i + 1] ?? 0) - cy
    const dz = (xyz[3 * i + 2] ?? 0) - cz
    far = Math.max(far, dx * dx + dy * dy + dz * dz)
  }
  return { cx, cy, cz, radius: Math.max(Math.sqrt(far), 1) }
}

/** Where a point is seen: its place on the picture plane, how much nearness enlarges it, how near. */
export interface Seen {
  /** On the picture plane, before the camera: screen = p × k + camera's x, y. */
  px: number
  py: number
  /** The perspective's enlargement: 1 at the middle's depth, more in front, less behind. */
  scale: number
  /** How far toward the viewer, −1 (the back of the sphere) to 1 (its front). */
  front: number
}

/** Where the layout point (x, y, z) is seen with the sphere turned by `orbit`. */
export function projectPoint(x: number, y: number, z: number, sphere: Sphere, orbit: Orbit): Seen {
  const cosY = Math.cos(orbit.yaw)
  const sinY = Math.sin(orbit.yaw)
  const cosP = Math.cos(orbit.pitch)
  const sinP = Math.sin(orbit.pitch)
  const dx = x - sphere.cx
  const dy = y - sphere.cy
  const dz = z - sphere.cz
  const x1 = cosY * dx + sinY * dz
  const z1 = -sinY * dx + cosY * dz
  const y2 = cosP * dy - sinP * z1
  const z2 = sinP * dy + cosP * z1
  const eye = sphere.radius * DISTANCE
  const scale = eye / Math.max(eye + z2, eye * 0.05)
  return { px: x1 * scale, py: y2 * scale, scale, front: -z2 / sphere.radius }
}

/** Every note as seen this frame: screen place (CSS px), enlargement and nearness. */
export interface Projection {
  sx: Float32Array
  sy: Float32Array
  scale: Float32Array
  front: Float32Array
}

export function createProjection(n: number): Projection {
  return {
    sx: new Float32Array(n),
    sy: new Float32Array(n),
    scale: new Float32Array(n),
    front: new Float32Array(n),
  }
}

/** Projects the `n` points of `xyz` into `out`, through the orbit and the camera. O(n), no allocation. */
export function projectAll(
  xyz: Float32Array,
  n: number,
  sphere: Sphere,
  orbit: Orbit,
  camera: Camera,
  out: Projection,
): void {
  const cosY = Math.cos(orbit.yaw)
  const sinY = Math.sin(orbit.yaw)
  const cosP = Math.cos(orbit.pitch)
  const sinP = Math.sin(orbit.pitch)
  const eye = sphere.radius * DISTANCE
  const near = eye * 0.05
  const inverse = 1 / sphere.radius
  const { sx, sy, scale, front } = out
  const { x: ox, y: oy, k } = camera
  for (let i = 0; i < n; i++) {
    const dx = (xyz[3 * i] ?? 0) - sphere.cx
    const dy = (xyz[3 * i + 1] ?? 0) - sphere.cy
    const dz = (xyz[3 * i + 2] ?? 0) - sphere.cz
    const x1 = cosY * dx + sinY * dz
    const z1 = -sinY * dx + cosY * dz
    const y2 = cosP * dy - sinP * z1
    const z2 = sinP * dy + cosP * z1
    const s = eye / Math.max(eye + z2, near)
    sx[i] = x1 * s * k + ox
    sy[i] = y2 * s * k + oy
    scale[i] = s
    front[i] = -z2 * inverse
  }
}

/** How far the sphere's silhouette reaches on the picture plane, in radii: a little past one. */
export const SILHOUETTE = DISTANCE / Math.sqrt(DISTANCE * DISTANCE - 1)

/**
 * The orbit that turns the point (dx, dy, dz) from the middle to face the viewer, in the middle:
 * yaw brings it into the vertical plane in front, pitch lifts it to the eye's height.
 */
export function frontOrbit(dx: number, dy: number, dz: number): Orbit {
  return { yaw: Math.atan2(dx, -dz), pitch: Math.atan2(-dy, Math.hypot(dx, dz)) }
}

/**
 * The orbit after a drag of (dx, dy) CSS px over a sphere of `radius` shown at zoom `k`: the point
 * under the hand at the front follows it, and the sphere never tips over a pole.
 */
export function dragOrbit(orbit: Orbit, dx: number, dy: number, radius: number, k: number): Orbit {
  const turned = { yaw: orbit.yaw, pitch: orbit.pitch }
  turnOrbit(turned, dx, dy, radius, k)
  return turned
}

/** dragOrbit, in place: what a frame does, so that it makes nothing new. */
export function turnOrbit(orbit: Orbit, dx: number, dy: number, radius: number, k: number): void {
  const perPixel = 1 / Math.max(radius * k, 1e-3)
  orbit.yaw -= dx * perPixel
  orbit.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, orbit.pitch + dy * perPixel))
}

/** `angle` brought into (−π, π]. */
export function wrapAngle(angle: number): number {
  const turn = 2 * Math.PI
  const wrapped = angle - turn * Math.floor((angle + Math.PI) / turn)
  return wrapped === -Math.PI ? Math.PI : wrapped
}

/**
 * `value` moved toward `target` the short way round (target plus any number of turns), by an
 * exponential with time constant `tau`; it lands exactly on that nearest equivalent.
 */
export function followAngle(value: number, target: number, dt: number, tau: number): number {
  const goal = value + wrapAngle(target - value)
  if (tau <= 0) return goal
  const next = goal + (value - goal) * Math.exp(-Math.max(dt, 0) / tau)
  return Math.abs(next - goal) < 1e-4 ? goal : next
}
