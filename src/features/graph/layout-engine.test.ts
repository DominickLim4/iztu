import { describe, expect, it } from 'vitest'
import { randomGraph } from './force'
import { createLayoutEngine } from './layout-engine'
import type { LayoutFrame } from './layout-protocol'

/** An engine whose clock moves 1 ms a read and whose `later` waits until `drain`. */
function harness() {
  const frames: LayoutFrame[] = []
  const transfers: Transferable[][] = []
  const waiting: (() => void)[] = []
  let clock = 0
  const engine = createLayoutEngine({
    post: (frame, transfer) => {
      frames.push(frame)
      transfers.push(transfer)
    },
    later: (work) => waiting.push(work),
    now: () => (clock += 1),
  })
  const drain = (limit = 10_000) => {
    for (let i = 0; i < limit && waiting.length > 0; i++) waiting.shift()?.()
  }
  return { engine, frames, transfers, drain }
}

const EDGES = randomGraph(40, 60, 4)
const start = (live: boolean, more: { initial?: Float32Array; alpha?: number } = {}) =>
  ({
    type: 'start',
    run: 1,
    n: 40,
    edges: EDGES,
    initial: more.initial ?? null,
    alpha: more.alpha ?? 1,
    live,
    seed: 1,
  }) as const

describe('the layout engine', () => {
  it('with the physics off, sends only the settled picture, transferred', () => {
    const { engine, frames, transfers, drain } = harness()
    engine.handle(start(false))
    drain()
    expect(frames).toHaveLength(1)
    expect(frames[0]?.done).toBe(true)
    expect(frames[0]?.xyz).toHaveLength(120)
    expect(transfers[0]?.[0]).toBe(frames[0]?.xyz.buffer)
  })

  it('with the physics on, sends the picture as it moves, then the settled one', () => {
    const { engine, frames, drain } = harness()
    engine.handle(start(true))
    drain()
    expect(frames.length).toBeGreaterThan(3)
    expect(frames.slice(0, -1).every((frame) => !frame.done)).toBe(true)
    expect(frames.at(-1)?.done).toBe(true)
  })

  it('draws what was kept as it is, at once, when there is nothing to settle', () => {
    const { engine, frames, drain } = harness()
    const kept = new Float32Array(120).map((_, i) => i * 3)
    engine.handle(start(true, { initial: kept, alpha: 0 }))
    expect(frames).toHaveLength(1)
    expect(frames[0]?.done).toBe(true)
    expect([...(frames[0]?.xyz ?? [])]).toEqual([...kept])
    drain()
    expect(frames).toHaveLength(1)
  })

  it('reheats a settled layout when the physics is turned on', () => {
    const { engine, frames, drain } = harness()
    engine.handle(start(false))
    drain()
    const settled = frames.length
    engine.handle({ type: 'live', live: true })
    drain(3)
    expect(frames.length).toBeGreaterThan(settled)
    expect(frames.at(-1)?.done).toBe(false)
    drain()
    expect(frames.at(-1)?.done).toBe(true)
  })

  it('stops: nothing more is sent', () => {
    const { engine, frames, drain } = harness()
    engine.handle(start(true))
    engine.handle({ type: 'stop' })
    drain()
    expect(frames).toHaveLength(0)
  })
})
