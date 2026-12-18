import { describe, expect, it } from 'vitest'
import {
  GROW,
  MAX_LIGHTS,
  MAX_ZOOM,
  MIN_ZOOM,
  PointerVelocity,
  SWAY_LIMIT,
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
  stepSpring,
  stepSway,
  stillSway,
  zoomCamera,
  type Camera,
  type Light,
} from './motion'

const FRAME = 1 / 60

/** Steps `step(dt)` at 60 frames a second until it says it stopped; the seconds it took. */
function runUntilStill(step: (dt: number) => boolean, limit = 10): number {
  let time = 0
  while (step(FRAME)) {
    time += FRAME
    if (time > limit) throw new Error('never stopped')
  }
  return time
}

/** The world point under screen point (sx, sy). */
function worldAt(camera: Camera, sx: number, sy: number) {
  return { x: (sx - camera.x) / camera.k, y: (sy - camera.y) / camera.k }
}

describe('the sway of the notes when the drawing is dragged', () => {
  // Node 0 is a hub with 40 links, node 1 a leaf with one, node 2 has none.
  const degree = new Uint32Array([40, 1, 0, 1, 1, 1])
  const xy = new Float32Array([0, 0, 600, 0, 0, 600, 300, 300, 610, 0, 620, 0])
  const camera: Camera = { x: 0, y: 0, k: 1 }

  function swung() {
    const sway = createSway(degree)
    // Grabbed far from everything: every note trails as loosely as it is.
    grabSway(sway, xy, camera, -5000, -5000)
    return sway
  }

  it('gives a leaf a looser, slower swing than a hub, the same every time', () => {
    const sway = createSway(degree)
    expect(sway.looseness[1]).toBeGreaterThan(sway.looseness[0] ?? 1)
    expect(sway.omega[1]).toBeLessThan(sway.omega[0] ?? 0)
    const again = createSway(degree)
    expect([...again.looseness]).toEqual([...sway.looseness])
    expect([...again.omega]).toEqual([...sway.omega])
    // Notes of the same degree are not twins: the cloud ripples instead of sliding as one.
    expect(sway.omega[3]).not.toBe(sway.omega[4])
    expect(sway.omega[4]).not.toBe(sway.omega[5])
  })

  it('leaves the notes behind the movement, then swings them back past their place and settles', () => {
    const sway = swung()
    // The drawing moves 40 px to the right over a few frames.
    for (let frame = 0; frame < 4; frame++) {
      pushSway(sway, 10, 0)
      stepSway(sway, FRAME)
    }
    const leaf = () => sway.shown[2] ?? 0
    expect(leaf()).toBeLessThan(-2)
    expect(sway.shown[3]).toBeCloseTo(0, 5)
    // The hub trails less than the leaf.
    expect(Math.abs(sway.shown[0] ?? 0)).toBeLessThan(Math.abs(leaf()))
    // Let go: the leaf comes back, overshoots to the other side, and comes to rest at its place.
    let overshoot = 0
    const time = runUntilStill((dt) => {
      const moving = stepSway(sway, dt)
      overshoot = Math.max(overshoot, leaf())
      return moving
    })
    expect(overshoot).toBeGreaterThan(0.5)
    expect(time).toBeLessThan(2.5)
    expect(sway.moving).toBe(false)
    expect([...sway.shown].every((value) => value === 0)).toBe(true)
    expect([...sway.offset].every((value) => value === 0)).toBe(true)
  })

  it('keeps the note under the hand with the hand, and lets the far ones trail', () => {
    const sway = createSway(degree)
    // Grabbed right on node 1.
    grabSway(sway, xy, camera, 600, 0)
    pushSway(sway, 30, 0)
    stepSway(sway, FRAME)
    expect(Math.abs(sway.shown[2] ?? 0)).toBeLessThan(0.5)
    expect(Math.abs(sway.shown[6] ?? 0)).toBeGreaterThan(5)
  })

  it('trails less when the drawing is zoomed far out, where the notes are close together', () => {
    const near = createSway(degree)
    const far = createSway(degree)
    grabSway(near, xy, { x: 0, y: 0, k: 1 }, -5000, -5000)
    grabSway(far, xy, { x: 0, y: 0, k: 0.1 }, -5000, -5000)
    for (const sway of [near, far]) {
      pushSway(sway, 10, 0)
      stepSway(sway, FRAME)
    }
    const trail = (sway: ReturnType<typeof createSway>) => Math.abs(sway.offset[2] ?? 0)
    expect(trail(far)).toBeLessThan(trail(near) * 0.5)
    expect(trail(far)).toBeGreaterThan(trail(near) * 0.2)
  })

  it('never draws a note further than the limit from its place, however fast the drag', () => {
    const sway = swung()
    for (let frame = 0; frame < 30; frame++) {
      pushSway(sway, 400, -300)
      stepSway(sway, FRAME)
      for (let i = 0; i < sway.n; i++) {
        const length = Math.hypot(sway.shown[2 * i] ?? 0, sway.shown[2 * i + 1] ?? 0)
        expect(length).toBeLessThanOrEqual(SWAY_LIMIT + 1e-3)
      }
    }
  })

  it('draws a small offset as it is', () => {
    const sway = swung()
    pushSway(sway, 2, 0)
    stepSway(sway, FRAME)
    const offset = sway.offset[2] ?? 0
    expect(offset).toBeLessThan(0)
    expect(sway.shown[2]).toBeCloseTo(offset, 1)
  })

  it('stays calm with a long frame (a tab that was hidden, a slow machine)', () => {
    const sway = swung()
    pushSway(sway, 200, 200)
    stepSway(sway, 2)
    for (const value of sway.offset) expect(Number.isFinite(value)).toBe(true)
    for (let frame = 0; frame < 5; frame++) stepSway(sway, 0.5)
    for (const value of sway.offset) expect(Math.abs(value)).toBeLessThan(200)
  })

  it('lets go of a note held by the pointer, and stops everything at once', () => {
    const sway = swung()
    pushSway(sway, 40, 0)
    stepSway(sway, FRAME)
    holdSway(sway, 1)
    expect(sway.offset[2]).toBe(0)
    expect(sway.shown[2]).toBe(0)
    pushSway(sway, 40, 0)
    stepSway(sway, FRAME)
    expect(sway.shown[2]).toBe(0)
    stillSway(sway)
    expect(sway.moving).toBe(false)
    expect([...sway.shown].every((value) => value === 0)).toBe(true)
    // A push held over from before stopping is gone too.
    pushSway(sway, 0, 0)
    expect(stepSway(sway, FRAME)).toBe(false)
  })

  it('does nothing when nothing pushed it', () => {
    const sway = swung()
    expect(stepSway(sway, FRAME)).toBe(false)
    expect(sway.moving).toBe(false)
  })
})

