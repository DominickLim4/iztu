import { describe, expect, it } from 'vitest'
import {
  PITCH_LIMIT,
  createProjection,
  dragOrbit,
  followAngle,
  frontOrbit,
  projectAll,
  projectPoint,
  sphereOf,
  wrapAngle,
} from './projection'

const still = { yaw: 0, pitch: 0 }

describe('the sphere of a layout', () => {
  it('is centred on the notes, as large as the farthest', () => {
    const xyz = Float32Array.from([10, 0, 0, -10, 0, 0, 0, 30, 0])
    const sphere = sphereOf(xyz, 3)
    expect(sphere.cx).toBeCloseTo(0)
    expect(sphere.cy).toBeCloseTo(10)
    expect(sphere.cz).toBeCloseTo(0)
    expect(sphere.radius).toBeCloseTo(20)
    expect(sphereOf(new Float32Array(), 0).radius).toBeGreaterThan(0)
    expect(sphereOf(Float32Array.from([5, 5, 5]), 1).radius).toBeGreaterThan(0)
  })
})

describe('the projection of the sphere', () => {
  const sphere = { cx: 0, cy: 0, cz: 0, radius: 100 }

  it('puts the middle on the camera, x to the right, y down, the near side larger', () => {
    const front = projectPoint(0, 0, -100, sphere, still)
    const back = projectPoint(0, 0, 100, sphere, still)
    expect(front.px).toBeCloseTo(0)
    expect(front.py).toBeCloseTo(0)
    expect(front.front).toBeCloseTo(1)
    expect(back.front).toBeCloseTo(-1)
    expect(front.scale).toBeGreaterThan(1)
    expect(back.scale).toBeLessThan(1)
    expect(projectPoint(50, 0, 0, sphere, still).px).toBeGreaterThan(0)
    expect(projectPoint(0, 50, 0, sphere, still).py).toBeGreaterThan(0)
  })

  it('projects every note to the screen, with the camera’s zoom and place', () => {
    const xyz = Float32Array.from([0, 0, -100, 50, 0, 0, 0, 0, 100])
    const out = createProjection(3)
    projectAll(xyz, 3, sphere, still, { x: 300, y: 200, k: 2 }, out)
    expect(out.sx[0]).toBeCloseTo(300)
    expect(out.sy[0]).toBeCloseTo(200)
    expect(out.sx[1]).toBeCloseTo(400)
    expect(out.front[0]).toBeCloseTo(1)
    expect(out.front[2]).toBeCloseTo(-1)
    expect(out.scale[0]).toBeGreaterThan(out.scale[2] ?? 0)
  })

  it('turns: a quarter turn of yaw brings the right side to the front', () => {
    const turned = { yaw: Math.PI / 2, pitch: 0 }
    const right = projectPoint(100, 0, 0, sphere, turned)
    expect(right.front).toBeCloseTo(1)
    expect(right.px).toBeCloseTo(0)
  })

  it('finds the turn that brings any note to the front, in the middle', () => {
    for (const [x, y, z] of [
      [80, 10, 30],
      [-40, -60, 50],
      [0, 0, 100],
      [5, 90, -20],
      [-70, 20, -70],
    ] as const) {
      const orbit = frontOrbit(x, y, z)
      expect(Math.abs(orbit.pitch)).toBeLessThanOrEqual(Math.PI / 2)
      const at = projectPoint(x, y, z, sphere, orbit)
      expect(at.px).toBeCloseTo(0, 4)
      expect(at.py).toBeCloseTo(0, 4)
      expect(at.front).toBeGreaterThan(0)
    }
  })
})

describe('turning by hand', () => {
  const sphere = { cx: 0, cy: 0, cz: 0, radius: 100 }

  it('follows the hand: a drag to the right carries the front to the right, down carries it down', () => {
    const right = dragOrbit(still, 40, 0, 100, 1)
    expect(projectPoint(0, 0, -100, sphere, right).px).toBeGreaterThan(0)
    const down = dragOrbit(still, 0, 40, 100, 1)
    expect(projectPoint(0, 0, -100, sphere, down).py).toBeGreaterThan(0)
  })

  it('never tips over the poles', () => {
    expect(dragOrbit(still, 0, 100_000, 100, 1).pitch).toBe(PITCH_LIMIT)
    expect(dragOrbit(still, 0, -100_000, 100, 1).pitch).toBe(-PITCH_LIMIT)
  })
})

describe('angles', () => {
  it('wrap into one turn around zero', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI)
    expect(wrapAngle(-Math.PI / 2)).toBeCloseTo(-Math.PI / 2)
    expect(wrapAngle(5 * Math.PI + 0.5)).toBeCloseTo(-Math.PI + 0.5)
  })

  it('ease the short way round, and land', () => {
    // From just under a turn to just over zero: forward through the turn, not all the way back.
    const near = followAngle(2 * Math.PI - 0.1, 0.1, 0.01, 0.1)
    expect(near).toBeGreaterThan(2 * Math.PI - 0.1)
    let value = 0
    for (let step = 0; step < 200; step++) value = followAngle(value, 1, 1 / 60, 0.1)
    expect(value).toBeCloseTo(1, 9)
  })
})
