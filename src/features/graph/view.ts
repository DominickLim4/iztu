import { reducedMotion } from '@/ui/motion'
import type { GraphModel } from './model'
import {
  CAMERA_EASE,
  DIM_TAU,
  MAX_ZOOM,
  MIN_ZOOM,
  PointerVelocity,
  SPIN_IDLE_MS,
  chaseCamera,
  follow,
  lightUp,
  settleLights,
  startGlide,
  stepGlide,
  stepLights,
  stepSpin,
  zoomCamera,
  type Camera,
  type Glide,
  type Light,
} from './motion'
import {
  LINK_COLORS,
  TONE_COLORS,
  linkColor,
  linkLights,
  linkPhase,
  pathHash,
  toneOf,
} from './palette'
import {
  PITCH_LIMIT,
  SILHOUETTE,
  createProjection,
  followAngle,
  frontOrbit,
  projectAll,
  projectPoint,
  sphereOf,
  turnOrbit,
  wrapAngle,
  type Orbit,
  type Projection,
  type Sphere,
} from './projection'

// The graph as a sphere of glowing points on a dark ground, drawn on a 2D canvas: the layout's
// x, y, z turned by the orbit and seen in perspective (projection.ts), then placed by the 2D camera
// (zoom and pan). Each point is a small glow stamped from a sprite drawn once per colour, added to
// what is under it ('lighter'), so where points gather the cloud grows brighter, and the order of
// drawing does not matter (nothing is sorted). The far side is smaller and dimmer. No link shows
// at rest; the note under the pointer, or the one chosen, opens a fan of thin curved links in four
// colours with small lights running along them, its neighbours lit and the rest dimmed. A few
// names show in a faint grey beside the points, never on top of each other.
//
// It moves (motion.ts holds the numbers): the sphere turns slowly by itself when left alone, a
// drag turns it and it goes on turning a little after it is let go, the wheel and the pinch zoom
// along a short curve, and choosing a note turns the sphere to bring it to the front. Frames run
// only while something moves (the slow turn counts) and stop when it all rests; a hidden tab or a
// canvas out of sight draws nothing. The slow turn waits while the pointer is on the drawing or
// the drawing has the focus; the lights on the links stop 10 s after the last touch. Under reduced
// motion nothing turns by itself, no light runs, the camera never travels, and the light changes
// at once; a drag still turns the sphere. A graph too big for the device (frames too far apart)
// stops turning by itself and runs no lights; while the sphere stands still its points are drawn
// once on a layer of their own, and a frame only lays the light over it.

export interface ViewEvents {
  /** A click on a node: choose it; with Shift, Ctrl or ⌘, open it beside instead. */
  pick(node: number, event: { beside: boolean }): void
  /** A double click on a node: open its note. */
  open(node: number): void
  /** The node under the pointer changed (-1: none). */
  hover(node: number): void
  /** A click on the background: the note chosen is let go. */
  background(): void
  /** A frame was drawn: what follows a node on the page moves with it. */
  frame(): void
}

/** The glow sprite: drawn once per colour, this many device px across. */
const SPRITE = 64
/** Where the bright core ends, as a share of the sprite's radius: the rest is the glow. */
const CORE = 0.27
/**
 * On a very large graph the points are many and close: a short glow each (its core a larger share
 * of the sprite), so the device paints a quarter of the pixels.
 */
const CORE_TIGHT = 0.55
const TIGHT_FROM = 5000
/** The light running along a link: its core radius (CSS px), and one loop's length (s). */
const RUNNER_RADIUS = 1
const RUNNER_LOOP = 1.6
/** How lit the rest stays while a note is lit, and while the search has found others. */
const DIM_FLOOR = 0.18
const SEARCH_FLOOR = 0.2
/** A lit link's opacity, and how much it bends: its control point off the middle, by its length. */
const LINK_ALPHA = 0.72
const LINK_BEND = 0.06
/** A lit note's neighbours are drawn as discs at least this large (core radius, CSS px). */
const LIT_RADIUS = 4.5
/** After a drag is let go the sphere goes on turning, slowing with this time constant (s). */
const COAST_TAU = 0.5
/** The camera's trip to a chosen note: time constant of the turn (s); ~3× to look done. */
const TRIP_TAU = 0.14
/** A point under the pointer at least this near (CSS px) is hit; a finger reaches further. */
const REACH_MOUSE = 8
const REACH_TOUCH = 14
/**
 * A second press this soon after a click that chose a note (ms), and this near it (CSS px), is the
 * rest of a double click: it neither lets the note go nor chooses another, and the double click
 * opens the note the first click chose, wherever the trip has taken it since.
 */
const DOUBLE_MS = 500
const DOUBLE_REACH = 10
/** The lights along the links run this long after the last touch (ms), then stop (WCAG 2.2.2). */
const LIGHTS_FOR_MS = 10_000
/**
 * Frames slower than this (ms between two frames), this many in a row, mean the graph is too big
 * for this device to turn smoothly: the slow turn and the lights on the links stop for it.
 */
const SLOW_FRAME_MS = 40
const SLOW_FRAMES = 4
/** The faint names: their colour, how faint at most, and the grid that keeps them apart (px). */
const NAME_COLOR = '#93a0b8'
const NAME_LIT_COLOR = '#d5deef'
const NAME_ALPHA = 0.34
/** On a small graph the names are fewer and read as text: at least 4.5:1 on the ground. */
const NAME_FEW_COLOR = '#a3aec4'
const NAME_FEW_ALPHA = 0.8
const NAME_CELL = 6
const NAME_LENGTH = 30
/** Under this many notes the points are drawn larger, and every name may show. */
const FEW = 60
/** The DOM label of the chosen note, as the canvas keeps room for it (CSS px, from the point). */
const TAG_BOX = { dx: -14, dy: 10, width: 170, height: 48 }

/** Leitura e visão's text size (90 to 150%): the root's font size over the browser's 16 px. */
function rootScale(): number {
  const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  return Number.isFinite(size) && size > 0 ? size / 16 : 1
}

function rgbOf(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/**
 * A soft glowing disc of `color`, drawn once: a near-white core that turns into the colour, then a
 * glow fading to nothing. Stamped at any size; never a shadowBlur per point.
 */
function glowSprite(color: string, tight = false): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = SPRITE
  canvas.height = SPRITE
  const g = canvas.getContext('2d')
  if (g === null) return canvas
  const [r, green, b] = rgbOf(color)
  const tint = (white: number, alpha: number) =>
    `rgba(${String(Math.round(r + (255 - r) * white))}, ${String(Math.round(green + (255 - green) * white))}, ${String(Math.round(b + (255 - b) * white))}, ${String(alpha)})`
  const half = SPRITE / 2
  const gradient = g.createRadialGradient(half, half, 0, half, half, half)
  gradient.addColorStop(0, tint(0.75, 1))
  if (tight) {
    gradient.addColorStop(CORE_TIGHT * 0.45, tint(0.35, 1))
    gradient.addColorStop(CORE_TIGHT, tint(0, 0.9))
    gradient.addColorStop(0.78, tint(0, 0.25))
  } else {
    gradient.addColorStop(CORE * 0.45, tint(0.35, 1))
    gradient.addColorStop(CORE, tint(0, 0.9))
    gradient.addColorStop(CORE * 1.5, tint(0, 0.3))
    gradient.addColorStop(0.55, tint(0, 0.07))
  }
  gradient.addColorStop(1, tint(0, 0))
  g.fillStyle = gradient
  g.fillRect(0, 0, SPRITE, SPRITE)
  return canvas
}

