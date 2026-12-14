import { afterEach, describe, expect, it } from 'vitest'
import { shortDate } from './Badges'

const original = process.env['TZ']

afterEach(() => {
  if (original === undefined) delete process.env['TZ']
  else process.env['TZ'] = original
})

describe('Perfil › Conquistas: the day a badge was earned', () => {
  it('is the local day, also late in the evening in Brasília (already the next day in UTC)', () => {
    process.env['TZ'] = 'America/Sao_Paulo'
    // 22:30 on 13 December in Brasília.
    expect(shortDate('2026-12-14T01:30:00.000Z', 2026)).toBe('13 de dezembro')
    expect(shortDate('2026-12-13T15:17:00.000Z', 2026)).toBe('13 de dezembro')
  })
})
