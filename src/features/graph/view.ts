import { reducedMotion } from '@/ui/motion'
import { GRAPH_KIND } from '@/vault/contrib/graph-queries'
import { neighbours, type GraphModel } from './model'
import {
  CAMERA_EASE,
  DIM_TAU,
  MAX_ZOOM,
  MIN_ZOOM,
  PointerVelocity,
  chaseCamera,
  createSway,
  follow,
  grabSway,
  holdSway,
  lightUp,
  mixRgb,
  pushSway,
  settleLights,
  startGlide,
  stepGlide,
  stepLights,
  stepSway,
  stillSway,
  zoomCamera,
  type Camera,
  type Glide,
  type Light,
  type Rgb,
  type Sway,
} from './motion'

// The graph drawn on a 2D canvas, and the pointer on it. One stroke for the quiet links and one
// fill per colour of node each frame; what is off the screen is skipped; names only where they
// can be read (a large node, enough zoom, the node under the pointer or the keyboard, its
// neighbours); sharp on any devicePixelRatio. Colours are the theme's tokens, read from the
// canvas's styles.
//
// It moves (motion.ts holds the numbers): the notes sway behind a drag of the background and
// swing back when it stops or is let go, the drag glides on after it, zooms and fits ease, and
// the note under the pointer (or the keyboard) grows with a pop and a halo while its neighbours
// light up and the rest dims, both ways in ~170 ms. Frames run only while something moves and
// stop by themselves when it all rests; a hidden tab lands everything at once. Under reduced
// motion nothing travels: zoom and fit jump, nothing sways or glides, the light changes at once.

/** The theme's colours, resolved: every in-between tone the drawing uses is made once here. */
export interface ViewColors {
  sheet: string
  text: string
  muted: string
  accent: string
  focus: string
  /** A quiet link at each level of light: set back (0) to as usual (LEVELS - 1). */
  link: string[]
  /** A lit link, [quiet link's level][light's level]: from the quiet link to the accent. */
  litLink: string[][]
  /** A note of each tone (TONE) at each level of light: set back (0) to its own colour. */
  node: string[][]
  /** The search's rings, from the ground (0) to the accent. */
  ring: string[]
  /** The names' font: the theme's face, at the small size scaled by the device's text size. */
  font: string
}

export interface ViewEvents {
  /** A click on a node (no drag): open its note. */
  open(node: number, event: { beside: boolean }): void
  /** The node under the pointer changed (-1: none). */
  hover(node: number): void
  /** A node is dragged to x, y (the layout's units); `end` when it is let go. */
  drag(node: number, x: number, y: number, end: boolean): void
  /** A click on the background: the keyboard's node is let go. */
  background(): void
}

/** Names show on nodes at least this large on screen (CSS px)... */
const LABEL_RADIUS = 7
/** ...or on every node from this zoom on; they fade in over a little below each. */
const LABEL_ZOOM = 1.6
/** At most this many names a frame: past it the screen is a crowd anyway. */
const LABEL_LIMIT = 350
/** How much of the secondary text's colour a link takes; and a link and a note while another note is lit. */
const LINK = 0.5
const LINK_DIM = 0.18
const NODE_DIM = 0.22
/** Just under one device pixel: the width the canvas draws as a hairline. */
const HAIRLINE = 0.98
/**
 * The steps between set back and lit. A colour in between is one of these, made once per theme:
 * a fill or a stroke takes an opaque colour, never a faded one (see `readColors`), and a whole
 * group of notes at the same step still goes in one fill.
 */
const LEVELS = 16
/** The tones of a note: a note, a course or lesson, a roadmap, the note of a local graph. */
const TONE = { note: 0, course: 1, roadmap: 2, center: 3 } as const
const TONES = 4
/** The halo around the lit note: two soft discs of the accent, this far out (CSS px) and this strong. */
const HALO = [
  { gap: 10, alpha: 0.1 },
  { gap: 5, alpha: 0.2 },
] as const
/** A node no bucket holds this frame (off the screen, or lit and drawn on top). */
const UNDRAWN = 255

function level(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * (LEVELS - 1))
}

/** Leitura e visão's text size (90 to 150%): the root's font size over the browser's 16 px. */
function rootScale(): number {
  const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  return Number.isFinite(size) && size > 0 ? size / 16 : 1
}

