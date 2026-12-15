import { GRAPH_KIND } from '@/vault/contrib/graph-queries'
import { neighbours, type GraphModel } from './model'

// The graph drawn on a 2D canvas, and the pointer on it. One stroke for the links and one fill per
// colour of node each frame; what is off the screen is skipped; names only where they can be read
// (a large node, enough zoom, the node under the pointer or the keyboard, its neighbours); sharp
// on any devicePixelRatio. Colours are the theme's tokens, read from the canvas's styles. Nothing
// here moves by itself: a frame is drawn when something changed (positions, camera, hover).

export interface ViewColors {
  sheet: string
  text: string
  muted: string
  link: string
  /** The links and the notes set back while one is lit or searched: blended, opaque. */
  linkDim: string
  mutedDim: string
  accent: string
  focus: string
  course: string
  roadmap: string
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

interface Camera {
  /** Screen = world × k + (x, y), in CSS pixels. */
  x: number
  y: number
  k: number
}

const MIN_ZOOM = 0.03
const MAX_ZOOM = 6
/** Names show on nodes at least this large on screen (CSS px)... */
const LABEL_RADIUS = 7
/** ...or on every node from this zoom on. */
const LABEL_ZOOM = 1.6
/** At most this many names a frame: past it the screen is a crowd anyway. */
const LABEL_LIMIT = 350
/** How much of the secondary text's colour a link takes; and a link and a note while another note is lit. */
const LINK = 0.5
const LINK_DIM = 0.18
const NODE_DIM = 0.22
/** Just under one device pixel: the width the canvas draws as a hairline. */
const HAIRLINE = 0.98

/** Leitura e visão's text size (90 to 150%): the root's font size over the browser's 16 px. */
function rootScale(): number {
  const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  return Number.isFinite(size) && size > 0 ? size / 16 : 1
}

/**
 * `top` at `alpha` over `under`, as one opaque colour. A faded path drawn with globalAlpha makes
 * the canvas rasterize the whole path into a mask first (overlaps must not add up): ~100 ms a
 * frame with 10,000 links zoomed in. An opaque colour is drawn straight.
 */
function blend(top: string, under: string, alpha: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (g === null) return top
  g.fillStyle = under
  g.fillRect(0, 0, 1, 1)
  g.globalAlpha = alpha
  g.fillStyle = top
  g.fillRect(0, 0, 1, 1)
  const [r = 0, green = 0, b = 0] = g.getImageData(0, 0, 1, 1).data
  return `rgb(${String(r)}, ${String(green)}, ${String(b)})`
}

function readColors(element: Element): ViewColors {
  const style = getComputedStyle(element)
  const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  const surface = token('--surface', '#f4f4f2')
  const muted = token('--muted', '#636361')
  // The links: the secondary text half over the drawing's ground, so a one-pixel line still reads.
  const link = blend(muted, surface, LINK)
  return {
    sheet: token('--sheet', '#ffffff'),
    text: token('--text', '#1f201d'),
    muted,
    link,
    linkDim: blend(muted, surface, LINK_DIM),
    mutedDim: blend(muted, surface, NODE_DIM),
    accent: token('--accent', '#1b6e66'),
    focus: token('--focus', '#1b6e66'),
    course: token('--blue', '#1b5e8a'),
    roadmap: token('--purple', '#7a3e9d'),
    font: `500 ${String(13 * rootScale())}px ${token('--font-sans', 'system-ui, sans-serif')}`,
  }
}

export class GraphView {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D
  private readonly events: ViewEvents
  private model: GraphModel | null = null
  private xy: Float32Array = new Float32Array()
  private camera: Camera = { x: 0, y: 0, k: 1 }
  private width = 0
  private height = 0
  private ratio = 1
  private colors: ViewColors
  private frame = 0
  private hovered = -1
  private focused = -1
  private matches: Uint8Array | null = null
  private fitted = false
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private press: {
    id: number
    node: number
    startX: number
    startY: number
    moved: boolean
    camera: Camera
    pinch: { distance: number; k: number } | null
  } | null = null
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
        this.zoomAt(factor, event.clientX - rect.left, event.clientY - rect.top)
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
    // The theme lives on <html>: a new one (or Contraste reforçado) changes the colours.
    const theme = new MutationObserver(() => {
      this.colors = readColors(canvas)
      this.request()
    })
    theme.observe(document.documentElement, { attributes: true })
    this.cleanup.push(() => {
      theme.disconnect()
    })
    this.resize()
  }

