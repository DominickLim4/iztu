import { afterEach, describe, expect, it } from 'vitest'
import {
  clockTime,
  currentTimeZone,
  formatInstant,
  localDateTime,
  localDayOf,
  longLocalDate,
} from './local-time'

// The zone is set per test: Brasília is UTC−3 all year (no daylight saving since 2019).

const original = process.env['TZ']

afterEach(() => {
  if (original === undefined) delete process.env['TZ']
  else process.env['TZ'] = original
})

const COPY = '2026-12-13T15:17:00.000Z'
const LATE = '2026-12-14T01:30:00.000Z'

describe('local time', () => {
  it('says an instant in the device’s zone: 15:17 UTC is 12:17 in Brasília', () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    expect(currentTimeZone()).toBe('America/Sao_Paulo')
    expect(clockTime(COPY)).toBe('12:17')
    expect(clockTime(new Date(COPY))).toBe('12:17')
    expect(clockTime(Date.parse(COPY))).toBe('12:17')
    expect(longLocalDate(COPY)).toBe('13 de dezembro de 2026')
    expect(localDateTime(COPY)).toBe('13 de dezembro de 2026, 12:17')
  })

  it('keeps the evening on its own day', () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    expect(localDayOf(LATE)).toBe('2026-12-13')
    expect(localDateTime(LATE)).toBe('13 de dezembro de 2026, 22:30')
    expect(formatInstant(LATE, { weekday: 'long', day: 'numeric', month: 'long' })).toBe(
      'domingo, 13 de dezembro',
    )
  })

  it('follows a change of the device’s zone at once, with the same options', () => {
    const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
    process.env['TZ'] = 'UTC'
    expect(formatInstant(COPY, options)).toBe('15:17')
    expect(localDayOf(LATE)).toBe('2026-12-14')
    process.env['TZ'] = 'America/Sao_Paulo'
    expect(formatInstant(COPY, options)).toBe('12:17')
    expect(localDayOf(LATE)).toBe('2026-12-13')
  })
})
