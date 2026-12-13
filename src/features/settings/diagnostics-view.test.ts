import { describe, expect, it } from 'vitest'
import { DIAGNOSTIC_IDS, type DiagnosticResult } from '@/platform/types'
import { readable } from './diagnostics-view'

// What the screen shows of each measure. A browser can leave any fact out (an old engine, a
// measure cut by its deadline): the screen must still say something whole, never "undefined".

const broken = /undefined|NaN|\bnull\b|\[object/

describe('readable', () => {
  it('says something whole for every measure, with or without its facts', () => {
    for (const id of DIAGNOSTIC_IDS) {
      const variants: DiagnosticResult[] = [
        { id, ok: true, value: {}, ms: 0 },
        { id, ok: false, error: 'prazo de 10 ms esgotado', value: {}, ms: 10 },
        {
          id,
          ok: true,
          value: { persisted: null, usage: 'x', state: 7, syncHandle: 'NotFoundError: x' },
          ms: 1,
        },
      ]
      for (const result of variants) {
        const shown = readable(result)
        expect(shown.lines.length).toBeGreaterThan(0)
        for (const text of [...shown.lines, shown.detail ?? '']) expect(text).not.toMatch(broken)
      }
    }
  })

  it('names the failure and keeps the browser error as the detail', () => {
    const shown = readable({
      id: 'storage.persist',
      ok: false,
      error: 'prazo de 10000 ms esgotado',
      value: {},
      ms: 10_000,
    })
    expect(shown.failed).toBe(true)
    expect(shown.detail).toBe('prazo de 10000 ms esgotado')
  })

  it('tells the time of each Argon2id set, and a set the device would not allocate', () => {
    const shown = readable({
      id: 'argon2',
      ok: true,
      value: {
        deviceMemory: 4,
        runs: 3,
        a: 'm=19456 t=2 p=1',
        aFirstMs: 140,
        aMs: 85,
        b: 'm=65536 t=3 p=4',
        bFirstMs: 1_310,
        bMs: 1_204,
        c: 'm=262144 t=2 p=4',
        cError: 'RangeError: WebAssembly.Memory.grow(): Maximum memory size exceeded',
      },
      ms: 9_000,
    })
    expect(shown).toEqual({
      failed: false,
      lines: [
        '19 MiB, 2 passadas, paralelismo 1: 85 ms (a primeira levou 140 ms)',
        '64 MiB, 3 passadas, paralelismo 4: 1.204 ms (a primeira levou 1.310 ms)',
        '256 MiB, 2 passadas, paralelismo 4: o navegador recusou a memória',
        'Memória do aparelho: 4 GB, segundo o navegador',
        'Mediana de 3 medições, depois da primeira',
      ],
      detail: 'c: RangeError: WebAssembly.Memory.grow(): Maximum memory size exceeded',
    })
  })

  it('tells a set cut by its deadline apart from a memory refused', () => {
    const shown = readable({
      id: 'argon2',
      ok: true,
      value: {
        deviceMemory: null,
        a: 'm=19456 t=2 p=1',
        aFirstMs: 140,
        aMs: 85,
        c: 'm=262144 t=2 p=4',
        cFirstMs: 9_000,
        cError: 'prazo de 60000 ms esgotado',
      },
      ms: 70_000,
    })
    expect(shown.lines).toContain('256 MiB, 2 passadas, paralelismo 4: não terminou')
    expect(shown.lines).toContain('Memória do aparelho: o navegador não informa')
    expect(shown.detail).toBe('c: prazo de 60000 ms esgotado')
  })

  it('tells a key made now from a key read back after the app closed', () => {
    const createdAt = '2026-12-12T14:00:00.000Z'
    const made = readable({
      id: 'crypto.key-kept',
      ok: true,
      value: {
        state: 'criada',
        createdAt,
        extractable: false,
        exportRefused: true,
        decrypted: true,
      },
      ms: 5,
    })
    const kept = readable({
      id: 'crypto.key-kept',
      ok: true,
      value: {
        state: 'relida',
        createdAt,
        extractable: false,
        exportRefused: true,
        decrypted: true,
      },
      ms: 5,
    })
    expect(made.lines[0]).toMatch(/^Criada agora/)
    expect(kept.lines[0]).toMatch(/^Relida/)
  })
})
