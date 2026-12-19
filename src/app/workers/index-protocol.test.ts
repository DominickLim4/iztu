import { describe, expect, it } from 'vitest'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { isVaultFsError, VaultFsError } from '@/platform/types'
import {
  fromWireError,
  requestSchema,
  resultSchemas,
  statusSchema,
  toWireError,
  wireErrorSchema,
} from './index-protocol'

// The worker's answers are checked for shape before the page uses them: an answer the schema does
// not know is refused, and the page acts as if the worker had failed.

describe('the request to open the index', () => {
  const vaultId = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'

  it('names the folder of the vault to open, always, as a vault folder id', () => {
    expect(requestSchema.safeParse({ kind: 'init', vaultId, folder: vaultId }).success).toBe(true)
    for (const folder of [undefined, '', '../current', 'vaults/x', `${vaultId}/..`]) {
      const request = { kind: 'init', vaultId, ...(folder === undefined ? {} : { folder }) }
      expect(requestSchema.safeParse(request).success, String(folder)).toBe(false)
    }
  })
})

describe('the catalog answer', () => {
  it('takes every kind the app’s modules list, and a kind of a module the page does not know', () => {
    const kinds = APP_MODULES.flatMap((module) => Object.keys(module.catalog ?? {}))
    expect(kinds).toHaveLength(6)
    for (const kind of [...kinds, 'sonda-item']) {
      const answer = [{ kind, path: 'x/y.md', title: 'Y', dir: 'x', anything: [1] }]
      expect(resultSchemas.catalog.safeParse(answer).success, kind).toBe(true)
    }
  })

  it('refuses a kind that is no module’s name, and an entry without its path or its title', () => {
    for (const entry of [
      { kind: 'Tempo bom', path: 'x.md', title: 'X' },
      { kind: '', path: 'x.md', title: 'X' },
      { kind: 'problem', title: 'X' },
      { kind: 'problem', path: 'x.md' },
    ]) {
      expect(resultSchemas.catalog.safeParse([entry]).success, JSON.stringify(entry)).toBe(false)
    }
  })
})

describe('errors across the boundary', () => {
  it('keeps every VaultFsError code, read-only included, from the worker to the page', () => {
    for (const code of [
      'not-found',
      'exists',
      'changed',
      'invalid-path',
      'unavailable',
      'quota',
      'io',
      'read-only',
    ] as const) {
      const wire = wireErrorSchema.parse(
        toWireError(new VaultFsError(code, 'courses/turma/course.md')),
      )
      const back = fromWireError(wire)
      expect(isVaultFsError(back, code), code).toBe(true)
      expect(back).toMatchObject({ code, path: 'courses/turma/course.md' })
      const status = { phase: 'error', indexed: 0, total: 0, errorCode: code }
      expect(statusSchema.safeParse(status).success, code).toBe(true)
    }
  })
})
