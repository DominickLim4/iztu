import { describe, expect, it } from 'vitest'
import { fitFontSize, largestFontFor } from './fit'

// The letter of a sticky note shrinks to fit: the largest whole size at which the text fits the
// note, never under the floor; short text in a big note is big.

describe('the size of the letter that fits', () => {
  it('is the largest size that fits, asking as few sizes as it can', () => {
    const asked: number[] = []
    const size = fitFontSize(
      (px) => {
        asked.push(px)
        return px <= 17
      },
      12,
      40,
    )
    expect(size).toBe(17)
    expect(asked.length).toBeLessThanOrEqual(7)
  })

  it('asks once when the largest fits', () => {
    const asked: number[] = []
    expect(fitFontSize((px) => (asked.push(px), true), 12, 32)).toBe(32)
    expect(asked).toEqual([32])
  })

  it('stays at the floor when even the floor does not fit', () => {
    expect(fitFontSize(() => false, 12, 32)).toBe(12)
  })

  it('lets a bigger note take bigger letters, within the scale', () => {
    expect(largestFontFor(160, 160)).toBeLessThan(largestFontFor(300, 300))
    expect(largestFontFor(40, 40)).toBe(12)
    expect(largestFontFor(2000, 2000)).toBe(48)
  })
})