describe('the glide after a drag is let go', () => {
  it('measures the pointer’s speed over its last moves', () => {
    const tracker = new PointerVelocity()
    for (let t = 0; t <= 100; t += 10) tracker.add(t, t * 2, -t)
    const velocity = tracker.velocity(100)
    // 2 px and -1 px a millisecond: 2000 and -1000 px a second.
    expect(velocity.x).toBeCloseTo(2000, -1)
    expect(velocity.y).toBeCloseTo(-1000, -1)
  })

  it('has no speed when the pointer stopped before it was let go', () => {
    const tracker = new PointerVelocity()
    for (let t = 0; t <= 100; t += 10) tracker.add(t, t * 2, 0)
    expect(tracker.velocity(220)).toEqual({ x: 0, y: 0 })
    tracker.clear()
    expect(tracker.velocity(0)).toEqual({ x: 0, y: 0 })
  })

  it('slides on and slows down to a stop, about speed × 0.3 s further', () => {
    const glide = startGlide(1000, 0)
    if (glide === null) throw new Error('no glide')
    let travelled = 0
    let last = Infinity
    const out = { x: 0, y: 0 }
    const time = runUntilStill((dt) => {
      const moving = stepGlide(glide, dt, out)
      expect(out.x).toBeLessThanOrEqual(last + 1e-9)
      last = out.x
      travelled += out.x
      return moving
    })
    expect(travelled).toBeGreaterThan(250)
    expect(travelled).toBeLessThan(360)
    expect(time).toBeLessThan(2)
  })

  it('does not slide after a slow release, and caps a fling', () => {
    expect(startGlide(40, 30)).toBeNull()
    const fling = startGlide(50_000, 0)
    expect(fling?.vx).toBeLessThanOrEqual(4000)
  })
})

