import { describe, expect, it } from 'vitest'
import type { ActionFailure } from '@/session'
import { folderVaultFailure, vaultFoldersStrings } from './vault-folders-strings'

// Each refusal of the kept folders tells the person something different, and says whether
// anything changed: a folder that was not kept, or the app still on the folder in use.

const refused = (refusal: 'already-kept' | 'active' | 'not-kept' | 'registry-unreadable') =>
  ({ kind: 'vaults', refusal, folder: null }) as const satisfies ActionFailure
const storage = (code: 'not-found' | 'unavailable' | 'io') =>
  ({ kind: 'storage', code }) as const satisfies ActionFailure

describe('why a change of the kept folders failed', () => {
  it('tells apart the folder kept already, the folder in use and another copy of its vault', () => {
    const sameKept = folderVaultFailure(refused('already-kept'), 'keep', 'Drive', {
      label: 'Drive',
      open: false,
      same: true,
    })
    const sameOpen = folderVaultFailure(refused('already-kept'), 'keep', 'Atual', {
      label: 'Atual',
      open: true,
      same: true,
    })
    const copy = folderVaultFailure(refused('already-kept'), 'keep', 'Cópia', {
      label: 'Faculdade',
      open: true,
      same: false,
    })

    expect(sameKept).toMatch(/“Drive” já está na lista/u)
    expect(sameOpen).toMatch(/já é a pasta em uso/u)
    expect(copy).toMatch(/“Faculdade”.*cópias do mesmo cofre/u)
    for (const message of [sameKept, sameOpen, copy]) expect(message).toMatch(/Nada foi guardado/u)
  })

  it('says a folder that is not there may be in a Drive that is not running', () => {
    expect(folderVaultFailure(storage('not-found'), 'keep', 'Drive')).toMatch(
      /“Drive” não foi encontrada.*Google Drive.*Nada foi guardado/u,
    )
    expect(folderVaultFailure(storage('not-found'), 'open', 'Drive')).toMatch(
      /Google Drive.*continua na pasta em uso/u,
    )
  })

  it('says a kept folder without a vault now cannot be opened, and nothing moved', () => {
    expect(folderVaultFailure(storage('unavailable'), 'open', 'Drive')).toMatch(
      /“Drive” não tem mais os dados.*continua na pasta em uso/u,
    )
  })

  it('says the list does not read well, whatever was tried', () => {
    for (const change of ['keep', 'open', 'forget'] as const) {
      expect(folderVaultFailure(refused('registry-unreadable'), change, 'Drive')).toBe(
        vaultFoldersStrings.unreadable,
      )
    }
  })

  it('names a folder with other files, and keeps the folder in use off the forgettable', () => {
    expect(
      folderVaultFailure({ kind: 'folder', problem: 'not-empty' }, 'keep', 'Documentos'),
    ).toMatch(/“Documentos” já tem outros arquivos/u)
    expect(folderVaultFailure(refused('active'), 'forget', 'Atual')).toMatch(/Abra outra pasta/u)
  })

  it('never leaves an unknown failure without words', () => {
    const message = folderVaultFailure({ kind: 'unexpected', detail: 'x' }, 'open', 'Drive')
    expect(message).toBe(vaultFoldersStrings.unexpected)
  })
})
