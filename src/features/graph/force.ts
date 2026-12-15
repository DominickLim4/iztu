// The force layout of the graph: notes repel each other, links pull their two notes together, and
// a weak pull to the middle keeps loose notes from drifting away. The repulsion of every note on
// every other is approximated with a quadtree (Barnes–Hut, O(n log n) a step): a far group of notes
// pushes as one body at its centre of mass. The steps and constants follow d3-force (ISC), written
// here on typed arrays: no dependency, nothing evaluated, the same code in a worker and in tests.
// Pure: no DOM, no clock. Deterministic: the same graph, start and seed give the same picture.

export interface ForceOptions {
  /** Seeds the small jitter that separates notes on the same spot. */
  seed?: number
  /**
   * Where each note starts, as x, y pairs; NaN for a note with no position kept (placed beside the
   * notes it links to, or on a spiral). Without it, every note starts on the spiral.
   */
  initial?: Float32Array
  /** The heat to start with: 1 for a new layout, less to settle what was kept. */
  alpha?: number
  /** How far apart the two notes of a link rest. */
  linkDistance?: number
  /** How hard notes push each other away (negative). */
  repel?: number
  /** The pull of every note to the middle. */
  gravity?: number
  /** Barnes–Hut's threshold: a group of size w at distance d acts as one when w / d < theta. */
  theta?: number
}

const ALPHA_MIN = 0.001
const ALPHA_DECAY = 1 - ALPHA_MIN ** (1 / 300)
const VELOCITY_KEEP = 0.6
const DISTANCE_MIN2 = 1

/** A small deterministic random source (a linear congruential generator, as d3-force's). */
export function lcg(seed: number): () => number {
  let state = (seed >>> 0) % 4294967296
  return () => {
    state = (1664525 * state + 1013904223) % 4294967296
    return state / 4294967296
  }
}

/**
 * The quadtree of one step: nodes in flat arrays (children four by four), each leaf holding a list
 * of points on one spot. Grown by doubling; kept between steps to avoid allocating.
 */
class QuadTree {
  capacity = 0
  count = 0
  child = new Int32Array(0)
  point = new Int32Array(0)
  x0 = new Float64Array(0)
  y0 = new Float64Array(0)
  size = new Float64Array(0)
  mass = new Float64Array(0)
  cx = new Float64Array(0)
  cy = new Float64Array(0)
  next = new Int32Array(0)

  private grow(need: number): void {
    if (need <= this.capacity) return
    const capacity = Math.max(need, this.capacity * 2, 64)
    const int = (old: Int32Array) => {
      const array = new Int32Array(capacity)
      array.set(old)
      return array
    }
    const float = (old: Float64Array) => {
      const array = new Float64Array(capacity)
      array.set(old)
      return array
    }
    this.child = int(this.child)
    this.point = int(this.point)
    this.x0 = float(this.x0)
    this.y0 = float(this.y0)
    this.size = float(this.size)
    this.mass = float(this.mass)
    this.cx = float(this.cx)
    this.cy = float(this.cy)
    this.capacity = capacity
  }

  private add(x0: number, y0: number, size: number): number {
    this.grow(this.count + 1)
    const node = this.count++
    this.child[node] = -1
    this.point[node] = -1
    this.x0[node] = x0
    this.y0[node] = y0
    this.size[node] = size
    return node
  }