describe('the camera', () => {
  it('zooms around a point of the screen, within its limits', () => {
    const camera: Camera = { x: 40, y: -20, k: 1.5 }
    const before = worldAt(camera, 300, 200)
    const zoomed = zoomCamera(camera, 2, 300, 200)
    expect(zoomed.k).toBeCloseTo(3)
    const after = worldAt(zoomed, 300, 200)
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
    expect(zoomCamera(camera, 1e6, 0, 0).k).toBe(MAX_ZOOM)
    expect(zoomCamera(camera, 1e-6, 0, 0).k).toBe(MIN_ZOOM)
  })

  it('eases to a zoom without letting the point it zooms around drift', () => {
    const start: Camera = { x: 10, y: 30, k: 1 }
    const target = zoomCamera(start, 3, 250, 120)
    const fixed = worldAt(start, 250, 120)
    const camera = { ...start }
    let previousK = camera.k
    const time = runUntilStill((dt) => {
      const arrived = chaseCamera(camera, target, dt, 0.08)
      const now = worldAt(camera, 250, 120)
      expect(now.x).toBeCloseTo(fixed.x, 6)
      expect(now.y).toBeCloseTo(fixed.y, 6)
      expect(camera.k).toBeGreaterThanOrEqual(previousK)
      previousK = camera.k
      return !arrived
    })
    expect(camera).toEqual(target)
    expect(time).toBeGreaterThan(0.15)
    expect(time).toBeLessThan(0.7)
  })

  it('eases a pan and a fit (pan and zoom together) all the way to the target', () => {
    for (const target of [
      { x: 400, y: -250, k: 1 },
      { x: -120, y: 80, k: 0.4 },
    ]) {
      const camera: Camera = { x: 0, y: 0, k: 1 }
      runUntilStill((dt) => !chaseCamera(camera, target, dt, 0.1))
      expect(camera).toEqual(target)
    }
  })

  it('moves as far in one long frame as in two short ones', () => {
    const target: Camera = { x: 300, y: 0, k: 2 }
    const once: Camera = { x: 0, y: 0, k: 1 }
    const twice: Camera = { x: 0, y: 0, k: 1 }
    chaseCamera(once, target, 0.04, 0.1)
    chaseCamera(twice, target, 0.02, 0.1)
    chaseCamera(twice, target, 0.02, 0.1)
    expect(once.k).toBeCloseTo(twice.k, 6)
    expect(once.x).toBeCloseTo(twice.x, 4)
  })
})

