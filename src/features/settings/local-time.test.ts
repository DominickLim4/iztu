import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Times on screen in the device's own time zone, with the zone fixed: Brasília (UTC−3, no daylight
// saving since 2019). A backup made at 12:17 there is 15:17 in UTC.

const original = process.env['TZ']
const BACKUP = new Date('2026-12-13T15:17:00.000Z')

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  if (original === undefined) delete process.env['TZ']
  else process.env['TZ'] = original
})

describe('Configurações › Dados: when the last copy was made', () => {
  it('says the local time in Brasília', async () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    const { formatDateTime } = await import('./format')
    expect(formatDateTime(BACKUP)).toBe('13 de dezembro de 2026, 12:17')
  })

  it('follows the device’s zone as it is now, not as it was when the app opened', async () => {
    // The app opened while the device said UTC (a computer that sets its zone after starting, a
    // trip): the screens still said 15:17 once the device was back in Brasília.
    process.env['TZ'] = 'UTC'
    const { formatDateTime } = await import('./format')
    expect(formatDateTime(BACKUP)).toBe('13 de dezembro de 2026, 15:17')
    process.env['TZ'] = 'America/Sao_Paulo'
    expect(formatDateTime(BACKUP)).toBe('13 de dezembro de 2026, 12:17')
  })
})
