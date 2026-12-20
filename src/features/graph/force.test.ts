import { describe, expect, it } from 'vitest'
import { ForceLayout, lcg, manyBody, randomGraph, shellRadius } from './force'

function distance(xyz: Float32Array, a: number, b: number): number {
  return Math.hypot(
    (xyz[3 * a] ?? 0) - (xyz[3 * b] ?? 0),
    (xyz[3 * a + 1] ?? 0) - (xyz[3 * b + 1] ?? 0),
    (xyz[3 * a + 2] ?? 0) - (xyz[3 * b + 2] ?? 0),
  )
}

/** The mean length of the links and the mean distance of pairs that are not linked. */
function lengths(layout: ForceLayout, edges: Uint32Array) {
  const n = layout.n
  const xyz = layout.positions()
  let linked = 0
  const pairs = new Set<number>()
  for (let k = 0; k < edges.length; k += 2) {
    const a = edges[k] ?? 0
    const b = edges[k + 1] ?? 0
    linked += distance(xyz, a, b)
    pairs.add(a * n + b)
    pairs.add(b * n + a)
  }
  let apart = 0
  let count = 0
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      if (pairs.has(a * n + b)) continue
      apart += distance(xyz, a, b)
      count++
    }
  }
  return { linked: linked / (edges.length / 2), apart: apart / count }
}

/** Each note's distance from the middle (the origin). */
function radii(layout: ForceLayout): number[] {
  const xyz = layout.positions()
  return Array.from({ length: layout.n }, (_, i) =>
    Math.hypot(xyz[3 * i] ?? 0, xyz[3 * i + 1] ?? 0, xyz[3 * i + 2] ?? 0),
  )
}

