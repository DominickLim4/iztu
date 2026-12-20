// The force layout of the graph, in three dimensions: notes repel each other, links pull their two
// notes together, and every note is held to the shell of a sphere around the middle, so the graph
// is a hollow cloud the view turns around. The repulsion of every note on every other is
// approximated with an octree (Barnes–Hut, O(n log n) a step): a far group of notes pushes as one
// body at its centre of mass. The steps and constants follow d3-force (ISC) and d3-force-3d (MIT),
// written here on typed arrays: no dependency, nothing evaluated, the same code in a worker and in
// tests. Pure: no DOM, no clock. Deterministic: the same graph, start and seed give the same picture.

export interface ForceOptions {
  /** Seeds the small jitter that separates notes on the same spot. */
  seed?: number
  /**
   * Where each note starts, as x, y, z triples; NaN for a note with no position kept (placed beside
   * the notes it links to, or on the shell). Without it, every note starts on the shell.
   */
  initial?: Float32Array
  /** The heat to start with: 1 for a new layout, less to settle what was kept. */
  alpha?: number
  /** How far apart the two notes of a link rest. */
  linkDistance?: number
  /** How hard notes push each other away (negative). */
  repel?: number
  /** How hard a note is held to the shell, once the layout has cooled. */
  shell?: number
  /** Barnes–Hut's threshold: a group of size w at distance d acts as one when w / d < theta. */
  theta?: number
}

const ALPHA_MIN = 0.001
const ALPHA_DECAY = 1 - ALPHA_MIN ** (1 / 300)
const VELOCITY_KEEP = 0.6
const DISTANCE_MIN2 = 1
/** The room each note has on the shell (layout units): the shell's area is about n × this². */
const SHELL_SPACING = 30
const SHELL_FLOOR = 60
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

/** The radius of the shell `n` notes are laid out on: their room on it, never under a floor. */
export function shellRadius(n: number): number {
  return Math.max(SHELL_FLOOR, SHELL_SPACING * Math.sqrt(n / (4 * Math.PI)))
}

/** A small deterministic random source (a linear congruential generator, as d3-force's). */
export function lcg(seed: number): () => number {
  let state = (seed >>> 0) % 4294967296
  return () => {
    state = (1664525 * state + 1013904223) % 4294967296
    return state / 4294967296
  }
}

/**
 * The octree of one step: nodes in flat arrays (children eight by eight), each leaf holding a list
 * of points on one spot. Grown by doubling; kept between steps to avoid allocating.
 */