  build(x: Float64Array, y: Float64Array, n: number, strength: number): void {
    this.count = 0
    if (this.next.length < n) this.next = new Int32Array(n)
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < n; i++) {
      const px = x[i] ?? 0
      const py = y[i] ?? 0
      if (px < minX) minX = px
      if (px > maxX) maxX = px
      if (py < minY) minY = py
      if (py > maxY) maxY = py
    }
    const size = Math.max(maxX - minX, maxY - minY, 1) * 1.0001
    this.grow(Math.max(4 * n, 64))
    this.add(minX, minY, size)
    for (let i = 0; i < n; i++) this.insert(x, y, i)
    // Masses and centres from the leaves up: a node's children always come after it.
    for (let node = this.count - 1; node >= 0; node--) {
      const first = this.child[node] ?? -1
      let mass = 0
      let sx = 0
      let sy = 0
      if (first === -1) {
        for (let p = this.point[node] ?? -1; p !== -1; p = this.next[p] ?? -1) {
          mass += strength
          sx += (x[p] ?? 0) * strength
          sy += (y[p] ?? 0) * strength
        }
      } else {
        for (let c = first; c < first + 4; c++) {
          const m = this.mass[c] ?? 0
          mass += m
          sx += (this.cx[c] ?? 0) * m
          sy += (this.cy[c] ?? 0) * m
        }
      }
      this.mass[node] = mass
      this.cx[node] = mass === 0 ? 0 : sx / mass
      this.cy[node] = mass === 0 ? 0 : sy / mass
    }
  }

  private insert(x: Float64Array, y: Float64Array, i: number): void {
    const px = x[i] ?? 0
    const py = y[i] ?? 0
    let node = 0
    for (;;) {
      const half = (this.size[node] ?? 0) / 2
      const first = this.child[node] ?? -1
      if (first !== -1) {
        const right = px >= (this.x0[node] ?? 0) + half ? 1 : 0
        const below = py >= (this.y0[node] ?? 0) + half ? 2 : 0
        node = first + right + below
        continue
      }
      const head = this.point[node] ?? -1
      if (head === -1) {
        this.point[node] = i
        this.next[i] = -1
        return
      }
      // The same spot, or a cell too small to split: one more point in the leaf's list.
      if ((x[head] === px && y[head] === py) || half < 1e-6) {
        this.next[i] = head
        this.point[node] = i
        return
      }
      // Split the leaf: its points (all on one spot) go down to the quadrant of that spot.
      const x0 = this.x0[node] ?? 0
      const y0 = this.y0[node] ?? 0
      const start = this.add(x0, y0, half)
      this.add(x0 + half, y0, half)
      this.add(x0, y0 + half, half)
      this.add(x0 + half, y0 + half, half)
      this.child[node] = start
      this.point[node] = -1
      const hx = x[head] ?? 0
      const hy = y[head] ?? 0
      const quadrant = start + (hx >= x0 + half ? 1 : 0) + (hy >= y0 + half ? 2 : 0)
      this.point[quadrant] = head
    }
  }
}

const sharedTree = new QuadTree()
let sharedStack = new Int32Array(256)

/**
 * Adds to `vx`, `vy` the push of every note on every other (`strength` < 0 repels), scaled by
 * `alpha`: exact with `theta` 0, Barnes–Hut otherwise. Notes on one spot are pushed apart by
 * `jiggle` (deterministic when it is).
 */
export function manyBody(
  x: Float64Array,
  y: Float64Array,
  n: number,
  strength: number,
  theta: number,
  alpha: number,
  vx: Float64Array,
  vy: Float64Array,
  jiggle: () => number = () => 1e-6,
): void {
  if (n < 2) return
  const tree = sharedTree
  tree.build(x, y, n, strength)
  const theta2 = theta * theta
  for (let i = 0; i < n; i++) {
    const px = x[i] ?? 0
    const py = y[i] ?? 0
    let fx = 0
    let fy = 0
    let top = 0
    sharedStack[top++] = 0
    while (top > 0) {
      const node = sharedStack[--top] ?? 0
      const mass = tree.mass[node] ?? 0
      if (mass === 0) continue
      const first = tree.child[node] ?? -1
      if (first !== -1) {
        let dx = (tree.cx[node] ?? 0) - px
        let dy = (tree.cy[node] ?? 0) - py
        let d2 = dx * dx + dy * dy
        const w = tree.size[node] ?? 0
        if (w * w < theta2 * d2) {
          if (dx === 0) {
            dx = jiggle()
            d2 += dx * dx
          }
          if (dy === 0) {
            dy = jiggle()
            d2 += dy * dy
          }
          if (d2 < DISTANCE_MIN2) d2 = Math.sqrt(DISTANCE_MIN2 * d2)
          fx += (dx * mass) / d2
          fy += (dy * mass) / d2
          continue
        }
        if (top + 4 > sharedStack.length) {
          const bigger = new Int32Array(sharedStack.length * 2)
          bigger.set(sharedStack)
          sharedStack = bigger
        }
        sharedStack[top++] = first
        sharedStack[top++] = first + 1
        sharedStack[top++] = first + 2
        sharedStack[top++] = first + 3
        continue
      }
      for (let p = tree.point[node] ?? -1; p !== -1; p = tree.next[p] ?? -1) {
        if (p === i) continue
        let dx = (x[p] ?? 0) - px
        let dy = (y[p] ?? 0) - py
        let d2 = dx * dx + dy * dy
        if (dx === 0) {
          dx = jiggle()
          d2 += dx * dx
        }
        if (dy === 0) {
          dy = jiggle()
          d2 += dy * dy
        }
        if (d2 < DISTANCE_MIN2) d2 = Math.sqrt(DISTANCE_MIN2 * d2)
        fx += (dx * strength) / d2
        fy += (dy * strength) / d2
      }
    }
    vx[i] = (vx[i] ?? 0) + fx * alpha
    vy[i] = (vy[i] ?? 0) + fy * alpha
  }
}

