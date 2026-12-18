// The motion of the graph's drawing, as plain numbers: the sway of the notes behind a drag of the
// background, the glide after it is let go, the camera easing to a zoom or a fit, the light coming
// up on the note under the pointer and its growing pop. Nothing here draws or reads the page; the
// view (view.ts) steps these once a frame and stops asking for frames when they all rest.
//
// Time is in seconds, distances in CSS pixels of the screen. Every step takes the frame's dt, so
// the motion runs at the same speed at 60 or 120 frames a second; the springs integrate in small
// substeps and a long frame (a tab coming back, a slow machine) is cut short, so nothing explodes.

/** The longest frame a step accounts for: past it, time just runs slower. */
const MAX_DT = 0.05
/** The springs' integration step: small enough to stay faithful at every stiffness used here. */
const SUBSTEP = 1 / 240

// ---- the camera ----------------------------------------------------------------------------------

export interface Camera {
  /** Screen = world × k + (x, y), in CSS pixels. */
  x: number
  y: number
  k: number
}

export const MIN_ZOOM = 0.03
export const MAX_ZOOM = 6

/** How quickly the camera reaches where it is sent (time constants, s): ~3× this to look done. */
export const CAMERA_EASE = {
  /** The wheel and the trackpad: each notch smoothed, still under the fingers. */
  wheel: 0.06,
  /** The zoom buttons and keys. */
  step: 0.085,
  /** Fitting the graph, and bringing the keyboard's note into view. */
  fit: 0.11,
} as const

/** `camera` zoomed by `factor` around the screen point (sx, sy), within the zoom's limits. */
export function zoomCamera(camera: Camera, factor: number, sx: number, sy: number): Camera {
  const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.k * factor))
  const wx = (sx - camera.x) / camera.k
  const wy = (sy - camera.y) / camera.k
  return { k, x: sx - wx * k, y: sy - wy * k }
}

/**
 * Moves `camera` (in place) toward `target`, the part of the way an exponential with time
 * constant `tau` covers in `dt`: an ease-out that follows a target that keeps changing (a wheel
 * turning). A zoom goes around the one screen point both cameras share, so the point under the
 * pointer stays under it all the way; the zoom eases in its logarithm, as the eye sees it. True
 * when the camera arrived (it is then exactly the target).
 */
export function chaseCamera(camera: Camera, target: Camera, dt: number, tau: number): boolean {
  const u = tau <= 0 ? 1 : 1 - Math.exp(-Math.max(dt, 0) / tau)
  const ratio = target.k / camera.k
  if (Math.abs(ratio - 1) < 1e-9) {
    camera.x += (target.x - camera.x) * u
    camera.y += (target.y - camera.y) * u
    camera.k = target.k
  } else {
    // The screen point that shows the same world point in both cameras.
    const fx = (camera.x * ratio - target.x) / (ratio - 1)
    const fy = (camera.y * ratio - target.y) / (ratio - 1)
    const scale = Math.pow(ratio, u)
    camera.x = fx - (fx - camera.x) * scale
    camera.y = fy - (fy - camera.y) * scale
    camera.k *= scale
  }
  const arrived =
    Math.abs(Math.log(camera.k / target.k)) < 1e-3 &&
    Math.abs(camera.x - target.x) < 0.5 &&
    Math.abs(camera.y - target.y) < 0.5
  if (arrived) {
    camera.x = target.x
    camera.y = target.y
    camera.k = target.k
  }
  return arrived
}

// ---- the glide -------------------------------------------------------------------------------------

/** How the glide slows down (time constant, s): it travels about its speed × this. */
const GLIDE_TAU = 0.3
/** Slower than this (px/s) when let go: no glide. */
const GLIDE_MIN = 120
/** A fling is capped here (px/s), so it never throws the graph out of sight. */
const GLIDE_MAX = 4000
/** The glide stops below this speed (px/s). */
const GLIDE_STOP = 10
/** The pointer's speed is read over its moves in this last stretch (ms)... */
const VELOCITY_WINDOW_MS = 80
/** ...and is zero when it rested this long before being let go (ms). */
const VELOCITY_REST_MS = 50

/** The pointer's recent moves, in a small ring: its speed when a drag is let go. */
export class PointerVelocity {
  private readonly times = new Float64Array(8)
  private readonly xs = new Float64Array(8)
  private readonly ys = new Float64Array(8)
  private count = 0
  private next = 0

  /** A position (CSS px) at time `t` (ms). */
  add(t: number, x: number, y: number): void {
    this.times[this.next] = t
    this.xs[this.next] = x
    this.ys[this.next] = y
    this.next = (this.next + 1) % 8
    this.count = Math.min(this.count + 1, 8)
  }

  clear(): void {
    this.count = 0
    this.next = 0
  }

