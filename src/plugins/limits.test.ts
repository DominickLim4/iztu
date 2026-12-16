import { describe, expect, it } from 'vitest'
import { PLUGIN_LIMITS, TokenBucket, utf8Length } from './limits'

describe('TokenBucket', () => {
  it('allows a burst of its capacity, then refuses until time refills it', () => {
    let now = 0
    const bucket = new TokenBucket(100, 20, () => now)
    for (let index = 0; index < 100; index += 1) expect(bucket.take()).toBe(true)
    expect(bucket.take()).toBe(false)
    now += 49
    expect(bucket.take()).toBe(false)
    now += 1
    expect(bucket.take()).toBe(true)
    expect(bucket.take()).toBe(false)
  })

  it('refills at its rate and never beyond its capacity', () => {
    let now = 0
    const bucket = new TokenBucket(100, 20, () => now)
    for (let index = 0; index < 100; index += 1) bucket.take()
    now += 1000
    let taken = 0
    while (bucket.take()) taken += 1
    expect(taken).toBe(20)
    now += 60_000
    taken = 0
    while (bucket.take()) taken += 1
    expect(taken).toBe(100)
  })

  it('is not refilled by a clock that goes back', () => {
    let now = 10_000
    const bucket = new TokenBucket(2, 20, () => now)
    bucket.take()
    bucket.take()
    now = 0
    expect(bucket.take()).toBe(false)
  })
})

describe('the limits of the plan', () => {
  it('are the ones decided for version 1', () => {
    expect(PLUGIN_LIMITS).toMatchObject({
      burst: 100,
      perSecond: 20,
      callDeadlineMs: 10_000,
      maxMessageBytes: 1024 * 1024,
      heartbeatMs: 5000,
      maxTreeNodes: 2000,
      maxTreeBytes: 256 * 1024,
    })
  })
})

describe('utf8Length', () => {
  it('counts bytes, not characters', () => {
    expect(utf8Length('abc')).toBe(3)
    expect(utf8Length('ação')).toBe(6)
    expect(utf8Length('😀')).toBe(4)
  })
})