/** The layout of one graph, step by step (see the top of the file). */
export class ForceLayout {
  readonly n: number
  readonly x: Float64Array
  readonly y: Float64Array
  private readonly vx: Float64Array
  private readonly vy: Float64Array
  private readonly fixed: Uint8Array
  private readonly fx: Float64Array
  private readonly fy: Float64Array
  private readonly source: Uint32Array
  private readonly target: Uint32Array
  private readonly bias: Float64Array
  private readonly strength: Float64Array
  private readonly random: () => number
  private readonly linkDistance: number
  private readonly repel: number
  private readonly gravity: number
  private readonly theta: number
  alpha: number

  constructor(n: number, edges: Uint32Array, options: ForceOptions = {}) {
    this.n = n
    this.x = new Float64Array(n)
    this.y = new Float64Array(n)
    this.vx = new Float64Array(n)
    this.vy = new Float64Array(n)
    this.fixed = new Uint8Array(n)
    this.fx = new Float64Array(n)
    this.fy = new Float64Array(n)
    this.random = lcg(options.seed ?? 1)
    this.linkDistance = options.linkDistance ?? 34
    this.repel = options.repel ?? -60
    this.gravity = options.gravity ?? 0.04
    this.theta = options.theta ?? 0.9
    this.alpha = options.alpha ?? 1
    const m = Math.floor(edges.length / 2)
    this.source = new Uint32Array(m)
    this.target = new Uint32Array(m)
    const count = new Uint32Array(n)
    let kept = 0
    for (let k = 0; k < m; k++) {
      const a = edges[2 * k] ?? 0
      const b = edges[2 * k + 1] ?? 0
      if (a >= n || b >= n || a === b) continue
      this.source[kept] = a
      this.target[kept] = b
      count[a] = (count[a] ?? 0) + 1
      count[b] = (count[b] ?? 0) + 1
      kept++
    }
    this.bias = new Float64Array(kept)
    this.strength = new Float64Array(kept)
    for (let k = 0; k < kept; k++) {
      const a = count[this.source[k] ?? 0] ?? 1
      const b = count[this.target[k] ?? 0] ?? 1
      this.bias[k] = a / (a + b)
      this.strength[k] = 1 / Math.min(a, b)
    }
    this.links = kept
    this.place(options.initial)
  }

  private readonly links: number

  /** Kept positions first, then each new note beside its placed neighbours, else on the spiral. */
  private place(initial: Float32Array | undefined): void {
    const placed = new Uint8Array(this.n)
    if (initial !== undefined) {
      for (let i = 0; i < this.n; i++) {
        const px = initial[2 * i]
        const py = initial[2 * i + 1]
        if (px === undefined || py === undefined || !Number.isFinite(px) || !Number.isFinite(py)) {
          continue
        }
        this.x[i] = px
        this.y[i] = py
        placed[i] = 1
      }
    }
    const sumX = new Float64Array(this.n)
    const sumY = new Float64Array(this.n)
    const known = new Uint32Array(this.n)
    for (let k = 0; k < this.links; k++) {
      const a = this.source[k] ?? 0
      const b = this.target[k] ?? 0
      if (placed[a] === 1 && placed[b] !== 1) {
        sumX[b] = (sumX[b] ?? 0) + (this.x[a] ?? 0)
        sumY[b] = (sumY[b] ?? 0) + (this.y[a] ?? 0)
        known[b] = (known[b] ?? 0) + 1
      } else if (placed[b] === 1 && placed[a] !== 1) {
        sumX[a] = (sumX[a] ?? 0) + (this.x[b] ?? 0)
        sumY[a] = (sumY[a] ?? 0) + (this.y[b] ?? 0)
        known[a] = (known[a] ?? 0) + 1
      }
    }
    let spiral = 0
    for (let i = 0; i < this.n; i++) {
      if (placed[i] === 1) continue
      const around = known[i] ?? 0
      if (around > 0) {
        this.x[i] = (sumX[i] ?? 0) / around + (this.random() - 0.5) * 4
        this.y[i] = (sumY[i] ?? 0) / around + (this.random() - 0.5) * 4
        continue
      }
      // The spiral d3-force starts from (phyllotaxis), a little shaken by the seed.
      const radius = 10 * Math.sqrt(0.5 + spiral)
      const angle = spiral * Math.PI * (3 - Math.sqrt(5))
      this.x[i] = radius * Math.cos(angle) + (this.random() - 0.5)
      this.y[i] = radius * Math.sin(angle) + (this.random() - 0.5)
      spiral++
    }
  }