function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/**
 * The theme's colours, each tone in between made opaque. A faded path drawn with globalAlpha
 * makes the canvas rasterize the whole path into a mask first (overlaps must not add up): ~100 ms
 * a frame with 10,000 links zoomed in. An opaque colour is drawn straight; so a link or a note
 * coming up or going steps through opaque colours, not through alpha.
 */
function readColors(element: Element): ViewColors {
  const style = getComputedStyle(element)
  const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  const probe = document.createElement('canvas')
  probe.width = 1
  probe.height = 1
  const g = probe.getContext('2d', { willReadFrequently: true })
  /** `top` at `alpha` over `under`, as the canvas paints it. */
  const paint = (top: string, under: string, alpha: number): Rgb => {
    if (g === null) return [128, 128, 128]
    g.globalAlpha = 1
    g.fillStyle = under
    g.fillRect(0, 0, 1, 1)
    g.globalAlpha = alpha
    g.fillStyle = top
    g.fillRect(0, 0, 1, 1)
    const [r = 0, green = 0, b = 0] = g.getImageData(0, 0, 1, 1).data
    return [r, green, b]
  }
  const surfaceToken = token('--surface', '#f4f4f2')
  const mutedToken = token('--muted', '#636361')
  const accentToken = token('--accent', '#1b6e66')
  const surface = paint(surfaceToken, surfaceToken, 1)
  const accent = paint(accentToken, surfaceToken, 1)
  // The links: the secondary text half over the drawing's ground, so a one-pixel line still reads.
  const link = paint(mutedToken, surfaceToken, LINK)
  const linkDim = paint(mutedToken, surfaceToken, LINK_DIM)
  const mutedDim = paint(mutedToken, surfaceToken, NODE_DIM)
  const tones: Rgb[] = [
    paint(mutedToken, surfaceToken, 1),
    paint(token('--blue', '#1b5e8a'), surfaceToken, 1),
    paint(token('--purple', '#7a3e9d'), surfaceToken, 1),
    accent,
  ]
  const steps = Array.from({ length: LEVELS }, (_, step) => step / (LEVELS - 1))
  return {
    sheet: token('--sheet', '#ffffff'),
    text: token('--text', '#1f201d'),
    muted: mutedToken,
    accent: accentToken,
    focus: token('--focus', '#1b6e66'),
    link: steps.map((t) => mixRgb(linkDim, link, t)),
    litLink: steps.map((quiet) =>
      steps.map((t) => mixRgb(lerpRgb(linkDim, link, quiet), accent, t)),
    ),
    node: tones.map((tone) => steps.map((t) => mixRgb(mutedDim, tone, t))),
    ring: steps.map((t) => mixRgb(surface, accent, t)),
    font: `500 ${String(13 * rootScale())}px ${token('--font-sans', 'system-ui, sans-serif')}`,
  }
}

interface Press {
  id: number
  node: number
  startX: number
  startY: number
  /** Where the pointer was at the last move applied to the camera. */
  lastX: number
  lastY: number
  moved: boolean
  pinch: { distance: number; k: number } | null
}

export class GraphView {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D
  private readonly events: ViewEvents
  private model: GraphModel | null = null
  private xy: Float32Array = new Float32Array()
  /** The camera drawn, and the one it eases to. */
  private readonly camera: Camera = { x: 0, y: 0, k: 1 }
  private target: Camera = { x: 0, y: 0, k: 1 }
  private ease: number = CAMERA_EASE.fit
  private glide: Glide | null = null
  private readonly glideStep = { x: 0, y: 0 }
  private readonly velocity = new PointerVelocity()
  private sway: Sway = createSway(new Uint32Array())
  private readonly lights: Light[] = []
  /** How far the rest of the drawing is set back by a lit note, and by the search (0..1). */
  private hoverDim = 0
  private searchDim = 0
  private width = 0
  private height = 0
  private ratio = 1
  private colors: ViewColors
  private reduced: boolean
  private frame = 0
  /** When the last step ran (ms), for the next step's dt. */
  private clock = 0
  private animating = false
  private hovered = -1
  private focused = -1
  private matches: Uint8Array | null = null
  /** The last search's matches, while its rings and dimming fade out. */
  private fading: Uint8Array | null = null
  private fitted = false
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private press: Press | null = null
  // Per-node buffers of a frame, made once per model: nothing is allocated while drawing.
  private drawn = new Float32Array()
  private visible = new Uint8Array()
  private bucket = new Uint8Array()
  private order = new Int32Array()
  private boost = new Float32Array()
  private grow = new Float32Array()
  private named = new Uint8Array()
  /** 1 for the lit notes (and those still fading) this frame: drawn on top, with their links. */
  private spot = new Uint8Array()
  private readonly counts = new Int32Array(LEVELS * TONES + 1)
  /** The nodes grown at the last frame, to put back. */
  private readonly grown: number[] = []
  private readonly cleanup: (() => void)[] = []
  /** The last frame's time, in ms, for the measures. */
  lastFrameMs = 0