describe('the transitions', () => {
  it('follows a target with an ease-out curve and lands on it', () => {
    let value = 0
    const steps: number[] = []
    const time = runUntilStill((dt) => {
      const next = follow(value, 1, dt, 0.055)
      steps.push(next - value)
      value = next
      return value !== 1
    })
    expect(value).toBe(1)
    // Quick to answer, gentle to land: most of the way in the first frames.
    expect(steps[0]).toBeGreaterThan(steps.at(-2) ?? 1)
    expect(time).toBeGreaterThan(0.12)
    expect(time).toBeLessThan(0.3)
    expect(follow(0.3, 0, FRAME, 0)).toBe(0)
  })

  it('pops a growing note past its size and settles on it, in a few hundred ms', () => {
    const spring = { value: 0, velocity: 0 }
    let peak = 0
    let peakAt = 0
    let time = 0
    const settled = runUntilStill((dt) => {
      const still = stepSpring(spring, GROW, 24, 0.55, dt)
      time += dt
      if (spring.value > peak) {
        peak = spring.value
        peakAt = time
      }
      return !still
    })
    expect(peak).toBeGreaterThan(GROW * 1.05)
    expect(peak).toBeLessThan(GROW * 1.25)
    expect(peakAt).toBeGreaterThan(0.1)
    expect(peakAt).toBeLessThan(0.2)
    expect(settled).toBeLessThan(0.6)
    expect(spring).toEqual({ value: GROW, velocity: 0 })
  })

  it('lights a note and dims the one before at the same time, then forgets it', () => {
    const lights: Light[] = []
    lightUp(lights, 3)
    stepLights(lights, 0.3, true)
    expect(lights).toHaveLength(1)
    expect(lights[0]?.amount).toBe(1)
    lightUp(lights, 7)
    stepLights(lights, 0.05, true)
    const before = lights.find((light) => light.node === 3)
    const now = lights.find((light) => light.node === 7)
    expect(before?.amount).toBeGreaterThan(0)
    expect(before?.amount).toBeLessThan(1)
    expect(now?.amount).toBeGreaterThan(0)
    expect(now?.amount).toBeLessThan(1)
    runUntilStill((dt) => stepLights(lights, dt, true))
    expect(lights.map((light) => light.node)).toEqual([7])
    expect(lights[0]?.amount).toBe(1)
    expect(lights[0]?.grow.value).toBe(GROW)
    // Back to a note that is still fading: it comes back up, it is not lit twice.
    lightUp(lights, -1)
    stepLights(lights, 0.05, true)
    lightUp(lights, 7)
    expect(lights.filter((light) => light.node === 7)).toHaveLength(1)
    runUntilStill((dt) => stepLights(lights, dt, true))
    expect(lights[0]?.amount).toBe(1)
  })

  it('changes at once, without growing, when motion is reduced', () => {
    const lights: Light[] = []
    lightUp(lights, 2)
    expect(stepLights(lights, FRAME, false)).toBe(false)
    expect(lights[0]?.amount).toBe(1)
    expect(lights[0]?.grow.value).toBe(0)
    lightUp(lights, -1)
    expect(stepLights(lights, FRAME, false)).toBe(false)
    expect(lights).toHaveLength(0)
  })

  it('lands every light where it was going at once (the tab hidden)', () => {
    const lights: Light[] = []
    lightUp(lights, 1)
    stepLights(lights, 0.03, true)
    lightUp(lights, 2)
    stepLights(lights, 0.01, true)
    settleLights(lights, true)
    expect(lights).toHaveLength(1)
    expect(lights[0]).toEqual({ node: 2, amount: 1, on: true, grow: { value: GROW, velocity: 0 } })
    settleLights(lights, false)
    expect(lights[0]?.grow.value).toBe(0)
    expect(stepLights(lights, FRAME, true)).toBe(true)
  })

  it('keeps only a few notes fading when the pointer sweeps across many', () => {
    const lights: Light[] = []
    for (let node = 0; node < 20; node++) {
      lightUp(lights, node)
      stepLights(lights, 0.004, true)
    }
    expect(lights.length).toBeLessThanOrEqual(MAX_LIGHTS)
    expect(lights.at(-1)?.node).toBe(19)
    expect(lights.at(-1)?.on).toBe(true)
  })
})

describe('colours in between', () => {
  it('mixes two colours as an opaque one', () => {
    expect(mixRgb([0, 0, 0], [255, 255, 255], 0)).toBe('rgb(0, 0, 0)')
    expect(mixRgb([0, 0, 0], [255, 255, 255], 1)).toBe('rgb(255, 255, 255)')
    expect(mixRgb([10, 100, 200], [30, 0, 0], 0.5)).toBe('rgb(20, 50, 100)')
  })
})