interface Press {
  id: number
  node: number
  startX: number
  startY: number
  lastX: number
  lastY: number
  moved: boolean
  /** Shift or a button other than the main one: the drag moves the picture instead of turning it. */
  pan: boolean
  touch: boolean
  pinch: { distance: number; k: number; midX: number; midY: number } | null
}

export class GraphView {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D
  private readonly events: ViewEvents
  private model: GraphModel | null = null
  private xyz: Float32Array = new Float32Array()
  private sphere: Sphere = { cx: 0, cy: 0, cz: 0, radius: 1 }
  private seen: Projection = createProjection(0)
  /** How the sphere is turned now, and where a trip to a chosen note is turning it. */
  private readonly orbit: Orbit = { yaw: 0, pitch: 0 }
  private trip: Orbit | null = null
  /** The turn going on after a drag, in px/s of the hand. */
  private coast: Glide | null = null
  private readonly coastStep = { x: 0, y: 0 }
  private spin = 0
  private spinOn = true
  /**
   * When the person last touched the drawing (ms): the slow turn waits a while after it. It starts
   * when the drawing does, so the sphere holds still for that wait after it opens too.
   */
  private touched = performance.now()
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  /** The camera drawn, and the one it eases to; the zoom that fits the sphere. */
  private readonly camera: Camera = { x: 0, y: 0, k: 1 }
  private target: Camera = { x: 0, y: 0, k: 1 }
  private ease: number = CAMERA_EASE.fit
  private fitK = 1
  private readonly velocity = new PointerVelocity()
  private readonly lights: Light[] = []
  /** How far the rest of the drawing is set back by a lit note, and by the search (0..1). */
  private hoverDim = 0
  private searchDim = 0
  /** The seconds the lights on the links have run. */
  private time = 0
  private width = 0
  private height = 0
  private ratio = 1
  private reduced: boolean
  /** The canvas is on the screen, and the tab is shown: frames only then. */
  private onScreen = true
  private shown = true
  private frame = 0
  /** When the last step ran (ms), for the next step's dt. */
  private clock = 0
  private animating = false
  private hovered = -1
  private selected = -1
  private matches: Uint8Array | null = null
  /** The last search's matches, while its glow and dimming fade out. */
  private fading: Uint8Array | null = null
  private fitted = false
  /** A small graph's points are drawn larger: a few notes alone on the sphere would look lost. */
  private few = 1
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private press: Press | null = null
  private readonly sprites: HTMLCanvasElement[]
  private readonly tightSprites: HTMLCanvasElement[]
  /** The sprites the points are drawn with, and where their core ends: tight on a large graph. */
  private pointSprites: HTMLCanvasElement[] = []
  private pointCore = CORE
  private readonly linkSprites: HTMLCanvasElement[]
  private font = ''
  private fontSize = 11
  // Per-node buffers, made once per model: nothing is allocated while drawing.
  private boost = new Float32Array()
  private grow = new Float32Array()
  private named = new Uint8Array()
  /** Each name's width at the current font (NaN until measured), and the name as shown. */
  private nameWidth = new Float32Array()
  private names: string[] = []
  /** The nodes by how many links they have, the most first: whose names show first. */
  private priority = new Int32Array()
  private grid = new Uint8Array()
  private gridColumns = 0
  private gridRows = 0
  private readonly grown: number[] = []
  /** The notes lifted by the light in this frame. */
  private readonly boosted: number[] = []
  /** This frame's search matches (or the fading ones), the points' size, the names written. */
  private frameMatches: Uint8Array | null = null
  private frameSize = 1
  private nameCount = 0
  /** Each note's path hashed: a link keeps its colour whichever filter shows it. */
  private pathHash = new Uint32Array()
  /** The click that last chose a note, for the double click that follows it. */
  private lastPick: { node: number; at: number; x: number; y: number; beside: boolean } | null =
    null
  /** The pointer is over the canvas; the keyboard is on it: the slow turn waits for neither. */
  private pointerInside = false
  private focused = false
  /** The lights along the links are running in this frame. */
  private running = false
  /** Too many notes for this device to turn smoothly: no slow turn, no lights on the links. */
  private heavy = false
  private slowFrames = 0
  /** Where a trip is bringing the chosen note on the screen (CSS px), until it is there. */
  private landing: { x: number; y: number } | null = null
  /**
   * The projection is redone only when what it depends on changed: the places, the turn, the
   * camera, the size. Its version counts the times it was redone.
   */
  private positionsVersion = 0
  private readonly projectedFor = {
    positions: -1,
    yaw: Number.NaN,
    pitch: Number.NaN,
    x: Number.NaN,
    y: Number.NaN,
    k: Number.NaN,
  }
  private projection = 0
  /** The points drawn once, fully lit, for the frames in which the sphere does not move. */
  private readonly layer: HTMLCanvasElement
  private layerFor = -1
  private lastDrawnProjection = -1
  private readonly cleanup: (() => void)[] = []
  /** The last frame's time, in ms, for the measures. */
  lastFrameMs = 0