  constructor(canvas: HTMLCanvasElement, events: ViewEvents) {
    this.canvas = canvas
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('2D canvas not available')
    this.context = context
    this.events = events
    this.colors = readColors(canvas)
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
    listen('pointerleave', () => {
      if (this.press === null) this.setHover(-1)
    })
    listen(
      'wheel',
      (event) => {
        event.preventDefault()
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
    // The theme lives on <html>, and so does the device's motion choice: a new theme (or
    // Contraste reforçado) changes the colours; reduced motion lands what is moving.
    const theme = new MutationObserver(() => {
      this.colors = readColors(canvas)
      this.motionChanged()
    })
    theme.observe(document.documentElement, { attributes: true })
    this.cleanup.push(() => {
      theme.disconnect()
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
      if (document.visibilityState !== 'hidden') {
        this.request()
        return
      }
      cancelAnimationFrame(this.frame)
      this.frame = 0
      this.land()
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
    for (const undo of this.cleanup.splice(0)) undo()
  }

  setModel(model: GraphModel, xy: Float32Array): void {
    this.model = model
    this.xy = xy
    this.hovered = -1
    this.focused = -1
    this.fitted = false
    const n = model.n
    this.sway = createSway(model.degree)
    this.drawn = new Float32Array(2 * n)
    this.visible = new Uint8Array(n)
    this.bucket = new Uint8Array(n)
    this.order = new Int32Array(n)
    this.boost = new Float32Array(n)
    this.grow = new Float32Array(n)
    this.named = new Uint8Array(n)
    this.spot = new Uint8Array(n)
    this.grown.length = 0
    this.lights.length = 0
    this.hoverDim = 0
    this.fitIfReady()
    this.request()
  }

  setPositions(xy: Float32Array): void {
    this.xy = xy
    this.fitIfReady()
    this.request()
  }

  positions(): Float32Array {
    return this.xy
  }

  setMatches(matches: Uint8Array | null): void {
    if (matches === null && this.matches !== null) this.fading = this.matches
    this.matches = matches
    this.kick()
  }

  setFocus(node: number): void {
    this.focused = node
    if (node !== -1) this.reveal(node)
    lightUp(this.lights, this.lit())
    this.kick()
  }

  /** Eases the camera to show every node, with a margin (at once the first time, or with `now`). */
  fit(now = false): void {
    const model = this.model
    if (model === null || model.n === 0 || this.width === 0) return
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < model.n; i++) {
      const x = this.xy[2 * i] ?? 0
      const y = this.xy[2 * i + 1] ?? 0
      const r = model.radius[i] ?? 4
      minX = Math.min(minX, x - r)
      maxX = Math.max(maxX, x + r)
      minY = Math.min(minY, y - r)
      maxY = Math.max(maxY, y + r)
    }
    const margin = 32
    const k = Math.min(
      (this.width - 2 * margin) / Math.max(maxX - minX, 1),
      (this.height - 2 * margin) / Math.max(maxY - minY, 1),
      2,
    )
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, k))
    this.glide = null
    this.fitted = true
    this.zoomTo(
      {
        k: zoom,
        x: this.width / 2 - ((minX + maxX) / 2) * zoom,
        y: this.height / 2 - ((minY + maxY) / 2) * zoom,
      },
      CAMERA_EASE.fit,
      now,
    )
  }

  /** Zooms by `factor` around the middle of the canvas (the buttons and the keys). */
  zoomBy(factor: number): void {
    this.zoomTo(zoomCamera(this.target, factor, this.width / 2, this.height / 2), CAMERA_EASE.step)
  }

  /** Moves the camera by dx, dy CSS pixels. */
  panBy(dx: number, dy: number): void {
    this.shift(dx, dy)
    this.request()
  }

  /** The zoom the camera is at, or easing to. */
  zoom(): number {
    return this.target.k
  }

  /** Whether frames are running: something sways, glides, eases or fades. */
  moving(): boolean {
    return this.animating
  }

  /** Steps and draws now (the measures call it; everything else asks for a frame). */
  drawNow(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.tick()
  }

  private fitIfReady(): void {
    if (!this.fitted && this.width > 0 && this.xy.length > 0) this.fit(true)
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

  /** Moves the camera and where it is going by the same dx, dy (a drag, a glide, a resize). */
  private shift(dx: number, dy: number): void {
    this.camera.x += dx
    this.camera.y += dy
    this.target = { ...this.target, x: this.target.x + dx, y: this.target.y + dy }
  }

  private lit(): number {
    return this.hovered !== -1 ? this.hovered : this.focused
  }

  /** Brings a node into view when it is (or is going to be) off the screen or at its edge. */
  private reveal(node: number): void {
    const { x, y, k } = this.target
    const sx = (this.xy[2 * node] ?? 0) * k + x
    const sy = (this.xy[2 * node + 1] ?? 0) * k + y
    const margin = 48
    if (sx >= margin && sx <= this.width - margin && sy >= margin && sy <= this.height - margin) {
      return
    }
    this.zoomTo({ k, x: this.width / 2 - (sx - x), y: this.height / 2 - (sy - y) }, CAMERA_EASE.fit)
  }

  private motionChanged(): void {
    const reduced = reducedMotion()
    if (reduced !== this.reduced) {
      this.reduced = reduced
      if (reduced) this.land()
    }
    this.request()
  }

  /** Everything at once where it was going: the camera, the glide, the sway, the light. */
  private land(): void {
    Object.assign(this.camera, this.target)
    this.glide = null
    stillSway(this.sway)
    settleLights(this.lights, !this.reduced)
    this.hoverDim = this.lit() === -1 ? 0 : 1
    this.searchDim = this.matches === null ? 0 : 1
    if (this.matches === null) this.fading = null
    this.setAnimating(false)
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    const ratio = window.devicePixelRatio || 1
    const width = Math.round(rect.width)
    const height = Math.round(rect.height)
    if (width === this.width && height === this.height && ratio === this.ratio) return
    // Keep what was in the middle in the middle.
    if (this.width > 0) this.shift((width - this.width) / 2, (height - this.height) / 2)
    this.width = width
    this.height = height
    this.ratio = ratio
    this.canvas.width = Math.max(1, Math.round(width * ratio))
    this.canvas.height = Math.max(1, Math.round(height * ratio))
    this.fitIfReady()
    this.request()
  }

  private request(): void {
    if (this.frame !== 0) return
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
    if (!this.reduced) this.setAnimating(true)
  }

  private setAnimating(on: boolean): void {
    if (on === this.animating) return
    this.animating = on
    this.canvas.toggleAttribute('data-moving', on)
  }

  /** Steps every motion by the time since the last step, draws, and asks for another frame while one moves. */
  private tick(): void {
    const started = performance.now()
    const dt = Math.min(Math.max((started - this.clock) / 1000, 0), 0.05)
    this.clock = started
    const animate = !this.reduced
    let moving = false
    if (this.glide !== null) {
      const going = stepGlide(this.glide, dt, this.glideStep)
      this.shift(this.glideStep.x, this.glideStep.y)
      if (going) moving = true
      else this.glide = null
    }
    const { camera, target } = this
    if (camera.x !== target.x || camera.y !== target.y || camera.k !== target.k) {
      if (!animate) Object.assign(camera, target)
      else if (!chaseCamera(camera, target, dt, this.ease)) moving = true
    }
    if (stepSway(this.sway, dt)) moving = true
    if (stepLights(this.lights, dt, animate)) moving = true
    const hoverTo = this.lit() === -1 ? 0 : 1
    this.hoverDim = animate ? follow(this.hoverDim, hoverTo, dt, DIM_TAU) : hoverTo
    const searchTo = this.matches === null ? 0 : 1
    this.searchDim = animate ? follow(this.searchDim, searchTo, dt, DIM_TAU) : searchTo
    if (this.searchDim === 0) this.fading = null
    if (this.hoverDim !== hoverTo || this.searchDim !== searchTo) moving = true
    this.draw()
    this.lastFrameMs = performance.now() - started
    this.setAnimating(moving)
    if (moving) this.request()
  }

  /** The node under the point (CSS px of the canvas), or -1: the topmost, with a minimum target. */
  nodeAt(sx: number, sy: number): number {
    const model = this.model
    if (model === null) return -1
    const { x, y, k } = this.camera
    const shown = this.sway.shown
    let best = -1
    let bestDistance = Infinity
    for (let i = 0; i < model.n; i++) {
      // Where the node is drawn: its place, and its sway.
      const dx = (this.xy[2 * i] ?? 0) * k + x + (shown[2 * i] ?? 0) - sx
      const dy = (this.xy[2 * i + 1] ?? 0) * k + y + (shown[2 * i + 1] ?? 0) - sy
      const reach = Math.max((model.radius[i] ?? 4) * k * (1 + (this.grow[i] ?? 0)), 8)
      const distance = dx * dx + dy * dy
      if (distance <= reach * reach && distance < bestDistance) {
        best = i
        bestDistance = distance
      }
    }
    return best
  }

  /** Where node i is drawn on the canvas, in CSS px; null when there is none. */
  screenOf(node: number): { x: number; y: number } | null {
    if (this.model === null || node < 0 || node >= this.model.n) return null
    const { x, y, k } = this.camera
    return {
      x: (this.xy[2 * node] ?? 0) * k + x + (this.sway.shown[2 * node] ?? 0),
      y: (this.xy[2 * node + 1] ?? 0) * k + y + (this.sway.shown[2 * node + 1] ?? 0),
    }
  }

  /** Where node i's place in the layout is on the canvas, without its sway; null when there is none. */
  placeOf(node: number): { x: number; y: number } | null {
    if (this.model === null || node < 0 || node >= this.model.n) return null
    const { x, y, k } = this.camera
    return { x: (this.xy[2 * node] ?? 0) * k + x, y: (this.xy[2 * node + 1] ?? 0) * k + y }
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
  }

  private down(event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    const point = this.local(event)
    this.pointers.set(event.pointerId, point)
    this.canvas.setPointerCapture(event.pointerId)
    // A touch stops a glide where it is.
    this.glide = null
    if (this.pointers.size === 2) {
      // A second finger: a pinch from here on, no drag, no click.
      const [a, b] = [...this.pointers.values()]
      this.press = {
        id: event.pointerId,
        node: -1,
        startX: point.x,
        startY: point.y,
        lastX: point.x,
        lastY: point.y,
        moved: true,
        pinch: {
          distance: Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0)),
          k: this.camera.k,
        },
      }
      return
    }
    const node = this.nodeAt(point.x, point.y)
    this.press = {
      id: event.pointerId,
      node,
      startX: point.x,
      startY: point.y,
      lastX: point.x,
      lastY: point.y,
      moved: false,
      pinch: null,
    }
    this.velocity.clear()
    this.velocity.add(performance.now(), point.x, point.y)
    if (node !== -1) holdSway(this.sway, node)
    else if (!this.reduced && this.model !== null) {
      grabSway(this.sway, this.xy, this.camera, point.x, point.y)
    }
  }