  destroy(): void {
    cancelAnimationFrame(this.frame)
    for (const undo of this.cleanup.splice(0)) undo()
  }

  setModel(model: GraphModel, xy: Float32Array): void {
    this.model = model
    this.xy = xy
    this.hovered = -1
    this.focused = -1
    this.fitted = false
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
    this.matches = matches
    this.request()
  }

  setFocus(node: number): void {
    this.focused = node
    if (node !== -1) this.reveal(node)
    this.request()
  }

  /** The camera that shows every node, with a margin. */
  fit(): void {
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
    this.camera = {
      k: zoom,
      x: this.width / 2 - ((minX + maxX) / 2) * zoom,
      y: this.height / 2 - ((minY + maxY) / 2) * zoom,
    }
    this.fitted = true
    this.request()
  }

  /** Zooms by `factor` around the middle of the canvas (the buttons and the keys). */
  zoomBy(factor: number): void {
    this.zoomAt(factor, this.width / 2, this.height / 2)
  }

  /** Moves the camera by dx, dy CSS pixels. */
  panBy(dx: number, dy: number): void {
    this.camera = { ...this.camera, x: this.camera.x + dx, y: this.camera.y + dy }
    this.request()
  }

  zoom(): number {
    return this.camera.k
  }

  /** Draws now (the measures call it; everything else asks for a frame). */
  drawNow(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.draw()
  }

  private fitIfReady(): void {
    if (!this.fitted && this.width > 0 && this.xy.length > 0) this.fit()
  }

