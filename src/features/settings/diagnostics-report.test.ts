import { describe, expect, it } from 'vitest'
import type { DiagnosticResult } from '@/platform/types'
import { diagnosticsReport } from './diagnostics-report'

// The text "Copiar resultado" puts on the clipboard, pasted into a conversation and read there:
// the version and the moment first, then one line per measure in a fixed order, whatever the
// values hold.

const measuredAt = new Date('2026-12-12T14:03:22.500Z')

describe('diagnosticsReport', () => {
  it('puts the version and the date on top, then one line per measure in a fixed order', () => {
    const results: DiagnosticResult[] = [
      { id: 'storage.persist', ok: true, value: { granted: true }, ms: 12 },
      {
        id: 'env',
        ok: true,
        value: {
          userAgent: 'Mozilla/5.0 (Linux; Android 14)',
          dpr: 2.625,
          standalone: false,
          brands: null,
        },
        ms: 1,
      },
      {
        id: 'opfs',
        ok: false,
        error: 'prazo de 20000 ms esgotado',
        value: { writable: true, writeMs: 31 },
        ms: 20_004,
      },
    ]
    expect(diagnosticsReport({ version: '0.29.1', measuredAt, results }).split('\n')).toEqual([
      'study-dom: diagnóstico do aparelho',
      'versão: 0.29.1',
      'data: 2026-12-12T14:03:22.500Z',
      'env: ok 1 ms; userAgent="Mozilla/5.0 (Linux; Android 14)"; dpr=2.625; standalone=false; brands=null',
      'storage.persisted: não medido',
      'storage.persist: ok 12 ms; granted=true',
      'storage.estimate: não medido',
      'opfs: erro 20004 ms; erro="prazo de 20000 ms esgotado"; writable=true; writeMs=31',
      'idb: não medido',
      'crypto.primitives: não medido',
      'crypto.key-kept: não medido',
      'pbkdf2: não medido',
      'argon2: não medido',
      'sw: não medido',
    ])
  })

  it('writes the Argon2id sets as their facts: costs, first call, median or the error', () => {
    const report = diagnosticsReport({
      version: '0.29.1',
      measuredAt,
      results: [
        {
          id: 'argon2',
          ok: true,
          value: {
            deviceMemory: null,
            runs: 3,
            a: 'm=19456 t=2 p=1',
            aFirstMs: 140,
            aMs: 85,
            c: 'm=262144 t=2 p=4',
            cError: 'RangeError: Invalid typed array length: 268436480',
          },
          ms: 9_120,
        },
      ],
    })
    const lines = report.split('\n')
    expect(lines[12]).toBe(
      'argon2: ok 9120 ms; deviceMemory=null; runs=3; a="m=19456 t=2 p=1"; aFirstMs=140; aMs=85; c="m=262144 t=2 p=4"; cError="RangeError: Invalid typed array length: 268436480"',
    )
    expect(lines[11]).toBe('pbkdf2: não medido')
    expect(lines[13]).toBe('sw: não medido')
  })

  it('keeps each measure on one line, whatever its texts hold', () => {
    const report = diagnosticsReport({
      version: '0.29.1',
      measuredAt,
      results: [
        {
          id: 'idb',
          ok: false,
          error: 'UnknownError: linha um\nlinha "dois"',
          value: { note: 'a\r\nb', odd: Number.NaN },
          ms: 3,
        },
      ],
    })
    const line = report.split('\n').find((candidate) => candidate.startsWith('idb:'))
    expect(line).toBe(
      'idb: erro 3 ms; erro="UnknownError: linha um\\nlinha \\"dois\\""; note="a\\r\\nb"; odd=null',
    )
    expect(report.split('\n')).toHaveLength(14)
  })
})