  private move(event: PointerEvent): void {
    const point = this.local(event)
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, point)
    const press = this.press
    if (press === null) {
      this.setHover(this.nodeAt(point.x, point.y))
      return
    }
    if (press.pinch !== null) {
      const [a, b] = [...this.pointers.values()]
      if (a === undefined || b === undefined) return
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      const factor = (press.pinch.k * distance) / Math.max(press.pinch.distance, 1) / this.camera.k
      // The fingers are the motion: the zoom follows them at once.
      this.zoomTo(zoomCamera(this.camera, factor, (a.x + b.x) / 2, (a.y + b.y) / 2), 0, true)
      return
    }
    if (event.pointerId !== press.id) return
    if (!press.moved && Math.hypot(point.x - press.startX, point.y - press.startY) < 4) return
    press.moved = true
    if (press.node === -1) {
      const dx = point.x - press.lastX
      const dy = point.y - press.lastY
      press.lastX = point.x
      press.lastY = point.y
      this.shift(dx, dy)
      this.velocity.add(performance.now(), point.x, point.y)
      // The notes trail behind the hand, each by its share.
      if (this.reduced) this.request()
      else {
        pushSway(this.sway, dx, dy)
        this.kick()
      }
      return
    }
    const { x, y, k } = this.camera
    const wx = (point.x - x) / k
    const wy = (point.y - y) / k
    this.xy[2 * press.node] = wx
    this.xy[2 * press.node + 1] = wy
    this.events.drag(press.node, wx, wy, false)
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
    if (press.node !== -1 && press.moved) {
      this.events.drag(
        press.node,
        this.xy[2 * press.node] ?? 0,
        this.xy[2 * press.node + 1] ?? 0,
        true,
      )
      return
    }
    if (press.node === -1 && press.moved) {
      // Let go while moving: the drawing glides on and slows down. Nothing pulls the notes any
      // more, so they swing back past their places as it goes.
      if (!cancelled && !this.reduced) {
        const speed = this.velocity.velocity(performance.now())
        this.glide = startGlide(speed.x, speed.y)
        this.kick()
      }
      return
    }
    if (cancelled) return
    if (press.node === -1) this.events.background()
    else this.events.open(press.node, { beside: event.metaKey || event.ctrlKey || event.shiftKey })
  }

  private draw(): void {
    const { context: g, model, ratio, width, height, colors } = this
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (model === null || model.n === 0 || this.xy.length < model.n * 2) return
    const n = model.n
    const { x: cx, y: cy, k } = this.camera
    const { visible, bucket, order, boost, grow, named, spot, counts, lights } = this
    // Where each node is drawn: its place in the layout, plus its sway (screen px over the zoom).
    let at = this.xy
    if (this.sway.moving) {
      at = this.drawn
      const { shown } = this.sway
      for (let i = 0; i < 2 * n; i++) at[i] = (this.xy[i] ?? 0) + (shown[i] ?? 0) / k
    }
    // The world's rectangle on screen, with room for the largest node.
    const pad = 24 / k
    const left = -cx / k - pad
    const top = -cy / k - pad
    const right = (width - cx) / k + pad
    const bottom = (height - cy) / k + pad
    for (let i = 0; i < n; i++) {
      const x = at[2 * i] ?? 0
      const y = at[2 * i + 1] ?? 0
      visible[i] = x >= left && x <= right && y >= top && y <= bottom ? 1 : 0
    }

    // The light, as a crossfade of scenes. With nothing lit every note shows (or, while searching,
    // what was found); with a note lit, only it and its neighbours. hoverDim is how far the lit
    // scenes have come in; among them each lit note (or one still fading) has its share of the
    // light. A note in two scenes keeps both shares: from a note to its neighbour, what both
    // light stays lit all the way through, and nothing that stays lit ever dips.
    for (const i of this.grown) grow[i] = 0
    this.grown.length = 0
    let total = 0
    for (const light of lights) total += light.amount
    for (const light of lights) {
      grow[light.node] = light.grow.value
      this.grown.push(light.node)
      spot[light.node] = 1
      const share = total > 1e-6 ? light.amount / total : light.on ? 1 : 0
      boost[light.node] = (boost[light.node] ?? 0) + share
      for (const other of neighbours(model, light.node)) boost[other] = (boost[other] ?? 0) + share
    }
    const matches = this.matches ?? this.fading
    const dimAll = this.hoverDim
    const toneOf = (i: number) =>
      i === model.center
        ? TONE.center
        : model.kinds[i] === GRAPH_KIND.course
          ? TONE.course
          : model.kinds[i] === GRAPH_KIND.roadmap
            ? TONE.roadmap
            : TONE.note
    /** How lit note i is, 0 (set back) to 1: the scene with nothing lit crossfaded with the lit ones. */
    const lightOf = (i: number) =>
      (1 - dimAll) * (matches !== null && matches[i] !== 1 ? 1 - this.searchDim : 1) +
      dimAll * Math.min(1, boost[i] ?? 0)

    g.setTransform(ratio * k, 0, 0, ratio * k, ratio * cx, ratio * cy)
    g.lineCap = 'round'
    // Links: one path for the quiet ones, one for each lit note's. The quiet ones are one device
    // pixel wide: under that width the canvas draws each segment as a hairline; any wider and it
    // fills the whole path as one polygon, whose long crossing lines cost ~100 ms a frame zoomed in
    // (2,500 links on screen, measured in Chromium's software canvas; 3 ms as hairlines).
    const edges = model.edges
    const quiet = level((1 - dimAll) * (matches === null ? 1 : 1 - this.searchDim))
    g.lineWidth = HAIRLINE / (k * ratio)
    g.strokeStyle = colors.link[quiet] ?? colors.muted
    g.globalAlpha = 1
    g.beginPath()
    for (let e = 0; e + 1 < edges.length; e += 2) {
      const a = edges[e] ?? 0
      const b = edges[e + 1] ?? 0
      if (visible[a] !== 1 && visible[b] !== 1) {
        // Both ends off the screen: drawn only when the link crosses it (rare; checked by box).
        const ax = at[2 * a] ?? 0
        const ay = at[2 * a + 1] ?? 0
        const bx = at[2 * b] ?? 0
        const by = at[2 * b + 1] ?? 0
        if (
          Math.max(ax, bx) < left ||
          Math.min(ax, bx) > right ||
          Math.max(ay, by) < top ||
          Math.min(ay, by) > bottom
        ) {
          continue
        }
      }
      // A lit note's links are drawn with it.
      if (spot[a] === 1 || spot[b] === 1) continue
      g.moveTo(at[2 * a] ?? 0, at[2 * a + 1] ?? 0)
      g.lineTo(at[2 * b] ?? 0, at[2 * b + 1] ?? 0)
    }
    g.stroke()
    const hairline = HAIRLINE / ratio
    const litWidth = Math.max(1, Math.min(2.2, 1.8 * Math.sqrt(k)))
    // The ones going first, the one lit now on top.
    for (let pass = 0; pass < 2; pass++) {
      for (const light of lights) {
        if (light.on !== (pass === 1)) continue
        const node = light.node
        g.strokeStyle = colors.litLink[quiet]?.[level(light.amount)] ?? colors.accent
        g.lineWidth = (hairline + (litWidth - hairline) * light.amount) / k
        g.beginPath()
        for (const other of neighbours(model, node)) {
          g.moveTo(at[2 * node] ?? 0, at[2 * node + 1] ?? 0)
          g.lineTo(at[2 * other] ?? 0, at[2 * other + 1] ?? 0)
        }
        g.stroke()
      }
    }

    // Nodes: one fill per colour, sorted by bucket (light level, then tone) with a counting sort,
    // the dimmest first. Lit notes are drawn after, on top.
    const minRadius = 1.6 / k
    counts.fill(0)
    for (let i = 0; i < n; i++) {
      if (visible[i] !== 1 || spot[i] === 1) {
        bucket[i] = UNDRAWN
        continue
      }
      const b = level(lightOf(i)) * TONES + toneOf(i)
      bucket[i] = b
      counts[b + 1] = (counts[b + 1] ?? 0) + 1
    }
    for (let b = 1; b < counts.length; b++) counts[b] = (counts[b] ?? 0) + (counts[b - 1] ?? 0)
    for (let i = 0; i < n; i++) {
      const b = bucket[i] ?? UNDRAWN
      if (b === UNDRAWN) continue
      const slot = counts[b] ?? 0
      order[slot] = i
      counts[b] = slot + 1
    }
    // counts[b] is now where bucket b ends; it starts where bucket b - 1 ends.
    let start = 0
    for (let b = 0; b < LEVELS * TONES; b++) {
      const end = counts[b] ?? 0
      if (end > start) {
        g.fillStyle = colors.node[b % TONES]?.[Math.floor(b / TONES)] ?? colors.muted
        g.beginPath()
        for (let slot = start; slot < end; slot++) {
          const i = order[slot] ?? 0
          const x = at[2 * i] ?? 0
          const y = at[2 * i + 1] ?? 0
          const r = Math.max(model.radius[i] ?? 4, minRadius)
          g.moveTo(x + r, y)
          g.arc(x, y, r, 0, Math.PI * 2)
        }
        g.fill()
      }
      start = end
    }
    // The search's rings, coming and going with it, and set back while a note is lit.
    if (matches !== null) {
      const strength = level(this.searchDim * (1 - dimAll))
      if (strength > 0) {
        g.strokeStyle = colors.ring[strength] ?? colors.accent
        g.lineWidth = 2 / k
        g.beginPath()
        for (let i = 0; i < n; i++) {
          if (matches[i] !== 1 || visible[i] !== 1 || spot[i] === 1) continue
          const x = at[2 * i] ?? 0
          const y = at[2 * i + 1] ?? 0
          const r = Math.max(model.radius[i] ?? 4, minRadius) + 3 / k
          g.moveTo(x + r, y)
          g.arc(x, y, r, 0, Math.PI * 2)
        }
        g.stroke()
      }
    }
    // The lit notes, on top: a soft halo of the accent, then the note, grown.
    for (let pass = 0; pass < 2; pass++) {
      for (const light of lights) {
        if (light.on !== (pass === 1)) continue
        const i = light.node
        if (visible[i] !== 1) continue
        const x = at[2 * i] ?? 0
        const y = at[2 * i + 1] ?? 0
        const r = Math.max(model.radius[i] ?? 4, minRadius) * (1 + light.grow.value)
        g.fillStyle = colors.accent
        for (const halo of HALO) {
          g.globalAlpha = halo.alpha * light.amount
          g.beginPath()
          g.arc(x, y, r + halo.gap / k, 0, Math.PI * 2)
          g.fill()
        }
        g.globalAlpha = 1
        g.fillStyle = colors.node[toneOf(i)]?.[level(lightOf(i))] ?? colors.muted
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.fill()
      }
    }
    // The keyboard's node: the focus ring, around it as it is drawn.
    const focused = this.focused
    if (focused !== -1 && focused < n) {
      const r = Math.max(model.radius[focused] ?? 4, minRadius) * (1 + (grow[focused] ?? 0))
      g.strokeStyle = colors.focus
      g.lineWidth = 2 / k
      g.beginPath()
      g.arc(at[2 * focused] ?? 0, at[2 * focused + 1] ?? 0, r + 4 / k, 0, Math.PI * 2)
      g.stroke()
    }

    // Names, in screen pixels so they stay sharp and the same size at any zoom; each fades in
    // and out with what brings it.
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    g.font = colors.font
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.lineJoin = 'round'
    named.fill(0)
    let labels = 0
    // A name where it can be read (a large note, or enough zoom; it fades in as either nears),
    // set back with the rest while a note is lit, and with what the search did not find.
    const zoomed = Math.max(0, Math.min(1, (k - LABEL_ZOOM * 0.8) / (LABEL_ZOOM * 0.2)))
    const quietAlpha = (i: number) => {
      const big = Math.max(0, Math.min(1, ((model.radius[i] ?? 4) * k - LABEL_RADIUS + 1.5) / 1.5))
      const found = matches === null || matches[i] === 1 ? 1 : 1 - this.searchDim
      return Math.max(big, zoomed) * (1 - dimAll) * found
    }
    const label = (i: number, strong: boolean, alpha: number) => {
      if (named[i] === 1 || visible[i] !== 1 || alpha < 0.02) return
      named[i] = 1
      const sx = (at[2 * i] ?? 0) * k + cx
      const sy = (at[2 * i + 1] ?? 0) * k + cy
      const r = Math.max((model.radius[i] ?? 4) * k * (1 + (grow[i] ?? 0)), 1.6)
      const text = model.labels[i] ?? ''
      const shown = text.length > 40 ? `${text.slice(0, 38)}…` : text
      g.globalAlpha = Math.min(1, alpha)
      g.lineWidth = 3
      g.strokeStyle = colors.sheet
      g.strokeText(shown, sx, sy + r + 3)
      g.fillStyle = strong ? colors.text : colors.muted
      g.fillText(shown, sx, sy + r + 3)
      labels++
    }
    // The lit notes' names and their neighbours', as lit as they are (so a name that would show
    // anyway does not blink when its light goes).
    for (let pass = 1; pass >= 0; pass--) {
      for (const light of lights) {
        if (light.on !== (pass === 1)) continue
        for (const i of [light.node, ...neighbours(model, light.node)]) {
          label(i, true, Math.max(dimAll * Math.min(1, boost[i] ?? 0), quietAlpha(i)))
        }
      }
    }
    if (focused !== -1 && focused < n) label(focused, true, 1)
    if (model.center !== -1) label(model.center, true, 1)
    if (matches !== null) {
      const alpha = this.searchDim * (1 - dimAll)
      let found = 0
      for (let i = 0; i < n && found < 60; i++) {
        if (matches[i] !== 1 || visible[i] !== 1) continue
        found++
        label(i, true, Math.max(alpha, quietAlpha(i)))
      }
    }
    // Every other name where it can be read.
    for (let i = 0; i < n && labels < LABEL_LIMIT; i++) {
      if (named[i] === 1 || visible[i] !== 1) continue
      label(i, false, quietAlpha(i))
    }
    g.globalAlpha = 1

    // Put back what the light lifted for this frame.
    for (const light of lights) {
      boost[light.node] = 0
      spot[light.node] = 0
      for (const other of neighbours(model, light.node)) boost[other] = 0
    }
  }
}