class OcTree {
  capacity = 0
  count = 0
  child = new Int32Array(0)
  point = new Int32Array(0)
  x0 = new Float64Array(0)
  y0 = new Float64Array(0)
  z0 = new Float64Array(0)
  size = new Float64Array(0)
  mass = new Float64Array(0)
  cx = new Float64Array(0)
  cy = new Float64Array(0)
  cz = new Float64Array(0)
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
    this.z0 = float(this.z0)
    this.size = float(this.size)
    this.mass = float(this.mass)
    this.cx = float(this.cx)
    this.cy = float(this.cy)
    this.cz = float(this.cz)
    this.capacity = capacity
  }

  private add(x0: number, y0: number, z0: number, size: number): number {
    this.grow(this.count + 1)
    const node = this.count++
    this.child[node] = -1
    this.point[node] = -1
    this.x0[node] = x0
    this.y0[node] = y0
    this.z0[node] = z0
    this.size[node] = size
    return node
  }

  build(x: Float64Array, y: Float64Array, z: Float64Array, n: number, strength: number): void {
    this.count = 0
    if (this.next.length < n) this.next = new Int32Array(n)
    let minX = Infinity
    let minY = Infinity
    let minZ = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let maxZ = -Infinity
    for (let i = 0; i < n; i++) {
      const px = x[i] ?? 0
      const py = y[i] ?? 0
      const pz = z[i] ?? 0
      if (px < minX) minX = px
      if (px > maxX) maxX = px
      if (py < minY) minY = py
      if (py > maxY) maxY = py
      if (pz < minZ) minZ = pz
      if (pz > maxZ) maxZ = pz
    }
    const size = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1) * 1.0001
    this.grow(Math.max(8 * n, 64))
    this.add(minX, minY, minZ, size)
    for (let i = 0; i < n; i++) this.insert(x, y, z, i)
    // Masses and centres from the leaves up: a node's children always come after it.
    for (let node = this.count - 1; node >= 0; node--) {
      const first = this.child[node] ?? -1
      let mass = 0
      let sx = 0
      let sy = 0
      let sz = 0
      if (first === -1) {
        for (let p = this.point[node] ?? -1; p !== -1; p = this.next[p] ?? -1) {
          mass += strength
          sx += (x[p] ?? 0) * strength
          sy += (y[p] ?? 0) * strength
          sz += (z[p] ?? 0) * strength
        }
      } else {
        for (let c = first; c < first + 8; c++) {
          const m = this.mass[c] ?? 0
          mass += m
          sx += (this.cx[c] ?? 0) * m
          sy += (this.cy[c] ?? 0) * m
          sz += (this.cz[c] ?? 0) * m
        }
      }
      this.mass[node] = mass
      this.cx[node] = mass === 0 ? 0 : sx / mass
      this.cy[node] = mass === 0 ? 0 : sy / mass
      this.cz[node] = mass === 0 ? 0 : sz / mass
    }
  }

  private insert(x: Float64Array, y: Float64Array, z: Float64Array, i: number): void {
    const px = x[i] ?? 0
    const py = y[i] ?? 0
    const pz = z[i] ?? 0
    let node = 0
    for (;;) {
      const half = (this.size[node] ?? 0) / 2
      const first = this.child[node] ?? -1
      if (first !== -1) {
        const right = px >= (this.x0[node] ?? 0) + half ? 1 : 0
        const below = py >= (this.y0[node] ?? 0) + half ? 2 : 0
        const behind = pz >= (this.z0[node] ?? 0) + half ? 4 : 0
        node = first + right + below + behind
        continue
      }
      const head = this.point[node] ?? -1
      if (head === -1) {
        this.point[node] = i
        this.next[i] = -1
        return
      }
      // The same spot, or a cell too small to split: one more point in the leaf's list.
      if ((x[head] === px && y[head] === py && z[head] === pz) || half < 1e-6) {
        this.next[i] = head
        this.point[node] = i
        return
      }
      // Split the leaf: its points (all on one spot) go down to the octant of that spot.
      const x0 = this.x0[node] ?? 0
      const y0 = this.y0[node] ?? 0
      const z0 = this.z0[node] ?? 0
      const start = this.count
      for (let octant = 0; octant < 8; octant++) {
        this.add(
          x0 + (octant & 1 ? half : 0),
          y0 + (octant & 2 ? half : 0),
          z0 + (octant & 4 ? half : 0),
          half,
        )
      }
      this.child[node] = start
      this.point[node] = -1
      const octant =
        ((x[head] ?? 0) >= x0 + half ? 1 : 0) +
        ((y[head] ?? 0) >= y0 + half ? 2 : 0) +
        ((z[head] ?? 0) >= z0 + half ? 4 : 0)
      this.point[start + octant] = head
    }
  }
}

const sharedTree = new OcTree()
let sharedStack = new Int32Array(512)

/**
 * Adds to `vx`, `vy`, `vz` the push of every note on every other (`strength` < 0 repels), scaled by
 * `alpha`: exact with `theta` 0, Barnes–Hut otherwise. Notes on one spot are pushed apart by
 * `jiggle` (deterministic when it is).
 */
export function manyBody(
  x: Float64Array,
  y: Float64Array,
  z: Float64Array,
  n: number,
  strength: number,
  theta: number,
  alpha: number,
  vx: Float64Array,
  vy: Float64Array,
  vz: Float64Array,
  jiggle: () => number = () => 1e-6,
): void {
  if (n < 2) return
  const tree = sharedTree
  tree.build(x, y, z, n, strength)
  const theta2 = theta * theta
  for (let i = 0; i < n; i++) {
    const px = x[i] ?? 0
    const py = y[i] ?? 0
    const pz = z[i] ?? 0
    let fx = 0
    let fy = 0
    let fz = 0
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
        let dz = (tree.cz[node] ?? 0) - pz
        let d2 = dx * dx + dy * dy + dz * dz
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
          if (dz === 0) {
            dz = jiggle()
            d2 += dz * dz
          }
          if (d2 < DISTANCE_MIN2) d2 = Math.sqrt(DISTANCE_MIN2 * d2)
          fx += (dx * mass) / d2
          fy += (dy * mass) / d2
          fz += (dz * mass) / d2
          continue
        }
        if (top + 8 > sharedStack.length) {
          const bigger = new Int32Array(sharedStack.length * 2)
          bigger.set(sharedStack)
          sharedStack = bigger
        }
        for (let c = first; c < first + 8; c++) sharedStack[top++] = c
        continue
      }
      for (let p = tree.point[node] ?? -1; p !== -1; p = tree.next[p] ?? -1) {
        if (p === i) continue
        let dx = (x[p] ?? 0) - px
        let dy = (y[p] ?? 0) - py
        let dz = (z[p] ?? 0) - pz
        let d2 = dx * dx + dy * dy + dz * dz
        if (dx === 0) {
          dx = jiggle()
          d2 += dx * dx
        }
        if (dy === 0) {
          dy = jiggle()
          d2 += dy * dy
        }
        if (dz === 0) {
          dz = jiggle()
          d2 += dz * dz
        }
        if (d2 < DISTANCE_MIN2) d2 = Math.sqrt(DISTANCE_MIN2 * d2)
        fx += (dx * strength) / d2
        fy += (dy * strength) / d2
        fz += (dz * strength) / d2
      }
    }
    vx[i] = (vx[i] ?? 0) + fx * alpha
    vy[i] = (vy[i] ?? 0) + fy * alpha
    vz[i] = (vz[i] ?? 0) + fz * alpha
  }
}