describe('the force layout', () => {
  it('settles: it stops by itself, with linked notes nearer than the others', () => {
    const edges = randomGraph(120, 240, 7)
    const layout = new ForceLayout(120, edges, { seed: 1 })
    const ticks = layout.run(1000)
    expect(layout.stable).toBe(true)
    expect(ticks).toBeLessThan(1000)
    const { linked, apart } = lengths(layout, edges)
    // On a shell of fixed size a random graph cannot fold as tight as on a plane.
    expect(linked).toBeLessThan(apart * 0.6)
    for (const value of layout.positions()) expect(Number.isFinite(value)).toBe(true)
  })

  it('lays the notes out in three dimensions, on the shell of a sphere', () => {
    const n = 400
    const layout = new ForceLayout(n, randomGraph(n, 900, 3), { seed: 2 })
    layout.run()
    const radius = shellRadius(n)
    const shell = radii(layout)
    const mean = shell.reduce((sum, r) => sum + r, 0) / n
    expect(mean / radius).toBeGreaterThan(0.85)
    expect(mean / radius).toBeLessThan(1.25)
    // A shell, not a ball: nearly every note is near its surface, none in the middle.
    const near = shell.filter((r) => Math.abs(r - mean) < mean * 0.25).length
    expect(near / n).toBeGreaterThan(0.9)
    expect(Math.min(...shell)).toBeGreaterThan(mean * 0.4)
    // All three axes are used.
    const xyz = layout.positions()
    for (const axis of [0, 1, 2]) {
      let low = Infinity
      let high = -Infinity
      for (let i = 0; i < n; i++) {
        low = Math.min(low, xyz[3 * i + axis] ?? 0)
        high = Math.max(high, xyz[3 * i + axis] ?? 0)
      }
      expect(high - low).toBeGreaterThan(mean)
    }
  })

  it('starts a new layout on the shell', () => {
    const n = 200
    const layout = new ForceLayout(n, new Uint32Array(), { seed: 1 })
    const radius = shellRadius(n)
    for (const r of radii(layout)) expect(Math.abs(r - radius)).toBeLessThan(radius * 0.05)
  })

  it('gives the same picture for the same graph and seed, another for another seed', () => {
    const edges = randomGraph(80, 120, 3)
    const first = new ForceLayout(80, edges, { seed: 5 })
    const second = new ForceLayout(80, edges, { seed: 5 })
    first.run()
    second.run()
    expect(second.positions()).toEqual(first.positions())
    const other = new ForceLayout(80, edges, { seed: 6 })
    other.run()
    expect(other.positions()).not.toEqual(first.positions())
  })

  it('approximates the exact repulsion (Barnes–Hut), and is exact with theta 0', () => {
    // Points spread through a cube: on the shell the pushes nearly cancel, and the error of the
    // approximation reads large against a net push near zero.
    const n = 400
    const random = lcg(2)
    const cube = () => Float64Array.from({ length: n }, () => (random() - 0.5) * 400)
    const x = cube()
    const y = cube()
    const z = cube()
    const exact = { vx: new Float64Array(n), vy: new Float64Array(n), vz: new Float64Array(n) }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue
        const dx = (x[j] ?? 0) - (x[i] ?? 0)
        const dy = (y[j] ?? 0) - (y[i] ?? 0)
        const dz = (z[j] ?? 0) - (z[i] ?? 0)
        let d2 = dx * dx + dy * dy + dz * dz
        if (d2 < 1) d2 = Math.sqrt(d2)
        exact.vx[i] = (exact.vx[i] ?? 0) + (dx * -30) / d2
        exact.vy[i] = (exact.vy[i] ?? 0) + (dy * -30) / d2
        exact.vz[i] = (exact.vz[i] ?? 0) + (dz * -30) / d2
      }
    }
    const zero = { vx: new Float64Array(n), vy: new Float64Array(n), vz: new Float64Array(n) }
    manyBody(x, y, z, n, -30, 0, 1, zero.vx, zero.vy, zero.vz)
    for (let i = 0; i < n; i++) {
      expect(zero.vx[i]).toBeCloseTo(exact.vx[i] ?? 0, 6)
      expect(zero.vy[i]).toBeCloseTo(exact.vy[i] ?? 0, 6)
      expect(zero.vz[i]).toBeCloseTo(exact.vz[i] ?? 0, 6)
    }
    const near = { vx: new Float64Array(n), vy: new Float64Array(n), vz: new Float64Array(n) }
    manyBody(x, y, z, n, -30, 0.9, 1, near.vx, near.vy, near.vz)
    let error = 0
    let size = 0
    for (let i = 0; i < n; i++) {
      error += Math.hypot(
        (near.vx[i] ?? 0) - (exact.vx[i] ?? 0),
        (near.vy[i] ?? 0) - (exact.vy[i] ?? 0),
        (near.vz[i] ?? 0) - (exact.vz[i] ?? 0),
      )
      size += Math.hypot(exact.vx[i] ?? 0, exact.vy[i] ?? 0, exact.vz[i] ?? 0)
    }
    expect(error / size).toBeLessThan(0.05)
  })

  it('copes with notes on the same spot, and with no note or one', () => {
    const together = new ForceLayout(3, Uint32Array.from([0, 1]), {
      seed: 1,
      initial: Float32Array.from([5, 5, 5, 5, 5, 5, 5, 5, 5]),
    })
    together.run()
    const xyz = together.positions()
    expect(distance(xyz, 0, 1)).toBeGreaterThan(1)
    for (const value of xyz) expect(Number.isFinite(value)).toBe(true)
    const none = new ForceLayout(0, new Uint32Array())
    expect(none.run()).toBe(0)
    expect(none.positions()).toHaveLength(0)
    const one = new ForceLayout(1, new Uint32Array())
    one.run()
    expect(one.positions()).toHaveLength(3)
  })

  it('starts from the positions kept, placing a new note by its neighbours', () => {
    const edges = randomGraph(60, 90, 11)
    const settled = new ForceLayout(60, edges, { seed: 4 })
    settled.run()
    const kept = settled.positions()
    // Reopened with the same positions and little heat, nothing goes far.
    const again = new ForceLayout(60, edges, { seed: 4, initial: kept, alpha: 0.05 })
    again.run()
    const moved = again.positions()
    let far = 0
    for (let i = 0; i < 60; i++) {
      far = Math.max(
        far,
        Math.hypot(
          (moved[3 * i] ?? 0) - (kept[3 * i] ?? 0),
          (moved[3 * i + 1] ?? 0) - (kept[3 * i + 1] ?? 0),
          (moved[3 * i + 2] ?? 0) - (kept[3 * i + 2] ?? 0),
        ),
      )
    }
    expect(far).toBeLessThan(20)
    // A note not kept (NaN) starts beside the notes it links to, on the shell.
    const r = 100
    const initial = Float32Array.from([r, 0, 0, 0, r, 0, Number.NaN, Number.NaN, Number.NaN])
    const placed = new ForceLayout(3, Uint32Array.from([0, 2, 1, 2]), { seed: 1, initial })
    const at = placed.positions()
    expect(distance(at, 2, 0)).toBeLessThan(r)
    expect(distance(at, 2, 1)).toBeLessThan(r)
  })

  it('lays out 3,000 notes and 10,000 links in a reasonable time', () => {
    const edges = randomGraph(3000, 10000, 1)
    const layout = new ForceLayout(3000, edges, { seed: 1 })
    const started = performance.now()
    const ticks = layout.run()
    const elapsed = performance.now() - started
    expect(layout.stable).toBe(true)
    // Measured about 1.5 s here; the bound is loose for a slow machine.
    expect(elapsed / ticks).toBeLessThan(80)
    // Under coverage and a full parallel run it took 7.7 s in 2D: the per-step bound is the measure.
  }, 40_000)
})

describe('the radius of the shell', () => {
  it('grows with the square root of the notes, from a floor', () => {
    expect(shellRadius(0)).toBeGreaterThan(0)
    expect(shellRadius(4)).toBe(shellRadius(1))
    expect(shellRadius(4000) / shellRadius(1000)).toBeCloseTo(2, 1)
  })
})

describe('the random graph of the tests and the measures', () => {
  it('is the same for a seed, with the links asked for, no loop and no pair twice', () => {
    const edges = randomGraph(50, 100, 9)
    expect(randomGraph(50, 100, 9)).toEqual(edges)
    expect(edges).toHaveLength(200)
    const seen = new Set<number>()
    for (let k = 0; k < edges.length; k += 2) {
      const a = edges[k] ?? 0
      const b = edges[k + 1] ?? 0
      expect(a).not.toBe(b)
      expect(a).toBeLessThan(b)
      expect(seen.has(a * 50 + b)).toBe(false)
      seen.add(a * 50 + b)
    }
  })
})
