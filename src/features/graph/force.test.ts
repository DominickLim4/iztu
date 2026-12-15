import { describe, expect, it } from 'vitest'
import { ForceLayout, manyBody, randomGraph } from './force'

/** The mean length of the links and the mean distance of pairs that are not linked. */
function lengths(layout: ForceLayout, edges: Uint32Array) {
  const n = layout.n
  const xy = layout.positions()
  const distance = (a: number, b: number) =>
    Math.hypot((xy[2 * a] ?? 0) - (xy[2 * b] ?? 0), (xy[2 * a + 1] ?? 0) - (xy[2 * b + 1] ?? 0))
  let linked = 0
  const pairs = new Set<number>()
  for (let k = 0; k < edges.length; k += 2) {
    const a = edges[k] ?? 0
    const b = edges[k + 1] ?? 0
    linked += distance(a, b)
    pairs.add(a * n + b)
    pairs.add(b * n + a)
  }
  let apart = 0
  let count = 0
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      if (pairs.has(a * n + b)) continue
      apart += distance(a, b)
      count++
    }
  }
  return { linked: linked / (edges.length / 2), apart: apart / count }
}

describe('the force layout', () => {
  it('settles: it stops by itself, with linked notes nearer than the others', () => {
    const edges = randomGraph(120, 240, 7)
    const layout = new ForceLayout(120, edges, { seed: 1 })
    const ticks = layout.run(1000)
    expect(layout.stable).toBe(true)
    expect(ticks).toBeLessThan(1000)
    const { linked, apart } = lengths(layout, edges)
    expect(linked).toBeLessThan(apart / 2)
    for (const value of layout.positions()) expect(Number.isFinite(value)).toBe(true)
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
    const n = 400
    const layout = new ForceLayout(n, new Uint32Array(), { seed: 2 })
    const { x, y } = layout
    const exact = { vx: new Float64Array(n), vy: new Float64Array(n) }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue
        const dx = (x[j] ?? 0) - (x[i] ?? 0)
        const dy = (y[j] ?? 0) - (y[i] ?? 0)
        let d2 = dx * dx + dy * dy
        if (d2 < 1) d2 = Math.sqrt(d2)
        exact.vx[i] = (exact.vx[i] ?? 0) + (dx * -30) / d2
        exact.vy[i] = (exact.vy[i] ?? 0) + (dy * -30) / d2
      }
    }
    const zero = { vx: new Float64Array(n), vy: new Float64Array(n) }
    manyBody(x, y, n, -30, 0, 1, zero.vx, zero.vy)
    for (let i = 0; i < n; i++) {
      expect(zero.vx[i]).toBeCloseTo(exact.vx[i] ?? 0, 6)
      expect(zero.vy[i]).toBeCloseTo(exact.vy[i] ?? 0, 6)
    }
    const near = { vx: new Float64Array(n), vy: new Float64Array(n) }
    manyBody(x, y, n, -30, 0.9, 1, near.vx, near.vy)
    let error = 0
    let size = 0
    for (let i = 0; i < n; i++) {
      error += Math.hypot(
        (near.vx[i] ?? 0) - (exact.vx[i] ?? 0),
        (near.vy[i] ?? 0) - (exact.vy[i] ?? 0),
      )
      size += Math.hypot(exact.vx[i] ?? 0, exact.vy[i] ?? 0)
    }
    expect(error / size).toBeLessThan(0.05)
  })

  it('copes with notes on the same spot, and with no note or one', () => {
    const together = new ForceLayout(3, Uint32Array.from([0, 1]), {
      seed: 1,
      initial: Float32Array.from([5, 5, 5, 5, 5, 5]),
    })
    together.run()
    const xy = together.positions()
    expect(Math.hypot((xy[0] ?? 0) - (xy[2] ?? 0), (xy[1] ?? 0) - (xy[3] ?? 0))).toBeGreaterThan(1)
    for (const value of xy) expect(Number.isFinite(value)).toBe(true)
    const none = new ForceLayout(0, new Uint32Array())
    expect(none.run()).toBe(0)
    expect(none.positions()).toHaveLength(0)
    const one = new ForceLayout(1, new Uint32Array())
    one.run()
    expect(one.positions()).toHaveLength(2)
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
          (moved[2 * i] ?? 0) - (kept[2 * i] ?? 0),
          (moved[2 * i + 1] ?? 0) - (kept[2 * i + 1] ?? 0),
        ),
      )
    }
    expect(far).toBeLessThan(20)
    // A note not kept (NaN) starts beside the notes it links to.
    const initial = Float32Array.from([0, 0, 100, 100, Number.NaN, Number.NaN])
    const placed = new ForceLayout(3, Uint32Array.from([0, 2, 1, 2]), { seed: 1, initial })
    expect(Math.hypot((placed.x[2] ?? 0) - 50, (placed.y[2] ?? 0) - 50)).toBeLessThan(10)
  })

  it('keeps a pinned note where it was put, and lets it go', () => {
    const edges = randomGraph(30, 40, 2)
    const layout = new ForceLayout(30, edges, { seed: 3 })
    layout.pin(4, 500, -200)
    layout.reheat(1)
    layout.run()
    expect(layout.x[4]).toBe(500)
    expect(layout.y[4]).toBe(-200)
    layout.unpin(4)
    layout.reheat(0.3)
    layout.run()
    expect(layout.x[4]).not.toBe(500)
  })

  it('lays out 3,000 notes and 10,000 links in a reasonable time', () => {
    const edges = randomGraph(3000, 10000, 1)
    const layout = new ForceLayout(3000, edges, { seed: 1 })
    const started = performance.now()
    const ticks = layout.run()
    const elapsed = performance.now() - started
    expect(layout.stable).toBe(true)
    // Measured about 1 s here; the bound is loose for a slow machine.
    expect(elapsed / ticks).toBeLessThan(60)
    // Under coverage and a full parallel run it took 7.7 s: the per-step bound is the measure.
  }, 30_000)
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