  constructor(canvas: HTMLCanvasElement, events: ViewEvents) {
    this.canvas = canvas
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('2D canvas not available')
    this.context = context
    this.events = events
    this.sprites = TONE_COLORS.map((color) => glowSprite(color))
    this.tightSprites = TONE_COLORS.map((color) => glowSprite(color, true))
    this.pointSprites = this.sprites
    this.linkSprites = LINK_COLORS.map((color) => glowSprite(color))
    this.layer = document.createElement('canvas')
    this.readFont()
    this.reduced = reducedMotion()
    const listen = <K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (event: HTMLElementEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ) => {
      canvas.addEventListener(type, handler, options)
      this.cleanup.push(() => {
        canvas.removeEventListener(type, handler, options)
      })
    }
    listen('pointerdown', (event) => {
      this.down(event)
    })
    listen('pointermove', (event) => {
      this.move(event)
    })
    listen('pointerup', (event) => {
      this.up(event, false)
    })
    listen('pointercancel', (event) => {
      this.up(event, true)
    })
    listen('pointerenter', () => {
      this.pointerInside = true
      this.touch()
    })
    listen('pointerleave', () => {
      this.pointerInside = false
      if (this.press === null) this.setHover(-1)
      this.scheduleIdle()
    })
    listen('focus', () => {
      // The keyboard's focus (not a click's): someone is reading the drawing note by note.
      this.focused = canvas.matches(':focus-visible')
      this.request()
    })
    listen('blur', () => {
      this.focused = false
      this.scheduleIdle()
    })
    listen('dblclick', (event) => {
      // The note the first click chose: the trip may have taken it from under the pointer since.
      const pick = this.lastPick
      this.lastPick = null
      if (pick !== null && performance.now() - pick.at < DOUBLE_MS * 2) {
        if (!pick.beside) this.events.open(pick.node)
        return
      }
      const rect = canvas.getBoundingClientRect()
      const node = this.nodeAt(event.clientX - rect.left, event.clientY - rect.top)
      if (node !== -1) this.events.open(node)
    })
    listen(
      'wheel',
      (event) => {
        event.preventDefault()
        this.touch()
        const rect = canvas.getBoundingClientRect()
        // A pinch on a trackpad comes as a wheel with Ctrl: it moves faster.
        const speed = event.ctrlKey ? 0.01 : 0.0015
        const factor = Math.exp(-event.deltaY * (event.deltaMode === 1 ? 20 : 1) * speed)
        this.zoomTo(
          zoomCamera(this.target, factor, event.clientX - rect.left, event.clientY - rect.top),
          CAMERA_EASE.wheel,
        )
      },
      { passive: false },
    )
    const resize = new ResizeObserver(() => {
      this.resize()
    })
    resize.observe(canvas)
    this.cleanup.push(() => {
      resize.disconnect()
    })
    // The canvas out of sight (a pane scrolled away, a screen behind): no frames for it.
    if (typeof IntersectionObserver === 'function') {
      const sight = new IntersectionObserver((entries) => {
        const entry = entries.at(-1)
        if (entry === undefined) return
        this.onScreen = entry.isIntersecting
        this.setShown()
      })
      sight.observe(canvas)
      this.cleanup.push(() => {
        sight.disconnect()
      })
    }
    // The text size lives on <html>, and so does the device's motion choice: a new size changes
    // the names' font; reduced motion lands what is moving.
    const root = new MutationObserver(() => {
      this.readFont()
      this.motionChanged()
    })
    root.observe(document.documentElement, { attributes: true })
    this.cleanup.push(() => {
      root.disconnect()
    })
    if (typeof matchMedia === 'function') {
      const system = matchMedia('(prefers-reduced-motion: reduce)')
      const changed = () => {
        this.motionChanged()
      }
      system.addEventListener('change', changed)
      this.cleanup.push(() => {
        system.removeEventListener('change', changed)
      })
    }
    // A hidden tab draws nothing: what was moving lands at once, and the next frame shows it.
    const visibility = () => {
      this.setShown()
    }
    document.addEventListener('visibilitychange', visibility)
    this.cleanup.push(() => {
      document.removeEventListener('visibilitychange', visibility)
    })
    this.resize()
  }

  destroy(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.clearIdle()
    for (const undo of this.cleanup.splice(0)) undo()
  }

  setModel(model: GraphModel, xyz: Float32Array): void {
    this.model = model
    this.hovered = -1
    this.selected = -1
    this.fitted = false
    this.trip = null
    this.coast = null
    this.landing = null
    this.lastPick = null
    this.heavy = false
    this.slowFrames = 0
    const n = model.n
    this.few = n >= FEW ? 1 : 1 + (0.8 * (FEW - n)) / FEW
    this.pointSprites = n > TIGHT_FROM ? this.tightSprites : this.sprites
    this.pointCore = n > TIGHT_FROM ? CORE_TIGHT : CORE
    this.pathHash = Uint32Array.from({ length: n }, (_, i) => pathHash(model.paths[i] ?? ''))
    this.seen = createProjection(n)
    this.boost = new Float32Array(n)
    this.grow = new Float32Array(n)
    this.named = new Uint8Array(n)
    this.nameWidth = new Float32Array(n).fill(Number.NaN)
    this.names = Array.from({ length: n }, (_, i) => {
      const text = model.labels[i] ?? ''
      return text.length > NAME_LENGTH ? `${text.slice(0, NAME_LENGTH - 1).trimEnd()}…` : text
    })
    this.priority = Int32Array.from({ length: n }, (_, i) => i).sort(
      (a, b) => (model.degree[b] ?? 0) - (model.degree[a] ?? 0) || a - b,
    )
    this.grown.length = 0
    this.lights.length = 0
    this.hoverDim = 0
    this.setPositions(xyz)
  }

  /** The layout's places (x, y, z triples): a frame of the layout, or the settled picture. */
  setPositions(xyz: Float32Array): void {
    this.xyz = xyz
    this.positionsVersion++
    const n = this.model?.n ?? 0
    if (xyz.length >= 3 * n && n > 0) this.sphere = sphereOf(xyz, n)
    this.fitIfReady()
    this.request()
  }

  positions(): Float32Array {
    return this.xyz
  }

  setMatches(matches: Uint8Array | null): void {
    if (matches === null && this.matches !== null) this.fading = this.matches
    this.matches = matches
    this.kick()
  }

  /**
   * Chooses `node` (-1: none): it lights up, and the sphere turns to bring it to the front, where
   * the card beside it has room (unless motion is reduced: then only a note off the screen is
   * brought onto it, at once).
   */
  setSelected(node: number): void {
    const before = this.selected
    this.selected = node
    if (node !== -1) this.touched = performance.now()
    if (node !== -1 && node !== before) this.travelTo(node)
    if (node === -1 && before !== -1) {
      // Let go: the camera comes back to the middle, at the zoom it has.
      this.trip = null
      this.landing = null
      this.zoomTo({ k: this.target.k, x: this.width / 2, y: this.height / 2 }, CAMERA_EASE.fit)
    }
    if (node === -1) {
      this.lastPick = null
      this.scheduleIdle()
    }
    lightUp(this.lights, this.lit())
    this.kick()
  }

  /**
   * Where the chosen note will rest on the screen (CSS px): where a trip is bringing it, or where
   * it is drawn now. The card waits for it there; the label follows the point.
   */
  destination(node: number): { x: number; y: number } | null {
    if (node === this.selected && this.landing !== null) return this.landing
    return this.screenOf(node)
  }

  /** Whether the sphere turns by itself when left alone (the tests and the measures turn it off). */
  setSpin(on: boolean): void {
    this.spinOn = on
    if (!on) this.spin = 0
    this.request()
  }

  /** The person did something with the drawing (a key, a button): the slow turn waits. */
  touch(): void {
    this.touched = performance.now()
    this.scheduleIdle()
    // The lights on the links, stopped after a while, run again.
    if (this.lights.length > 0 && !this.running && !this.reduced && !this.heavy) this.kick()
  }