  get stable(): boolean {
    return this.alpha < ALPHA_MIN
  }

  /** One step of the simulation. */
  tick(): void {
    const { n, x, y, vx, vy } = this
    this.alpha += (0 - this.alpha) * ALPHA_DECAY
    const alpha = this.alpha
    // Links: each pulls its two notes to rest at linkDistance, the lighter note moving more.
    for (let k = 0; k < this.links; k++) {
      const s = this.source[k] ?? 0
      const t = this.target[k] ?? 0
      let dx = (x[t] ?? 0) + (vx[t] ?? 0) - (x[s] ?? 0) - (vx[s] ?? 0)
      let dy = (y[t] ?? 0) + (vy[t] ?? 0) - (y[s] ?? 0) - (vy[s] ?? 0)
      if (dx === 0) dx = (this.random() - 0.5) * 1e-6
      if (dy === 0) dy = (this.random() - 0.5) * 1e-6
      let l = Math.sqrt(dx * dx + dy * dy)
      l = ((l - this.linkDistance) / l) * alpha * (this.strength[k] ?? 0)
      dx *= l
      dy *= l
      const b = this.bias[k] ?? 0.5
      vx[t] = (vx[t] ?? 0) - dx * b
      vy[t] = (vy[t] ?? 0) - dy * b
      vx[s] = (vx[s] ?? 0) + dx * (1 - b)
      vy[s] = (vy[s] ?? 0) + dy * (1 - b)
    }
    manyBody(x, y, n, this.repel, this.theta, alpha, vx, vy, () => (this.random() - 0.5) * 1e-6)
    const pull = this.gravity * alpha
    for (let i = 0; i < n; i++) {
      if (this.fixed[i] === 1) {
        x[i] = this.fx[i] ?? 0
        y[i] = this.fy[i] ?? 0
        vx[i] = 0
        vy[i] = 0
        continue
      }
      const nvx = ((vx[i] ?? 0) - (x[i] ?? 0) * pull) * VELOCITY_KEEP
      const nvy = ((vy[i] ?? 0) - (y[i] ?? 0) * pull) * VELOCITY_KEEP
      vx[i] = nvx
      vy[i] = nvy
      x[i] = (x[i] ?? 0) + nvx
      y[i] = (y[i] ?? 0) + nvy
    }
  }

  /** Steps until the layout settles, at most `limit` steps; the number of steps taken. */
  run(limit = 1000): number {
    if (this.n === 0) {
      this.alpha = 0
      return 0
    }
    let ticks = 0
    while (!this.stable && ticks < limit) {
      this.tick()
      ticks++
    }
    return ticks
  }

  /** Holds a note at x, y (dragged) until `unpin`. */
  pin(i: number, px: number, py: number): void {
    if (i < 0 || i >= this.n) return
    this.fixed[i] = 1
    this.fx[i] = px
    this.fy[i] = py
    this.x[i] = px
    this.y[i] = py
    this.vx[i] = 0
    this.vy[i] = 0
  }

  unpin(i: number): void {
    if (i < 0 || i >= this.n) return
    this.fixed[i] = 0
  }

  /** Heats the layout up to `alpha` (never cools it). */
  reheat(alpha: number): void {
    this.alpha = Math.max(this.alpha, alpha)
  }

  /** The positions as x, y pairs. */
  positions(): Float32Array {
    const xy = new Float32Array(2 * this.n)
    for (let i = 0; i < this.n; i++) {
      xy[2 * i] = this.x[i] ?? 0
      xy[2 * i + 1] = this.y[i] ?? 0
    }
    return xy
  }
}

/**
 * A graph to test and to measure with, the same for a seed: `n` notes and `m` links (fewer when
 * `m` cannot fit), no loop, no pair twice, the lower number first; a few notes gather many links,
 * as in a vault of notes.
 */
export function randomGraph(n: number, m: number, seed: number): Uint32Array {
  const random = lcg(seed)
  const max = (n * (n - 1)) / 2
  const want = Math.min(m, max)
  const seen = new Set<number>()
  const edges: number[] = []
  let attempts = 0
  while (edges.length / 2 < want && attempts < want * 50) {
    attempts++
    const a = Math.floor(random() * n)
    // Squared: low numbers come up more often, and gather links (hubs).
    const b = Math.floor(random() ** 2 * n)
    if (a === b) continue
    const low = Math.min(a, b)
    const high = Math.max(a, b)
    const key = low * n + high
    if (seen.has(key)) continue
    seen.add(key)
    edges.push(low, high)
  }
  return Uint32Array.from(edges)
}