  private zoomAt(factor: number, sx: number, sy: number): void {
    const { x, y, k } = this.camera
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, k * factor))
    const wx = (sx - x) / k
    const wy = (sy - y) / k
    this.camera = { k: zoom, x: sx - wx * zoom, y: sy - wy * zoom }
    this.request()
  }

  /** Brings a node into view when it is off the screen or at its edge. */
  private reveal(node: number): void {
    const { x, y, k } = this.camera
    const sx = (this.xy[2 * node] ?? 0) * k + x
    const sy = (this.xy[2 * node + 1] ?? 0) * k + y
    const margin = 48
    if (sx >= margin && sx <= this.width - margin && sy >= margin && sy <= this.height - margin) {
      return
    }
    this.camera = { k, x: this.width / 2 - (sx - x), y: this.height / 2 - (sy - y) }
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    const ratio = window.devicePixelRatio || 1
    const width = Math.round(rect.width)
    const height = Math.round(rect.height)
    if (width === this.width && height === this.height && ratio === this.ratio) return
    // Keep what was in the middle in the middle.
    if (this.width > 0) {
      this.camera = {
        ...this.camera,
        x: this.camera.x + (width - this.width) / 2,
        y: this.camera.y + (height - this.height) / 2,
      }
    }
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
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.draw()
    })
  }

  /** The node under the point (CSS px of the canvas), or -1: the topmost, with a minimum target. */
  nodeAt(sx: number, sy: number): number {
    const model = this.model
    if (model === null) return -1
    const { x, y, k } = this.camera
    let best = -1
    let bestDistance = Infinity
    for (let i = 0; i < model.n; i++) {
      const dx = (this.xy[2 * i] ?? 0) * k + x - sx
      const dy = (this.xy[2 * i + 1] ?? 0) * k + y - sy
      const reach = Math.max((model.radius[i] ?? 4) * k, 8)
      const distance = dx * dx + dy * dy
      if (distance <= reach * reach && distance < bestDistance) {
        best = i
        bestDistance = distance
      }
    }
    return best
  }

  /** Where node i is on the canvas, in CSS px; null when there is none. */
  screenOf(node: number): { x: number; y: number } | null {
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
    this.request()
  }

  private down(event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    const point = this.local(event)
    this.pointers.set(event.pointerId, point)
    this.canvas.setPointerCapture(event.pointerId)
    if (this.pointers.size === 2) {
      // A second finger: a pinch from here on, no drag, no click.
      const [a, b] = [...this.pointers.values()]
      this.press = {
        id: event.pointerId,
        node: -1,
        startX: point.x,
        startY: point.y,
        moved: true,
        camera: { ...this.camera },
        pinch: {
          distance: Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0)),
          k: this.camera.k,
        },
      }
      return
    }
    this.press = {
      id: event.pointerId,
      node: this.nodeAt(point.x, point.y),
      startX: point.x,
      startY: point.y,
      moved: false,
      camera: { ...this.camera },
      pinch: null,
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
      this.zoomAt(factor, (a.x + b.x) / 2, (a.y + b.y) / 2)
      return
    }
    if (event.pointerId !== press.id) return
    const dx = point.x - press.startX
    const dy = point.y - press.startY
    if (!press.moved && Math.hypot(dx, dy) < 4) return
    press.moved = true
    if (press.node === -1) {
      this.camera = { ...press.camera, x: press.camera.x + dx, y: press.camera.y + dy }
      this.request()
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
    if (cancelled || press.moved) return
    if (press.node === -1) this.events.background()
    else this.events.open(press.node, { beside: event.metaKey || event.ctrlKey || event.shiftKey })
  }

  private draw(): void {
    const started = performance.now()
    const { context: g, model, ratio, width, height, colors } = this
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (model === null || model.n === 0 || this.xy.length < model.n * 2) {
      this.lastFrameMs = performance.now() - started
      return
    }
    const { x: cx, y: cy, k } = this.camera
    const xy = this.xy
    // The world's rectangle on screen, with room for the largest node.
    const pad = 24 / k
    const left = -cx / k - pad
    const top = -cy / k - pad
    const right = (width - cx) / k + pad
    const bottom = (height - cy) / k + pad
    const visible = new Uint8Array(model.n)
    for (let i = 0; i < model.n; i++) {
      const x = xy[2 * i] ?? 0
      const y = xy[2 * i + 1] ?? 0
      if (x >= left && x <= right && y >= top && y <= bottom) visible[i] = 1
    }
    // What stands out: the node under the pointer (else the keyboard's) and its neighbours.
    const lit = this.hovered !== -1 ? this.hovered : this.focused
    const near = new Uint8Array(model.n)
    if (lit !== -1) {
      near[lit] = 1
      for (const other of neighbours(model, lit)) near[other] = 1
    }
    const matches = this.matches
    const dimming = lit !== -1 || matches !== null
    const shown = (i: number) => (lit !== -1 ? near[i] === 1 : matches === null || matches[i] === 1)

    g.setTransform(ratio * k, 0, 0, ratio * k, ratio * cx, ratio * cy)
    g.lineCap = 'round'
    // Links: one path for the quiet ones, one for the lit ones. The quiet ones are one device
    // pixel wide: under that width the canvas draws each segment as a hairline; any wider and it
    // fills the whole path as one polygon, whose long crossing lines cost ~100 ms a frame zoomed in
    // (2,500 links on screen, measured in Chromium's software canvas; 3 ms as hairlines).
    const edges = model.edges
    g.lineWidth = HAIRLINE / (k * ratio)
    g.strokeStyle = dimming ? colors.linkDim : colors.link
    g.globalAlpha = 1
    g.beginPath()
    for (let e = 0; e + 1 < edges.length; e += 2) {
      const a = edges[e] ?? 0
      const b = edges[e + 1] ?? 0
      if (visible[a] !== 1 && visible[b] !== 1) {
        // Both ends off the screen: drawn only when the link crosses it (rare; checked by box).
        const ax = xy[2 * a] ?? 0
        const ay = xy[2 * a + 1] ?? 0
        const bx = xy[2 * b] ?? 0
        const by = xy[2 * b + 1] ?? 0
        if (
          Math.max(ax, bx) < left ||
          Math.min(ax, bx) > right ||
          Math.max(ay, by) < top ||
          Math.min(ay, by) > bottom
        ) {
          continue
        }
      }
      if (lit !== -1 && (a === lit || b === lit)) continue
      g.moveTo(xy[2 * a] ?? 0, xy[2 * a + 1] ?? 0)
      g.lineTo(xy[2 * b] ?? 0, xy[2 * b + 1] ?? 0)
    }
    g.stroke()
    if (lit !== -1) {
      g.strokeStyle = colors.accent
      g.lineWidth = Math.max(1, Math.min(2.2, 1.8 * Math.sqrt(k))) / k
      g.beginPath()
      for (const other of neighbours(model, lit)) {
        g.moveTo(xy[2 * lit] ?? 0, xy[2 * lit + 1] ?? 0)
        g.lineTo(xy[2 * other] ?? 0, xy[2 * other + 1] ?? 0)
      }
      g.stroke()
    }

    // Nodes: one fill per colour, the dimmed ones first, faded.
    const minRadius = 1.6 / k
    const fillOf = (i: number) =>
      i === model.center
        ? colors.accent
        : model.kinds[i] === GRAPH_KIND.course
          ? colors.course
          : model.kinds[i] === GRAPH_KIND.roadmap
            ? colors.roadmap
            : colors.muted
    const groups = new Map<string, number[]>()
    const faded: number[] = []
    for (let i = 0; i < model.n; i++) {
      if (visible[i] !== 1) continue
      if (dimming && !shown(i)) {
        faded.push(i)
        continue
      }
      const fill = fillOf(i)
      const group = groups.get(fill)
      if (group === undefined) groups.set(fill, [i])
      else group.push(i)
    }
    const dots = (nodes: readonly number[]) => {
      g.beginPath()
      for (const i of nodes) {
        const x = xy[2 * i] ?? 0
        const y = xy[2 * i + 1] ?? 0
        const r = Math.max(model.radius[i] ?? 4, minRadius)
        g.moveTo(x + r, y)
        g.arc(x, y, r, 0, Math.PI * 2)
      }
      g.fill()
    }
    if (faded.length > 0) {
      g.fillStyle = colors.mutedDim
      dots(faded)
    }
    for (const [fill, nodes] of groups) {
      g.fillStyle = fill
      dots(nodes)
    }
    // Rings: the search's matches, the keyboard's node (the focus ring), the local graph's note.
    const ring = (i: number, color: string, gap: number, widthPx: number) => {
      const r = Math.max(model.radius[i] ?? 4, minRadius) + gap / k
      g.strokeStyle = color
      g.lineWidth = widthPx / k
      g.beginPath()
      g.arc(xy[2 * i] ?? 0, xy[2 * i + 1] ?? 0, r, 0, Math.PI * 2)
      g.stroke()
    }
    if (matches !== null && lit === -1) {
      g.strokeStyle = colors.accent
      g.lineWidth = 2 / k
      g.beginPath()
      for (let i = 0; i < model.n; i++) {
        if (matches[i] !== 1 || visible[i] !== 1) continue
        const x = xy[2 * i] ?? 0
        const y = xy[2 * i + 1] ?? 0
        const r = Math.max(model.radius[i] ?? 4, minRadius) + 3 / k
        g.moveTo(x + r, y)
        g.arc(x, y, r, 0, Math.PI * 2)
      }
      g.stroke()
    }
    if (this.focused !== -1) ring(this.focused, colors.focus, 4, 2)

    // Names, in screen pixels so they stay sharp and the same size at any zoom.
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    g.font = colors.font
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.lineJoin = 'round'
    let labels = 0
    const label = (i: number, strong: boolean) => {
      const sx = (xy[2 * i] ?? 0) * k + cx
      const sy = (xy[2 * i + 1] ?? 0) * k + cy
      const r = Math.max((model.radius[i] ?? 4) * k, 1.6)
      const text = model.labels[i] ?? ''
      const shown = text.length > 40 ? `${text.slice(0, 38)}…` : text
      g.lineWidth = 3
      g.strokeStyle = colors.sheet
      g.strokeText(shown, sx, sy + r + 3)
      g.fillStyle = strong ? colors.text : colors.muted
      g.fillText(shown, sx, sy + r + 3)
      labels++
    }
    const important: number[] = []
    if (lit !== -1) {
      for (const other of neighbours(model, lit)) if (visible[other] === 1) important.push(other)
    }
    if (matches !== null && lit === -1) {
      for (let i = 0; i < model.n && important.length < 60; i++) {
        if (matches[i] === 1 && visible[i] === 1) important.push(i)
      }
    }
    const done = new Uint8Array(model.n)
    for (const i of [lit, this.focused, model.center]) {
      if (i !== -1 && visible[i] === 1 && done[i] !== 1) {
        done[i] = 1
        label(i, true)
      }
    }
    for (const i of important) {
      if (done[i] === 1) continue
      done[i] = 1
      label(i, true)
    }
    if (!dimming || lit === -1) {
      for (let i = 0; i < model.n && labels < LABEL_LIMIT; i++) {
        if (done[i] === 1 || visible[i] !== 1) continue
        if (dimming && !shown(i)) continue
        if ((model.radius[i] ?? 4) * k >= LABEL_RADIUS || k >= LABEL_ZOOM) label(i, false)
      }
    }
    g.globalAlpha = 1
    this.lastFrameMs = performance.now() - started
  }
}