  /** Eases the camera to show the whole sphere, with a margin (at once the first time, or with `now`). */
  fit(now = false): void {
    const model = this.model
    if (model === null || model.n === 0 || this.width === 0) return
    const margin = Math.min(48, Math.min(this.width, this.height) * 0.08)
    const reach = this.sphere.radius * SILHOUETTE
    const k = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, (Math.min(this.width, this.height) / 2 - margin) / Math.max(reach, 1)),
    )
    this.fitted = true
    this.fitK = k
    this.zoomTo({ k, x: this.width / 2, y: this.height / 2 }, CAMERA_EASE.fit, now)
  }

  /** Zooms by `factor` around the middle of the canvas (the buttons and the keys). */
  zoomBy(factor: number): void {
    this.touch()
    this.zoomTo(zoomCamera(this.target, factor, this.width / 2, this.height / 2), CAMERA_EASE.step)
  }

  /** The zoom the camera is at, or easing to. */
  zoom(): number {
    return this.target.k
  }

  /** How the sphere is turned now (yaw, pitch). */
  turn(): Orbit {
    return { yaw: this.orbit.yaw, pitch: this.orbit.pitch }
  }

  /** Whether frames are running: something turns, eases or fades. */
  moving(): boolean {
    return this.animating
  }

  /** Steps and draws now (the measures call it; everything else asks for a frame). */
  drawNow(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.tick()
  }

  /** Where a chosen note is brought to: left of the middle on a wide canvas, high on a narrow one. */
  anchor(): { x: number; y: number } {
    return this.width >= 640
      ? { x: this.width * 0.36, y: this.height * 0.42 }
      : { x: this.width / 2, y: this.height * 0.3 }
  }

  private fitIfReady(): void {
    const n = this.model?.n ?? 0
    if (!this.fitted && this.width > 0 && n > 0 && this.xyz.length >= 3 * n) this.fit(true)
  }

  /** Sends the camera to `target`, easing with time constant `ease` unless motion is reduced. */
  private zoomTo(target: Camera, ease: number, now = false): void {
    this.target = target
    this.ease = ease
    if (now || this.reduced) {
      Object.assign(this.camera, target)
      this.request()
    } else {
      this.kick()
    }
  }

  private lit(): number {
    return this.hovered !== -1 ? this.hovered : this.selected
  }

  /** Turns the sphere to bring `node` to the front at the anchor; under reduced motion, only onto the screen. */
  private travelTo(node: number): void {
    const n = this.model?.n ?? 0
    if (node < 0 || node >= n || this.xyz.length < 3 * n) return
    const x = this.xyz[3 * node] ?? 0
    const y = this.xyz[3 * node + 1] ?? 0
    const z = this.xyz[3 * node + 2] ?? 0
    const k = this.target.k
    if (this.reduced) {
      const at = projectPoint(x, y, z, this.sphere, this.orbit)
      const sx = at.px * k + this.target.x
      const sy = at.py * k + this.target.y
      const margin = 48
      if (sx >= margin && sx <= this.width - margin && sy >= margin && sy <= this.height - margin) {
        return
      }
      const anchor = this.anchor()
      this.zoomTo({ k, x: anchor.x - at.px * k, y: anchor.y - at.py * k }, 0, true)
      return
    }
    const front = frontOrbit(x - this.sphere.cx, y - this.sphere.cy, z - this.sphere.cz)
    const trip = {
      yaw: front.yaw,
      pitch: Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, front.pitch)),
    }
    // Where the note lands on the plane with that turn (off the middle when the pitch is held).
    const at = projectPoint(x, y, z, this.sphere, trip)
    const anchor = this.anchor()
    this.trip = trip
    this.coast = null
    this.landing = anchor
    this.zoomTo({ k, x: anchor.x - at.px * k, y: anchor.y - at.py * k }, CAMERA_EASE.fit)
  }

  private motionChanged(): void {
    const reduced = reducedMotion()
    if (reduced !== this.reduced) {
      this.reduced = reduced
      if (reduced) this.land()
    }
    this.request()
  }

  private setShown(): void {
    const shown = this.onScreen && document.visibilityState !== 'hidden'
    if (shown === this.shown) return
    this.shown = shown
    if (shown) {
      this.request()
      return
    }
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.clearIdle()
    this.land()
  }

  /** Everything at once where it was going: the camera, the turn, the light. */
  private land(): void {
    Object.assign(this.camera, this.target)
    if (this.trip !== null) Object.assign(this.orbit, this.trip)
    this.trip = null
    this.landing = null
    this.coast = null
    this.spin = 0
    settleLights(this.lights, !this.reduced)
    this.hoverDim = this.lit() === -1 ? 0 : 1
    this.searchDim = this.matches === null ? 0 : 1
    if (this.matches === null) this.fading = null
    this.setAnimating(false)
  }

  private readFont(): void {
    const scale = rootScale()
    const family =
      getComputedStyle(this.canvas).getPropertyValue('--font-sans').trim() ||
      'system-ui, sans-serif'
    const font = `500 ${String(11 * scale)}px ${family}`
    if (font === this.font) return
    this.font = font
    this.fontSize = 11 * scale
    this.nameWidth.fill(Number.NaN)
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    const ratio = window.devicePixelRatio || 1
    const width = Math.round(rect.width)
    const height = Math.round(rect.height)
    if (width === this.width && height === this.height && ratio === this.ratio) return
    // Keep what was in the middle in the middle.
    if (this.width > 0) {
      const dx = (width - this.width) / 2
      const dy = (height - this.height) / 2
      this.camera.x += dx
      this.camera.y += dy
      this.target = { ...this.target, x: this.target.x + dx, y: this.target.y + dy }
    }
    this.width = width
    this.height = height
    this.ratio = ratio
    this.canvas.width = Math.max(1, Math.round(width * ratio))
    this.canvas.height = Math.max(1, Math.round(height * ratio))
    this.gridColumns = Math.ceil(width / NAME_CELL) + 1
    this.gridRows = Math.ceil(height / NAME_CELL) + 1
    this.grid = new Uint8Array(this.gridColumns * this.gridRows)
    this.fitIfReady()
    this.request()
  }

  private request(): void {
    if (this.frame !== 0 || !this.shown) return
    // From rest, the first step counts from now, not from the last frame drawn long ago.
    if (!this.animating) this.clock = performance.now()
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.tick()
    })
  }

  /**
   * Something starts to move: frames run from now until everything rests (the first step counts
   * from now), and `moving()` says so at once. Under reduced motion it is one frame.
   */
  private kick(): void {
    this.request()
    if (!this.reduced && this.shown) this.setAnimating(true)
  }

  private setAnimating(on: boolean): void {
    if (on === this.animating) return
    this.animating = on
    this.canvas.toggleAttribute('data-moving', on)
  }

  /** The slow turn would play, but for the wait after a touch. */
  private couldSpin(): boolean {
    return (
      this.spinOn &&
      !this.reduced &&
      !this.heavy &&
      this.shown &&
      !this.pointerInside &&
      !this.focused &&
      (this.model?.n ?? 0) > 1 &&
      this.hovered === -1 &&
      this.selected === -1 &&
      this.press === null &&
      this.trip === null &&
      this.coast === null
    )
  }

  private clearIdle(): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer)
    this.idleTimer = null
  }

  /** Asks for a frame when the wait after the last touch ends, if the slow turn may play then. */
  private scheduleIdle(): void {
    this.clearIdle()
    if (!this.couldSpin()) return
    const wait = this.touched + SPIN_IDLE_MS - performance.now()
    if (wait <= 0) {
      this.request()
      return
    }
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null
      this.request()
    }, wait + 16)
  }

  /** Steps every motion by the time since the last step, draws, and asks for another frame while one moves. */
  private tick(): void {
    const started = performance.now()
    const interval = started - this.clock
    const dt = Math.min(Math.max(interval / 1000, 0), 0.05)
    this.clock = started
    // Frames one after another that come too far apart: this device cannot keep up with this
    // graph turning, so it stops turning by itself and the lights stop running.
    if (this.animating && !this.heavy) {
      this.slowFrames = interval > SLOW_FRAME_MS ? this.slowFrames + 1 : 0
      if (this.slowFrames >= SLOW_FRAMES) {
        this.heavy = true
        this.spin = 0
      }
    }
    const animate = !this.reduced
    let moving = false
    // The turn: after a drag, a trip to a chosen note, or the slow turn at rest.
    if (this.coast !== null) {
      const going = stepGlide(this.coast, dt, this.coastStep, COAST_TAU)
      turnOrbit(this.orbit, this.coastStep.x, this.coastStep.y, this.sphere.radius, this.camera.k)
      if (going) moving = true
      else this.coast = null
    }
    if (this.trip !== null) {
      this.orbit.yaw = followAngle(this.orbit.yaw, this.trip.yaw, dt, TRIP_TAU)
      this.orbit.pitch = followAngle(this.orbit.pitch, this.trip.pitch, dt, TRIP_TAU)
      const yawLeft = Math.abs(wrapAngle(this.orbit.yaw - this.trip.yaw))
      if (yawLeft < 1e-4 && Math.abs(this.orbit.pitch - this.trip.pitch) < 1e-4) this.trip = null
      else moving = true
    }
    const spinning = this.couldSpin() && started - this.touched >= SPIN_IDLE_MS
    this.spin = animate ? stepSpin(this.spin, spinning, dt) : 0
    if (this.spin !== 0) {
      this.orbit.yaw -= this.spin * dt
      moving = true
    }
    const { camera, target } = this
    if (camera.x !== target.x || camera.y !== target.y || camera.k !== target.k) {
      if (!animate) Object.assign(camera, target)
      else if (!chaseCamera(camera, target, dt, this.ease)) moving = true
    }
    const arrived = camera.x === target.x && camera.y === target.y && camera.k === target.k
    if (this.landing !== null && this.trip === null && arrived) this.landing = null
    if (stepLights(this.lights, dt, animate)) moving = true
    const hoverTo = this.lit() === -1 ? 0 : 1
    this.hoverDim = animate ? follow(this.hoverDim, hoverTo, dt, DIM_TAU) : hoverTo
    const searchTo = this.matches === null ? 0 : 1
    this.searchDim = animate ? follow(this.searchDim, searchTo, dt, DIM_TAU) : searchTo
    if (this.searchDim === 0) this.fading = null
    if (this.hoverDim !== hoverTo || this.searchDim !== searchTo) moving = true
    // The lights along a lit note's links keep running, for a while after the last touch.
    this.running =
      animate && !this.heavy && this.lights.length > 0 && started - this.touched < LIGHTS_FOR_MS
    if (this.running) {
      this.time += dt
      moving = true
    }
    this.draw()
    this.lastFrameMs = performance.now() - started
    this.setAnimating(moving)
    this.events.frame()
    if (moving) this.request()
    else this.scheduleIdle()
  }

  /** Projects every node through the orbit and the camera, as they are now. */
  private project(): boolean {
    const model = this.model
    if (model === null || model.n === 0 || this.xyz.length < 3 * model.n) return false
    const { orbit, camera, projectedFor: last } = this
    if (
      last.positions === this.positionsVersion &&
      last.yaw === orbit.yaw &&
      last.pitch === orbit.pitch &&
      last.x === camera.x &&
      last.y === camera.y &&
      last.k === camera.k
    ) {
      return true
    }
    projectAll(this.xyz, model.n, this.sphere, orbit, camera, this.seen)
    last.positions = this.positionsVersion
    last.yaw = orbit.yaw
    last.pitch = orbit.pitch
    last.x = camera.x
    last.y = camera.y
    last.k = camera.k
    this.projection++
    return true
  }

  /** How large the points are drawn for the zoom: they grow a little as it nears, never as much. */
  private pointScale(): number {
    return this.few * Math.max(0.75, Math.min(2.4, Math.sqrt(this.camera.k / this.fitK)))
  }

  /** The node under the point (CSS px of the canvas), or -1: the nearest, the front one on a tie. */
  nodeAt(sx: number, sy: number, reach = REACH_MOUSE): number {
    const model = this.model
    if (model === null || !this.project()) return -1
    const { sx: xs, sy: ys, scale, front } = this.seen
    const size = this.pointScale()
    let best = -1
    let bestScore = Infinity
    for (let i = 0; i < model.n; i++) {
      const dx = (xs[i] ?? 0) - sx
      const dy = (ys[i] ?? 0) - sy
      const r = (model.radius[i] ?? 1) * (scale[i] ?? 1) * size * (1 + (this.grow[i] ?? 0))
      const hit = Math.max(r * 2, reach)
      const d2 = dx * dx + dy * dy
      if (d2 > hit * hit) continue
      // Nearer the pointer first; between two about as near, the one in front.
      const score = Math.sqrt(d2) + (1 - (front[i] ?? 0)) * 2
      if (score < bestScore) {
        best = i
        bestScore = score
      }
    }
    return best
  }

  /** Where node i is drawn on the canvas, in CSS px; null when there is none. */
  screenOf(node: number): { x: number; y: number } | null {
    if (this.model === null || node < 0 || node >= this.model.n || !this.project()) return null
    return { x: this.seen.sx[node] ?? 0, y: this.seen.sy[node] ?? 0 }
  }

  /** Where every node is drawn (x, y pairs, CSS px): which way the arrows go from a note. */
  screenPositions(): Float32Array {
    const n = this.model?.n ?? 0
    const xy = new Float32Array(2 * n)
    if (!this.project()) return xy
    for (let i = 0; i < n; i++) {
      xy[2 * i] = this.seen.sx[i] ?? 0
      xy[2 * i + 1] = this.seen.sy[i] ?? 0
    }
    return xy
  }

  private local(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  private setHover(node: number): void {
    if (node === this.hovered) return
    this.hovered = node
    this.canvas.style.cursor = node === -1 ? '' : 'pointer'
    this.events.hover(node)
    lightUp(this.lights, this.lit())
    this.kick()
    if (node === -1) this.scheduleIdle()
  }

  private down(event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse' && event.button !== 1) return
    this.touch()
    const point = this.local(event)
    this.pointers.set(event.pointerId, point)
    this.canvas.setPointerCapture(event.pointerId)
    // A touch stops the turn where it is.
    this.coast = null
    this.trip = null
    const touch = event.pointerType === 'touch'
    if (this.pointers.size === 2) {
      // A second finger: a pinch (and a move of both) from here on, no turn, no click.
      const [a, b] = [...this.pointers.values()]
      this.press = {
        id: event.pointerId,
        node: -1,
        startX: point.x,
        startY: point.y,
        lastX: point.x,
        lastY: point.y,
        moved: true,
        pan: true,
        touch,
        pinch: {
          distance: Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0)),
          k: this.camera.k,
          midX: ((a?.x ?? 0) + (b?.x ?? 0)) / 2,
          midY: ((a?.y ?? 0) + (b?.y ?? 0)) / 2,
        },
      }
      return
    }
    this.press = {
      id: event.pointerId,
      node: this.nodeAt(point.x, point.y, touch ? REACH_TOUCH : REACH_MOUSE),
      startX: point.x,
      startY: point.y,
      lastX: point.x,
      lastY: point.y,
      moved: false,
      pan: event.shiftKey || event.button === 1,
      touch,
      pinch: null,
    }
    this.velocity.clear()
    this.velocity.add(performance.now(), point.x, point.y)
    this.request()
  }

  private move(event: PointerEvent): void {
    const point = this.local(event)
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, point)
    const press = this.press
    if (press === null) {
      // The pointer over the drawing: the slow turn waits, so a note stays where it is aimed at.
      this.touch()
      this.setHover(this.nodeAt(point.x, point.y))
      return
    }
    this.touch()
    if (press.pinch !== null) {
      const [a, b] = [...this.pointers.values()]
      if (a === undefined || b === undefined) return
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      const midX = (a.x + b.x) / 2
      const midY = (a.y + b.y) / 2
      const factor = (press.pinch.k * distance) / Math.max(press.pinch.distance, 1) / this.camera.k
      // The fingers are the motion: the zoom and the move follow them at once.
      const zoomed = zoomCamera(this.camera, factor, midX, midY)
      zoomed.x += midX - press.pinch.midX
      zoomed.y += midY - press.pinch.midY
      press.pinch.midX = midX
      press.pinch.midY = midY
      this.zoomTo(zoomed, 0, true)
      return
    }
    if (event.pointerId !== press.id) return
    if (!press.moved && Math.hypot(point.x - press.startX, point.y - press.startY) < 4) return
    if (!press.moved) this.setHover(-1)
    press.moved = true
    const dx = point.x - press.lastX
    const dy = point.y - press.lastY
    press.lastX = point.x
    press.lastY = point.y
    this.velocity.add(performance.now(), point.x, point.y)
    if (press.pan) {
      this.camera.x += dx
      this.camera.y += dy
      this.target = { ...this.target, x: this.target.x + dx, y: this.target.y + dy }
    } else {
      turnOrbit(this.orbit, dx, dy, this.sphere.radius, this.camera.k)
    }
    this.request()
  }

  private up(event: PointerEvent, cancelled: boolean): void {
    this.pointers.delete(event.pointerId)
    const press = this.press
    if (press === null) return
    if (press.pinch !== null) {
      if (this.pointers.size === 0) this.press = null
      return
    }
    if (event.pointerId !== press.id) return
    this.press = null
    this.touch()
    if (press.moved) {
      // Let go while turning: the sphere goes on turning and slows down.
      if (!cancelled && !this.reduced && !press.pan) {
        const speed = this.velocity.velocity(performance.now())
        this.coast = startGlide(speed.x, speed.y)
        this.kick()
      }
      return
    }
    if (cancelled) return
    const now = performance.now()
    const pick = this.lastPick
    if (
      pick !== null &&
      now - pick.at < DOUBLE_MS &&
      Math.hypot(press.startX - pick.x, press.startY - pick.y) <= DOUBLE_REACH
    ) {
      // The second press of a double click: the dblclick event opens the note first chosen.
      return
    }
    if (press.node === -1) {
      this.lastPick = null
      this.events.background()
      return
    }
    const beside = event.metaKey || event.ctrlKey || event.shiftKey
    this.lastPick = { node: press.node, at: now, x: press.startX, y: press.startY, beside }
    this.events.pick(press.node, { beside })
  }

  /** Whether note i is among what the search found (this frame). */
  private found(i: number): boolean {
    const matches = this.frameMatches
    return matches !== null && matches[i] === 1
  }

  /** How lit note i is this frame, 0 (set back) to 1. */
  private lightOf(i: number): number {
    const dimAll = this.hoverDim
    const matches = this.frameMatches
    const searched =
      matches !== null && matches[i] !== 1 ? 1 - this.searchDim * (1 - SEARCH_FLOOR) : 1
    return (1 - dimAll) * searched + dimAll * Math.min(1, this.boost[i] ?? 0)
  }

  /** How bright the points behind are drawn (the far side dimmer), 0.3 to 1. */
  private depthOf(i: number): number {
    return 0.3 + 0.7 * Math.pow(((this.seen.front[i] ?? 0) + 1) / 2, 1.3)
  }

  /** The core radius of point i as drawn (CSS px), before a light grows it. */
  private radiusOf(i: number): number {
    const model = this.model
    if (model === null) return 1
    return (model.radius[i] ?? 1) * (this.seen.scale[i] ?? 1) * this.frameSize
  }

  private stamp(
    g: CanvasRenderingContext2D,
    sprite: CanvasImageSource,
    x: number,
    y: number,
    half: number,
    alpha: number,
  ): void {
    g.globalAlpha = Math.min(1, alpha)
    g.drawImage(sprite, x - half, y - half, 2 * half, 2 * half)
  }

  private draw(): void {
    const { context: g, model, ratio, boost, grow, lights, boosted } = this
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    g.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (model === null || !this.project()) return
    this.frameSize = this.pointScale()
    this.frameMatches = this.matches ?? this.fading

    // The light, as a crossfade of scenes. With nothing lit every note shows (or, while searching,
    // what was found); with a note lit, only it and its neighbours. hoverDim is how far the lit
    // scenes have come in; among them each lit note (or one still fading) has its share.
    for (const i of this.grown) grow[i] = 0
    this.grown.length = 0
    boosted.length = 0
    let total = 0
    for (const light of lights) total += light.amount
    for (const light of lights) {
      grow[light.node] = light.grow.value
      this.grown.push(light.node)
      const share = total > 1e-6 ? light.amount / total : light.on ? 1 : 0
      this.lift(light.node, share)
      const last = model.offsets[light.node + 1] ?? 0
      for (let e = model.offsets[light.node] ?? 0; e < last; e++)
        this.lift(model.adj[e] ?? 0, share)
    }

    // Nothing moved since the last frame and nothing is searched: the points come from the layer
    // drawn once, set back as one, and only the lit ones are drawn again.
    const still = this.projection === this.lastDrawnProjection
    this.lastDrawnProjection = this.projection
    const fromLayer = still && this.frameMatches === null

    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    g.globalCompositeOperation = 'lighter'
    this.drawFans(g)
    if (fromLayer) this.drawFromLayer(g)
    else this.drawPoints(g)
    this.drawLit(g)
    g.globalCompositeOperation = 'source-over'
    this.drawNames()
    g.globalAlpha = 1

    // Put back what the light lifted for this frame.
    for (const i of boosted) boost[i] = 0
  }

  /** Adds `share` of light to note i for this frame. */
  private lift(i: number, share: number): void {
    if ((this.boost[i] ?? 0) === 0) this.boosted.push(i)
    this.boost[i] = (this.boost[i] ?? 0) + share
  }

  /** The fans of the lit notes: thin curves, one colour per link, and the lights along them. */
  private drawFans(g: CanvasRenderingContext2D): void {
    const { model, lights, ratio, pathHash: hash } = this
    if (model === null) return
    const { sx, sy } = this.seen
    const half = RUNNER_RADIUS / CORE
    for (const light of lights) {
      if (light.amount < 0.01) continue
      const a = light.node
      const ha = hash[a] ?? 0
      const ax = sx[a] ?? 0
      const ay = sy[a] ?? 0
      const first = model.offsets[a] ?? 0
      const last = model.offsets[a + 1] ?? 0
      g.lineWidth = 1 / ratio
      g.globalAlpha = LINK_ALPHA * light.amount
      for (let color = 0; color < LINK_COLORS.length; color++) {
        let any = false
        g.beginPath()
        for (let e = first; e < last; e++) {
          const b = model.adj[e] ?? 0
          const hb = hash[b] ?? 0
          if (linkColor(ha, hb) !== color) continue
          const bx = sx[b] ?? 0
          const by = sy[b] ?? 0
          const bend = (linkPhase(ha, hb) > 0.5 ? 1 : -1) * LINK_BEND
          g.moveTo(ax, ay)
          g.quadraticCurveTo(
            (ax + bx) / 2 - (by - ay) * bend,
            (ay + by) / 2 + (bx - ax) * bend,
            bx,
            by,
          )
          any = true
        }
        if (!any) continue
        g.strokeStyle = LINK_COLORS[color] ?? '#3b8bff'
        g.stroke()
      }
      if (!this.running) continue
      for (let e = first; e < last; e++) {
        const b = model.adj[e] ?? 0
        const hb = hash[b] ?? 0
        const bx = sx[b] ?? 0
        const by = sy[b] ?? 0
        const phase = linkPhase(ha, hb)
        const bend = (phase > 0.5 ? 1 : -1) * LINK_BEND
        const cx = (ax + bx) / 2 - (by - ay) * bend
        const cy = (ay + by) / 2 + (bx - ax) * bend
        const sprite = this.linkSprites[linkColor(ha, hb)]
        if (sprite === undefined) continue
        const runs = linkLights(ha, hb)
        for (let run = 0; run < runs; run++) {
          const t = (this.time / RUNNER_LOOP + phase + run / runs) % 1
          const u = 1 - t
          // Each light comes out of the chosen note and fades into the neighbour.
          this.stamp(
            g,
            sprite,
            u * u * ax + 2 * u * t * cx + t * t * bx,
            u * u * ay + 2 * u * t * cy + t * t * by,
            half,
            light.amount * Math.sqrt(Math.sin(Math.PI * t)),
          )
        }
      }
    }
  }

  /** Whether point i, at (x, y), is near enough the canvas to be drawn. */
  private onCanvas(x: number, y: number): boolean {
    const pad = 16
    return x >= -pad && x <= this.width + pad && y >= -pad && y <= this.height + pad
  }

  /** Every point: a glow each, smaller and dimmer behind, as lit as the light says. */
  private drawPoints(g: CanvasRenderingContext2D): void {
    const model = this.model
    if (model === null) return
    const { sx, sy } = this.seen
    const { grow } = this
    const dimAll = this.hoverDim
    const searchDim = this.searchDim
    for (let i = 0; i < model.n; i++) {
      const x = sx[i] ?? 0
      const y = sy[i] ?? 0
      if (!this.onCanvas(x, y)) continue
      const sprite = this.pointSprites[toneOf(model.kinds, model.center, i)]
      if (sprite === undefined) continue
      const depth = this.depthOf(i)
      const lit = DIM_FLOOR + (1 - DIM_FLOOR) * this.lightOf(i)
      let r = this.radiusOf(i) * (1 + (grow[i] ?? 0))
      const glow = this.found(i) ? searchDim * (1 - dimAll) : 0
      if (glow > 0) r *= 1 + 0.5 * glow
      const half = r / this.pointCore
      this.stamp(g, sprite, x, y, half, depth * lit)
      // What the search found: a wider glow around the point.
      if (glow > 0.02) this.stamp(g, sprite, x, y, half * 2.4, 0.45 * glow * depth)
    }
  }

  /** The points from the layer drawn once, set back as one; the lit ones raised to their light. */
  private drawFromLayer(g: CanvasRenderingContext2D): void {
    const model = this.model
    if (model === null) return
    if (
      this.layerFor !== this.projection ||
      this.layer.width !== this.canvas.width ||
      this.layer.height !== this.canvas.height
    ) {
      this.paintLayer()
    }
    const base = DIM_FLOOR + (1 - DIM_FLOOR) * (1 - this.hoverDim)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = base
    g.drawImage(this.layer, 0, 0)
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    const { sx, sy } = this.seen
    const { boosted, grow } = this
    for (const i of boosted) {
      const extra = DIM_FLOOR + (1 - DIM_FLOOR) * this.lightOf(i) - base
      const x = sx[i] ?? 0
      const y = sy[i] ?? 0
      const sprite = this.pointSprites[toneOf(model.kinds, model.center, i)]
      if (extra < 0.005 || sprite === undefined || !this.onCanvas(x, y)) continue
      const half = (this.radiusOf(i) * (1 + (grow[i] ?? 0))) / this.pointCore
      this.stamp(g, sprite, x, y, half, this.depthOf(i) * extra)
    }
  }

  /** Draws every point, fully lit, on the layer the still frames start from. */
  private paintLayer(): void {
    const model = this.model
    const layer = this.layer
    const lg = layer.getContext('2d')
    if (model === null || lg === null) return
    if (layer.width !== this.canvas.width) layer.width = this.canvas.width
    if (layer.height !== this.canvas.height) layer.height = this.canvas.height
    lg.setTransform(1, 0, 0, 1, 0, 0)
    lg.globalCompositeOperation = 'source-over'
    lg.globalAlpha = 1
    lg.clearRect(0, 0, layer.width, layer.height)
    lg.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    lg.globalCompositeOperation = 'lighter'
    const { sx, sy } = this.seen
    for (let i = 0; i < model.n; i++) {
      const x = sx[i] ?? 0
      const y = sy[i] ?? 0
      if (!this.onCanvas(x, y)) continue
      const sprite = this.pointSprites[toneOf(model.kinds, model.center, i)]
      if (sprite === undefined) continue
      this.stamp(lg, sprite, x, y, this.radiusOf(i) / this.pointCore, this.depthOf(i))
    }
    this.layerFor = this.projection
  }

  /**
   * A lit note's neighbours come up as larger, fuller discs with a halo, as in a fan of bright
   * points; the lit notes themselves get a wider glow, as lit as they are.
   */
  private drawLit(g: CanvasRenderingContext2D): void {
    const model = this.model
    if (model === null) return
    const { sx, sy } = this.seen
    const { boosted, boost, grow, lights } = this
    const dimAll = this.hoverDim
    for (const i of boosted) {
      const halo = dimAll * Math.min(1, boost[i] ?? 0)
      const x = sx[i] ?? 0
      const y = sy[i] ?? 0
      const sprite = this.sprites[toneOf(model.kinds, model.center, i)]
      if (halo < 0.02 || sprite === undefined || !this.onCanvas(x, y)) continue
      const depth = this.depthOf(i)
      const r = this.radiusOf(i) * (1 + (grow[i] ?? 0))
      const disc = r + (Math.max(r, LIT_RADIUS) - r) * halo
      this.stamp(g, sprite, x, y, disc / CORE, halo * depth)
      this.stamp(g, sprite, x, y, (disc / CORE) * 2.2, 0.35 * halo * depth)
    }
    for (const light of lights) {
      if (light.amount < 0.01) continue
      const i = light.node
      const sprite = this.sprites[toneOf(model.kinds, model.center, i)]
      if (sprite === undefined) continue
      const r = this.radiusOf(i) * (1 + (grow[i] ?? 0))
      this.stamp(g, sprite, sx[i] ?? 0, sy[i] ?? 0, (r / CORE) * 2.6, 0.6 * light.amount)
    }
  }

  private cell(value: number): number {
    return Math.floor(value / NAME_CELL)
  }

  /** Whether the box (CSS px) is free of names on the grid. */
  private nameFree(x0: number, y0: number, x1: number, y1: number): boolean {
    const { grid, gridColumns: columns, gridRows: rows } = this
    const lastRow = Math.min(rows - 1, this.cell(y1))
    const lastColumn = Math.min(columns - 1, this.cell(x1))
    for (let row = Math.max(0, this.cell(y0)); row <= lastRow; row++) {
      for (let column = Math.max(0, this.cell(x0)); column <= lastColumn; column++) {
        if (grid[row * columns + column] === 1) return false
      }
    }
    return true
  }

  /** Takes the box (CSS px) on the grid. */
  private nameTake(x0: number, y0: number, x1: number, y1: number): void {
    const { grid, gridColumns: columns, gridRows: rows } = this
    const lastRow = Math.min(rows - 1, this.cell(y1))
    const lastColumn = Math.min(columns - 1, this.cell(x1))
    for (let row = Math.max(0, this.cell(y0)); row <= lastRow; row++) {
      for (let column = Math.max(0, this.cell(x0)); column <= lastColumn; column++) {
        grid[row * columns + column] = 1
      }
    }
  }

  /** Writes the name of note i beside its point, if it has room; whether it did. */
  private placeName(i: number, alpha: number, color: string): boolean {
    const { named, nameWidth, names, context: g } = this
    if (named[i] === 1 || alpha < 0.03) return false
    const x = this.seen.sx[i] ?? 0
    const y = this.seen.sy[i] ?? 0
    let width = nameWidth[i] ?? Number.NaN
    if (Number.isNaN(width)) {
      width = g.measureText(names[i] ?? '').width
      nameWidth[i] = width
    }
    // Beside the point and its light, never on it: a lit point is larger, and glows wider.
    const r = this.radiusOf(i) * (1 + (this.grow[i] ?? 0))
    const lit = (this.boost[i] ?? 0) > 0 ? Math.max(r, LIT_RADIUS) * 1.8 : r
    const lineHalf = this.fontSize * 0.7
    const x0 = x + lit + 5
    const x1 = x0 + width
    if (x0 < 2 || x1 > this.width - 2 || y - lineHalf < 2 || y + lineHalf > this.height - 2) {
      return false
    }
    if (!this.nameFree(x0 - 2, y - lineHalf, x1 + 2, y + lineHalf)) return false
    this.nameTake(x0 - 2, y - lineHalf, x1 + 2, y + lineHalf)
    named[i] = 1
    g.globalAlpha = Math.min(1, alpha)
    g.fillStyle = color
    g.fillText(names[i] ?? '', x0, y)
    this.nameCount++
    return true
  }

  /**
   * A few names, faint, beside their points: first the lit notes' neighbours, then what the search
   * found, then the busiest notes on the near side. Each takes its room on a coarse grid, and a
   * name with no room is left out; the chosen note's own name is the label on the page.
   */
  private drawNames(): void {
    const model = this.model
    if (model === null) return
    const g = this.context
    const { sx, sy, front } = this.seen
    this.grid.fill(0)
    this.named.fill(0)
    this.nameCount = 0
    g.font = this.font
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    // The chosen note's label (on the page) keeps its room.
    if (this.selected !== -1) {
      const x = sx[this.selected] ?? 0
      const y = sy[this.selected] ?? 0
      this.nameTake(
        x + TAG_BOX.dx,
        y + TAG_BOX.dy,
        x + TAG_BOX.dx + TAG_BOX.width,
        y + TAG_BOX.dy + TAG_BOX.height,
      )
    }
    const { lights } = this
    // The note under the pointer, then the lit notes' neighbours.
    for (const light of lights) {
      if (light.node !== this.selected) {
        this.placeName(light.node, light.amount, NAME_LIT_COLOR)
      }
    }
    for (const light of lights) {
      let shown = 0
      const last = model.offsets[light.node + 1] ?? 0
      for (let e = model.offsets[light.node] ?? 0; e < last && shown < 24; e++) {
        const other = model.adj[e] ?? 0
        if (other === this.selected) continue
        const alpha = 0.8 * light.amount * this.lightOf(other)
        if (this.placeName(other, alpha, NAME_LIT_COLOR)) shown++
      }
    }
    if (this.frameMatches !== null) {
      const alpha = 0.85 * this.searchDim * (1 - this.hoverDim)
      let shown = 0
      for (let i = 0; i < model.n && shown < 30; i++) {
        if (this.found(i) && i !== this.selected && this.placeName(i, alpha, NAME_LIT_COLOR)) {
          shown++
        }
      }
    }
    // The busiest notes on the near side, as many as the canvas has room for. On a small graph
    // the far side's names show too, and every name reads as text (4.5:1 on the ground).
    const few = model.n < FEW
    const limit = Math.min(48, Math.round((this.width * this.height) / 26_000))
    const quiet = (few ? NAME_FEW_ALPHA : NAME_ALPHA) * (1 - 0.8 * this.hoverDim)
    if (quiet < 0.03) return
    const nearest = few ? -0.6 : 0.15
    const color = few ? NAME_FEW_COLOR : NAME_COLOR
    for (let slot = 0; slot < this.priority.length && this.nameCount < limit; slot++) {
      const i = this.priority[slot] ?? 0
      const near = front[i] ?? 0
      if (near < nearest || i === this.selected) continue
      const fade = few ? 1 : Math.min(1, (near - nearest) * 2.5)
      this.placeName(i, quiet * fade * this.lightOf(i), color)
    }
  }
}