  /** The speed at time `now` (ms), in px/s: zero when the pointer had stopped. */
  velocity(now: number): { x: number; y: number } {
    if (this.count < 2) return { x: 0, y: 0 }
    const last = (this.next + 7) % 8
    const lastTime = this.times[last] ?? 0
    if (now - lastTime > VELOCITY_REST_MS) return { x: 0, y: 0 }
    let first = last
    for (let back = 1; back < this.count; back++) {
      const slot = (last - back + 8) % 8
      if (lastTime - (this.times[slot] ?? 0) > VELOCITY_WINDOW_MS) break
      first = slot
    }
    const span = lastTime - (this.times[first] ?? 0)
    if (span < 8) return { x: 0, y: 0 }
    return {
      x: (((this.xs[last] ?? 0) - (this.xs[first] ?? 0)) / span) * 1000,
      y: (((this.ys[last] ?? 0) - (this.ys[first] ?? 0)) / span) * 1000,
    }
  }
}

export interface Glide {
  /** px/s */
  vx: number
  vy: number
}

/** The glide of a drag let go at (vx, vy) px/s, or null when it was let go too slowly. */
export function startGlide(vx: number, vy: number): Glide | null {
  const speed = Math.hypot(vx, vy)
  if (!(speed >= GLIDE_MIN)) return null
  const scale = speed > GLIDE_MAX ? GLIDE_MAX / speed : 1
  return { vx: vx * scale, vy: vy * scale }
}

/** Writes how far the glide goes in `dt` into `out` and slows it down; false once it stopped. */
export function stepGlide(glide: Glide, dt: number, out: { x: number; y: number }): boolean {
  const decay = Math.exp(-Math.max(dt, 0) / GLIDE_TAU)
  // The distance an exponentially slowing speed covers in dt, exactly.
  out.x = glide.vx * GLIDE_TAU * (1 - decay)
  out.y = glide.vy * GLIDE_TAU * (1 - decay)
  glide.vx *= decay
  glide.vy *= decay
  if (Math.hypot(glide.vx, glide.vy) >= GLIDE_STOP) return true
  glide.vx = 0
  glide.vy = 0
  return false
}

// ---- springs -------------------------------------------------------------------------------------

export interface Spring {
  value: number
  velocity: number
}

/**
 * Steps a damped spring toward `target`: `omega` its natural frequency (rad/s), `damping` its
 * damping ratio (under 1 overshoots). True when it rests (then exactly on the target).
 */
export function stepSpring(
  spring: Spring,
  target: number,
  omega: number,
  damping: number,
  dt: number,
): boolean {
  const time = Math.min(Math.max(dt, 0), MAX_DT)
  const steps = Math.max(1, Math.ceil(time / SUBSTEP))
  const h = time / steps
  const stiffness = omega * omega
  const friction = 2 * damping * omega
  let x = spring.value - target
  let v = spring.velocity
  for (let s = 0; s < steps; s++) {
    v += (-stiffness * x - friction * v) * h
    x += v * h
  }
  if (Math.abs(x) < 1e-3 && Math.abs(v) < 1e-2) {
    spring.value = target
    spring.velocity = 0
    return true
  }
  spring.value = target + x
  spring.velocity = v
  return false
}

/**
 * `value` moved toward `target` by an exponential with time constant `tau`: an ease-out that
 * answers at once and lands softly (~4τ to land). It lands exactly, within 2% of the way.
 */
export function follow(value: number, target: number, dt: number, tau: number): number {
  if (tau <= 0) return target
  const next = target + (value - target) * Math.exp(-Math.max(dt, 0) / tau)
  return Math.abs(next - target) < 0.02 ? target : next
}

// ---- the sway --------------------------------------------------------------------------------------

/** The furthest a note is drawn from its place (CSS px): a soft limit, approached, never passed. */
export const SWAY_LIMIT = 32
/** How much the swing loses each way: low enough to swing back past its place once or twice. */
const SWAY_DAMPING = 0.38
/** Past this distance from the hand (CSS px) a note trails as loosely as it is. */
const GRAB_REACH = 220
/** At rest: nearer than this (px, under a device pixel) and slower than this (px/s). */
const REST_OFFSET = 0.15
const REST_SPEED = 3

/** Each note's elastic offset from its place while the drawing is dragged, as flat arrays. */
export interface Sway {
  readonly n: number
  /** The offset of each note (x, y pairs, CSS px) and its speed (px/s). */
  readonly offset: Float32Array
  readonly velocity: Float32Array
  /** The offset to draw: `offset` under the soft limit. */
  readonly shown: Float32Array
  /** Each note's swing (rad/s) and how loosely it follows (0..1): fixed by its links. */
  readonly omega: Float32Array
  readonly looseness: Float32Array
  /** How much each note trails in this drag: its looseness, less near the hand. */
  readonly drag: Float32Array
  /** The camera's movement since the last step, waiting to be applied. */
  pendingX: number
  pendingY: number
  moving: boolean
}