/** The layout of one graph, step by step (see the top of the file). */
export class ForceLayout {
  readonly n: number
  readonly x: Float64Array
  readonly y: Float64Array
  readonly z: Float64Array
  /** The radius of the shell the notes are held to. */
  readonly radius: number
  private readonly vx: Float64Array
  private readonly vy: Float64Array
  private readonly vz: Float64Array
  private readonly source: Uint32Array
  private readonly target: Uint32Array
  private readonly bias: Float64Array
  private readonly strength: Float64Array
  private readonly links: number
  private readonly random: () => number
  private readonly linkDistance: number
  private readonly repel: number
  private readonly shell: number
  private readonly theta: number
  alpha: number

  constructor(n: number, edges: Uint32Array, options: ForceOptions = {}) {
    this.n = n
    this.x = new Float64Array(n)
    this.y = new Float64Array(n)
    this.z = new Float64Array(n)
    this.vx = new Float64Array(n)
    this.vy = new Float64Array(n)
    this.vz = new Float64Array(n)
    this.radius = shellRadius(n)
    this.random = lcg(options.seed ?? 1)
    this.linkDistance = options.linkDistance ?? 34
    this.repel = options.repel ?? -60
    this.shell = options.shell ?? 0.3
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

  /** Kept positions first, then each new note beside its placed neighbours, else on the shell. */
  private place(initial: Float32Array | undefined): void {
    const placed = new Uint8Array(this.n)
    if (initial !== undefined) {
      for (let i = 0; i < this.n; i++) {
        const px = initial[3 * i]
        const py = initial[3 * i + 1]
        const pz = initial[3 * i + 2]
        if (
          px === undefined ||
          py === undefined ||
          pz === undefined ||
          !Number.isFinite(px) ||
          !Number.isFinite(py) ||
          !Number.isFinite(pz)
        ) {
          continue
        }
        this.x[i] = px
        this.y[i] = py
        this.z[i] = pz
        placed[i] = 1
      }
    }
    const sumX = new Float64Array(this.n)
    const sumY = new Float64Array(this.n)
    const sumZ = new Float64Array(this.n)
    const known = new Uint32Array(this.n)
    for (let k = 0; k < this.links; k++) {
      const a = this.source[k] ?? 0
      const b = this.target[k] ?? 0
      const from =
        placed[a] === 1 && placed[b] !== 1 ? a : placed[b] === 1 && placed[a] !== 1 ? b : -1
      if (from === -1) continue
      const to = from === a ? b : a
      sumX[to] = (sumX[to] ?? 0) + (this.x[from] ?? 0)
      sumY[to] = (sumY[to] ?? 0) + (this.y[from] ?? 0)
      sumZ[to] = (sumZ[to] ?? 0) + (this.z[from] ?? 0)
      known[to] = (known[to] ?? 0) + 1
    }
    let unplaced = 0
    for (let i = 0; i < this.n; i++) if (placed[i] !== 1 && (known[i] ?? 0) === 0) unplaced++
    let spiral = 0
    for (let i = 0; i < this.n; i++) {
      if (placed[i] === 1) continue
      const around = known[i] ?? 0
      if (around > 0) {
        // Beside its neighbours: their middle, a little shaken, out on the shell.
        const mx = (sumX[i] ?? 0) / around + (this.random() - 0.5) * 4
        const my = (sumY[i] ?? 0) / around + (this.random() - 0.5) * 4
        const mz = (sumZ[i] ?? 0) / around + (this.random() - 0.5) * 4
        const length = Math.hypot(mx, my, mz)
        const scale = length > 1e-6 ? this.radius / length : 1
        this.x[i] = mx * scale
        this.y[i] = my * scale
        this.z[i] = mz * scale
        continue
      }
      // The Fibonacci sphere: points spread evenly over the shell, a little shaken by the seed.
      const height = 1 - (2 * (spiral + 0.5)) / Math.max(unplaced, 1)
      const ring = Math.sqrt(Math.max(0, 1 - height * height))
      const angle = spiral * GOLDEN_ANGLE
      this.x[i] = this.radius * ring * Math.cos(angle) + (this.random() - 0.5)
      this.y[i] = this.radius * height + (this.random() - 0.5)
      this.z[i] = this.radius * ring * Math.sin(angle) + (this.random() - 0.5)
      spiral++
    }
  }

  get stable(): boolean {
    return this.alpha < ALPHA_MIN
  }

  /** One step of the simulation. */
  tick(): void {
    const { n, x, y, z, vx, vy, vz } = this
    this.alpha += (0 - this.alpha) * ALPHA_DECAY
    const alpha = this.alpha
    // Links: each pulls its two notes to rest at linkDistance, the lighter note moving more.
    for (let k = 0; k < this.links; k++) {
      const s = this.source[k] ?? 0
      const t = this.target[k] ?? 0
      let dx = (x[t] ?? 0) + (vx[t] ?? 0) - (x[s] ?? 0) - (vx[s] ?? 0)
      let dy = (y[t] ?? 0) + (vy[t] ?? 0) - (y[s] ?? 0) - (vy[s] ?? 0)
      let dz = (z[t] ?? 0) + (vz[t] ?? 0) - (z[s] ?? 0) - (vz[s] ?? 0)
      if (dx === 0) dx = (this.random() - 0.5) * 1e-6
      if (dy === 0) dy = (this.random() - 0.5) * 1e-6
      if (dz === 0) dz = (this.random() - 0.5) * 1e-6
      let l = Math.sqrt(dx * dx + dy * dy + dz * dz)
      l = ((l - this.linkDistance) / l) * alpha * (this.strength[k] ?? 0)
      dx *= l
      dy *= l
      dz *= l
      const b = this.bias[k] ?? 0.5
      vx[t] = (vx[t] ?? 0) - dx * b
      vy[t] = (vy[t] ?? 0) - dy * b
      vz[t] = (vz[t] ?? 0) - dz * b
      vx[s] = (vx[s] ?? 0) + dx * (1 - b)
      vy[s] = (vy[s] ?? 0) + dy * (1 - b)
      vz[s] = (vz[s] ?? 0) + dz * (1 - b)
    }
    manyBody(
      x,
      y,
      z,
      n,
      this.repel,
      this.theta,
      alpha,
      vx,
      vy,
      vz,
      () => (this.random() - 0.5) * 1e-6,
    )
    // The shell: each note pulled toward the sphere's surface along its radius. Loose while the
    // layout is hot, so linked notes can cross the middle to find each other; firm as it cools.
    const hold = this.shell * (0.15 + 0.85 * (1 - Math.min(1, alpha * 2)))
    for (let i = 0; i < n; i++) {
      const px = x[i] ?? 0
      const py = y[i] ?? 0
      const pz = z[i] ?? 0
      const r = Math.sqrt(px * px + py * py + pz * pz)
      const pull = r > 1e-9 ? ((this.radius - r) / r) * hold : 0
      const nvx = ((vx[i] ?? 0) + px * pull) * VELOCITY_KEEP
      const nvy = ((vy[i] ?? 0) + py * pull) * VELOCITY_KEEP
      const nvz = ((vz[i] ?? 0) + pz * pull) * VELOCITY_KEEP
      vx[i] = nvx
      vy[i] = nvy
      vz[i] = nvz
      x[i] = px + nvx
      y[i] = py + nvy
      z[i] = pz + nvz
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

  /** Heats the layout up to `alpha` (never cools it). */
  reheat(alpha: number): void {
    this.alpha = Math.max(this.alpha, alpha)
  }

  /** The positions as x, y, z triples. */
  positions(): Float32Array {
    const xyz = new Float32Array(3 * this.n)
    for (let i = 0; i < this.n; i++) {
      xyz[3 * i] = this.x[i] ?? 0
      xyz[3 * i + 1] = this.y[i] ?? 0
      xyz[3 * i + 2] = this.z[i] ?? 0
    }
    return xyz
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
