import { describe, expect, it } from 'vitest'
import { VAULT_NAME_MAX, derivedVaultName, vaultLabels, vaultNameProblem } from './vault-labels'

// Noon UTC: the same day in every time zone the tests run in.
const dec13 = '2026-12-13T12:00:00.000Z'
const dec13Later = '2026-12-13T15:30:00.000Z'
const dec1 = '2026-12-01T12:00:00.000Z'

describe('the labels of the vaults kept', () => {
  it('uses the name given on this device, or the day the vault was created', () => {
    const labels = vaultLabels([
      { id: 'a', name: 'Faculdade', createdAt: dec13 },
      { id: 'b', name: null, createdAt: dec1 },
      { id: 'c', name: null, createdAt: null },
    ])

    expect([...labels.values()]).toEqual([
      'Faculdade',
      'Cofre de 1 de dezembro de 2026',
      'Cofre sem data',
    ])
  })

  it('tells apart vaults made the same day by the hour, and then by a number', () => {
    const labels = vaultLabels([
      { id: 'a', name: null, createdAt: dec13 },
      { id: 'b', name: null, createdAt: dec13Later },
      { id: 'c', name: null, createdAt: dec13Later },
      { id: 'd', name: 'Faculdade', createdAt: dec1 },
      { id: 'e', name: 'Faculdade', createdAt: dec1 },
    ])

    const [a, b, c, d, e] = [...labels.values()]
    expect(a).toMatch(/^Cofre de 13 de dezembro de 2026, \d\d:\d\d$/u)
    expect(b).toMatch(/^Cofre de 13 de dezembro de 2026, \d\d:30$/u)
    expect(c).toBe(`${b ?? ''} (2)`)
    expect([d, e]).toEqual(['Faculdade', 'Faculdade (2)'])
    expect(new Set(labels.values()).size).toBe(5)
  })

  it('on a computer, falls back to the folder’s own name, numbering two folders of one name', () => {
    const labels = vaultLabels([
      { id: '/a/Estudos', name: null, createdAt: dec13, folderName: 'Estudos' },
      { id: '/b/Estudos', name: null, createdAt: dec13, folderName: 'Estudos' },
      { id: '/c/Drive', name: 'Faculdade', createdAt: dec1, folderName: 'Drive' },
      { id: '/d/Sumida', name: null, createdAt: null, folderName: 'Sumida' },
    ])

    expect([...labels.values()]).toEqual(['Estudos', 'Estudos (2)', 'Faculdade', 'Sumida'])
  })

  it('reads a date it cannot parse as no date', () => {
    expect(derivedVaultName('ontem')).toBe('Cofre sem data')
  })
})

describe('a name typed for a vault', () => {
  it('can be empty (the derived name shows) or up to the limit', () => {
    expect(vaultNameProblem('')).toBeNull()
    expect(vaultNameProblem('  Trabalho  ')).toBeNull()
    expect(vaultNameProblem('é'.repeat(VAULT_NAME_MAX))).toBeNull()
  })

  it('is refused past the limit or with a line break', () => {
    expect(vaultNameProblem('a'.repeat(VAULT_NAME_MAX + 1))).toMatch(/até 60/u)
    expect(vaultNameProblem('Trabalho\nnovo')).toMatch(/quebras de linha/u)
  })
})