/** A stable number in [0, 1) for node i (a hash, so neighbours in the list differ). */
function unit(i: number, salt: number): number {
  let h = Math.imul(i ^ salt, 0x9e3779b1)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca77)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae3d)
  h ^= h >>> 16
  return (h >>> 0) / 2 ** 32
}

/**
 * The sway of a graph whose node i has `degree[i]` links. A leaf hangs loose and swings slowly
 * (~1.4 Hz); each link holds a note more, so a hub barely trails and swings quicker (~2.5 Hz):
 * the leaves wave around the hubs. Each note's numbers vary a little by a hash of its index, so
 * the cloud ripples instead of sliding as one piece.
 */
export function createSway(degree: Uint32Array): Sway {
  const n = degree.length
  const looseness = new Float32Array(n)
  const omega = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const held = Math.max(0.1, Math.exp(-0.22 * Math.max((degree[i] ?? 0) - 1, 0)))
    const loose = Math.min(1, held * (0.85 + 0.3 * unit(i, 0x51)))
    looseness[i] = loose
    const hertz = (1.35 + 1.3 * (1 - loose)) * (0.94 + 0.12 * unit(i, 0xa7))
    omega[i] = 2 * Math.PI * hertz
  }
  return {
    n,
    offset: new Float32Array(2 * n),
    velocity: new Float32Array(2 * n),
    shown: new Float32Array(2 * n),
    omega,
    looseness,
    drag: looseness.slice(),
    pendingX: 0,
    pendingY: 0,
    moving: false,
  }
}

/**
 * A drag starts at screen point (gx, gy): the notes near the hand follow it closely, the far ones
 * trail as loosely as they are, as a jelly held at one point. Zoomed far out, where neighbours
 * are a few pixels apart, every note trails less (down to 0.3×, by the zoom's square root), so
 * the cloud ripples without smearing.
 */
export function grabSway(sway: Sway, xy: Float32Array, camera: Camera, gx: number, gy: number) {
  const zoomed = Math.min(1, Math.max(0.3, Math.sqrt(camera.k)))
  for (let i = 0; i < sway.n; i++) {
    const dx = (xy[2 * i] ?? 0) * camera.k + camera.x - gx
    const dy = (xy[2 * i + 1] ?? 0) * camera.k + camera.y - gy
    const distance = Math.sqrt(dx * dx + dy * dy)
    sway.drag[i] = (sway.looseness[i] ?? 0) * zoomed * (1 - Math.exp(-distance / GRAB_REACH))
  }
}

/** The drawing moved by (dx, dy) CSS px: each note is left behind by its share of it. */
export function pushSway(sway: Sway, dx: number, dy: number): void {
  sway.pendingX += dx
  sway.pendingY += dy
}

/** Node i is held by the pointer: drawn at its place, and out of this drag's sway. */
export function holdSway(sway: Sway, node: number): void {
  if (node < 0 || node >= sway.n) return
  sway.offset[2 * node] = 0
  sway.offset[2 * node + 1] = 0
  sway.velocity[2 * node] = 0
  sway.velocity[2 * node + 1] = 0
  sway.shown[2 * node] = 0
  sway.shown[2 * node + 1] = 0
  sway.drag[node] = 0
}

/** Every note at its place, at once (motion reduced, the tab hidden). */
export function stillSway(sway: Sway): void {
  sway.offset.fill(0)
  sway.velocity.fill(0)
  sway.shown.fill(0)
  sway.pendingX = 0
  sway.pendingY = 0
  sway.moving = false
}

/**
 * Applies what the drawing moved and swings every note `dt` further on its spring: O(n), nothing
 * allocated. False when every note rests at its place (and then nothing moves until a push).
 */
