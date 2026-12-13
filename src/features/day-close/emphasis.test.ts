import { describe, expect, it } from 'vitest'
import { closeDayEmphasis } from './emphasis'

describe('closeDayEmphasis', () => {
  it('stands out from 18 h, local time, until the day ends', () => {
    expect(closeDayEmphasis(new Date(2026, 11, 6, 17, 59))).toBe(false)
    expect(closeDayEmphasis(new Date(2026, 11, 6, 18, 0))).toBe(true)
    expect(closeDayEmphasis(new Date(2026, 11, 6, 23, 59))).toBe(true)
    expect(closeDayEmphasis(new Date(2026, 11, 7, 0, 30))).toBe(false)
  })
})