export function stepSway(sway: Sway, dt: number): boolean {
  const px = sway.pendingX
  const py = sway.pendingY
  sway.pendingX = 0
  sway.pendingY = 0
  if (!sway.moving && px === 0 && py === 0) return false
  const time = Math.min(Math.max(dt, 0), MAX_DT)
  const steps = Math.max(1, Math.ceil(time / SUBSTEP))
  const h = time / steps
  const { offset, velocity, shown, omega, drag } = sway
  let moving = false
  for (let i = 0; i < sway.n; i++) {
    const pull = drag[i] ?? 0
    let ox = (offset[2 * i] ?? 0) - px * pull
    let oy = (offset[2 * i + 1] ?? 0) - py * pull
    let vx = velocity[2 * i] ?? 0
    let vy = velocity[2 * i + 1] ?? 0
    const w = omega[i] ?? 0
    const stiffness = w * w
    const friction = 2 * SWAY_DAMPING * w
    for (let s = 0; s < steps; s++) {
      vx += (-stiffness * ox - friction * vx) * h
      vy += (-stiffness * oy - friction * vy) * h
      ox += vx * h
      oy += vy * h
    }
    if (
      Math.abs(ox) < REST_OFFSET &&
      Math.abs(oy) < REST_OFFSET &&
      Math.abs(vx) < REST_SPEED &&
      Math.abs(vy) < REST_SPEED
    ) {
      ox = 0
      oy = 0
      vx = 0
      vy = 0
    } else {
      moving = true
    }
    offset[2 * i] = ox
    offset[2 * i + 1] = oy
    velocity[2 * i] = vx
    velocity[2 * i + 1] = vy
    // The soft limit: a small offset as it is, a large one bent toward SWAY_LIMIT.
    const length = Math.sqrt(ox * ox + oy * oy)
    const scale = length > 0 ? (SWAY_LIMIT * Math.tanh(length / SWAY_LIMIT)) / length : 0
    shown[2 * i] = ox * scale
    shown[2 * i + 1] = oy * scale
  }
  sway.moving = moving
  return moving
}

// ---- the light on a note ---------------------------------------------------------------------------

/** How much larger the lit note grows (1.3×), on a short spring that pops a little past it. */
export const GROW = 0.3
const GROW_OMEGA = 24
const GROW_DAMPING = 0.55
/** The light coming up and going (time constant, s): ~170 ms to look done, either way. */
const FADE_TAU = 0.055
/** At most this many notes lit at once: the one lit now and a few still fading. */
export const MAX_LIGHTS = 4

/** A note lit, or one still fading after the pointer left it. */
export interface Light {
  node: number
  /** How lit, 0..1: its neighbours, its links and their names come up with it. */
  amount: number
  /** Lit now (coming up) or not (going). */
  on: boolean
  /** Its growth over its size (0 → GROW). */
  grow: Spring
}

/** Lights `node` (-1: none): the note lit before starts going, this one comes up (or back). */
export function lightUp(lights: Light[], node: number): void {
  let found = false
  for (const light of lights) {
    light.on = light.node === node
    if (light.on) found = true
  }
  if (node === -1 || found) return
  lights.push({ node, amount: 0, on: true, grow: { value: 0, velocity: 0 } })
  while (lights.length > MAX_LIGHTS) {
    let drop = -1
    let least = Infinity
    for (let j = 0; j < lights.length; j++) {
      const light = lights[j]
      if (light !== undefined && !light.on && light.amount < least) {
        least = light.amount
        drop = j
      }
    }
    if (drop === -1) break
    lights.splice(drop, 1)
  }
}

/**
 * Steps the lights `dt` on; a light that went out is forgotten. With `animate` false (motion
 * reduced) each one is at once what it is going to be, and nothing grows. True while one moves.
 */
export function stepLights(lights: Light[], dt: number, animate: boolean): boolean {
  let moving = false
  for (let j = lights.length - 1; j >= 0; j--) {
    const light = lights[j]
    if (light === undefined) continue
    const target = light.on ? 1 : 0
    if (animate) {
      light.amount = follow(light.amount, target, dt, FADE_TAU)
      const still = stepSpring(light.grow, light.on ? GROW : 0, GROW_OMEGA, GROW_DAMPING, dt)
      if (light.amount !== target || !still) moving = true
    } else {
      light.amount = target
      light.grow.value = 0
      light.grow.velocity = 0
    }
    if (!light.on && light.amount === 0 && light.grow.value === 0 && light.grow.velocity === 0) {
      lights.splice(j, 1)
    }
  }
  return moving
}

/**
 * Every light at once where it was going (the tab hidden, motion just reduced): the one lit stays
 * lit, grown unless motion is reduced; the ones going are gone.
 */
export function settleLights(lights: Light[], animate: boolean): void {
  for (let j = lights.length - 1; j >= 0; j--) {
    const light = lights[j]
    if (light === undefined) continue
    if (!light.on) {
      lights.splice(j, 1)
      continue
    }
    light.amount = 1
    light.grow.value = animate ? GROW : 0
    light.grow.velocity = 0
  }
}

/** How the rest of the drawing dims and comes back (time constant, s), as the light does. */
export const DIM_TAU = FADE_TAU

// ---- colours ---------------------------------------------------------------------------------------

export type Rgb = readonly [number, number, number]

/** The opaque colour `t` of the way from `a` to `b`. */
export function mixRgb(a: Rgb, b: Rgb, t: number): string {
  const channel = (index: 0 | 1 | 2) => String(Math.round(a[index] + (b[index] - a[index]) * t))
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`
}
