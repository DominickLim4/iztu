import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS, VaultPath } from '@/platform/types'
import { ContributionError, type AreaFinding, type DomainContribution } from '@/vault/contrib'
import { DOMAIN_CONTRIBUTIONS } from '@/vault/contrib/list'
import { HEALTH_KINDS } from '@/vault/health'
import { guideText } from '@/vault/sources-format'
import { createIndex, whenIdle, type IndexOptions } from './core'
import { createMemoryIndexCache } from './memory-cache'
import type { VaultIndexHandle } from './types'

// Saúde dos dados made by the core with the modules' parts (B2): a kind of finding a module
// declares is listed after the core's, in the order of the list of modules; which notes are a
// module's own (and so never loose notes), and whose links its own screen checks, the modules say.

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const fast: IndexOptions = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
}

const open: VaultIndexHandle[] = []
afterEach(() => {
  for (const index of open.splice(0)) index.dispose()
})

async function vault(contents: Record<VaultPath, string>): Promise<VaultFS> {
  const fs = createMemoryVaultFS()
  for (const [path, content] of Object.entries(contents)) await fs.write(path, content)
  return fs
}

async function start(fs: VaultFS, contributions: readonly DomainContribution[]) {
  const index = createIndex(fs, VAULT_ID, createMemoryIndexCache(), { ...fast, contributions })
  open.push(index)
  await whenIdle(index)
  return index
}

/**
 * A module that keeps the notes of ensaios/ (role 'ensaio', their links its own screen's), notes
 * whose frontmatter says `type: rascunho` wherever they are (role 'rascunho'), and reports one
 * finding of its kind 'ensaio-aviso' for each of its notes whose name starts with "Aviso".
 */
const essays: DomainContribution = {
  id: 'ensaios',
  queries: [],
  health: {
    kinds: ['ensaio-aviso'],
    ownsNote: {
      place: (path) => (path.toLowerCase().startsWith('ensaios/') ? 'ensaio' : null),
      record: (record) => (record.tags.includes('rascunho') ? 'rascunho' : null),
    },
    ownLinks: ['ensaio'],
    findings: (view) =>
      [...view.notes().keys()]
        .filter((path) => path.startsWith('ensaios/Aviso'))
        .sort()
        .map((path): AreaFinding => ({ kind: 'ensaio-aviso', path, title: path.slice(8, -3) })),
  },
}

const LOOSE_AND_BROKEN = {
  'notes/Solta.md': 'Ninguém me liga, e [[Sumida]].\n',
  'notes/Vazia.md': '',
}

describe('vault health: the kinds of the modules', () => {
  it('lists a kind a module declares after the core’s, in the order of the list', async () => {
    const other: DomainContribution = {
      id: 'outro',
      queries: [],
      health: {
        kinds: ['outro-b', 'outro-a'],
        findings: () => [
          { kind: 'outro-a', path: 'notes/Solta.md', title: 'A' },
          { kind: 'outro-b', path: 'notes/Solta.md', title: 'B' },
        ],
      },
    }
    const fs = await vault({ ...LOOSE_AND_BROKEN, 'ensaios/Aviso 1.md': 'Texto.\n' })
    const report = await (await start(fs, [essays, other])).health()
    expect(report.groups.map((group) => [group.kind, group.count])).toEqual([
      ['broken-link', 1],
      ['orphan', 1],
      ['empty-file', 1],
      ['ensaio-aviso', 1],
      ['outro-b', 1],
      ['outro-a', 1],
    ])
    expect(report.total).toBe(6)
    expect(report.groups[3]?.findings).toEqual([
      { kind: 'ensaio-aviso', path: 'ensaios/Aviso 1.md', title: 'Aviso 1' },
    ])
  })

  it('has only the five kinds of the core of its own', () => {
    expect([...HEALTH_KINDS]).toEqual([
      'broken-link',
      'orphan',
      'broken-card',
      'duplicate-card',
      'empty-file',
    ])
  })

  it('leaves a kind with no finding out, as the core’s', async () => {
    const fs = await vault({ 'ensaios/Outro.md': 'Texto.\n' })
    expect(await (await start(fs, [essays])).health()).toEqual({ groups: [], total: 0 })
  })

  it('lets a module say which notes are its own: never loose, by place or by what they say', async () => {
    const fs = await vault({
      'ensaios/Solto.md': 'Sem links.\n',
      'notes/Rascunho.md': '---\ntags: [rascunho]\n---\nSem links.\n',
      'notes/Solta.md': 'Sem links.\n',
    })
    const report = await (await start(fs, [essays])).health()
    expect(report.groups).toEqual([
      {
        kind: 'orphan',
        count: 1,
        findings: [{ kind: 'orphan', path: 'notes/Solta.md', title: 'Solta' }],
      },
    ])
    // Without the module, they are plain notes.
    const plain = await (await start(fs, [])).health()
    expect(plain.groups[0]?.findings.map((finding) => 'path' in finding && finding.path)).toEqual([
      'ensaios/Solto.md',
      'notes/Rascunho.md',
      'notes/Solta.md',
    ])
  })

  it('never lists a guide of Fontes as a loose note, with the app’s modules', async () => {
    const guide = (title: string, id: string) =>
      guideText(
        {
          title,
          sections: [
            {
              title: 'Docs',
              links: [{ name: 'Site', url: 'https://example.com/', about: 'A doc.', markers: [] }],
            },
          ],
        },
        { id },
      )
    const fs = await vault({
      'fontes/Python.md': guide('Python', 'a'),
      'fontes/Redes.md': guide('Redes', 'b'),
      'notes/Solta.md': 'Sem links.\n',
      // Not a guide's place (Fontes lists only the files right inside fontes/): a plain note.
      'fontes/sub/Outra.md': 'Sem links.\n',
    })
    const report = await (await start(fs, DOMAIN_CONTRIBUTIONS)).health()
    expect(report.groups).toEqual([
      {
        kind: 'orphan',
        count: 2,
        findings: [
          { kind: 'orphan', path: 'fontes/sub/Outra.md', title: 'Outra' },
          { kind: 'orphan', path: 'notes/Solta.md', title: 'Solta' },
        ],
      },
    ])
  })

  it('asks every module for a place before any of them for what a note says', async () => {
    const claimsAll: DomainContribution = {
      id: 'tudo',
      queries: [],
      health: { ownsNote: { record: () => 'qualquer' }, ownLinks: ['qualquer'] },
    }
    // Listed first, it still loses an essay's note to the place of the essays' module: the links
    // of ensaios/ are not checked (its role), those of a note elsewhere are not either (this one's).
    const fs = await vault({ 'ensaios/A.md': '[[Nada]]\n', 'notes/B.md': '[[Nada]]\n' })
    const both = await (await start(fs, [claimsAll, essays])).health()
    expect(both).toEqual({ groups: [], total: 0 })
    const ownLinksOfEssays: DomainContribution = {
      ...claimsAll,
      health: { ownsNote: { record: () => 'qualquer' } },
    }
    const report = await (await start(fs, [ownLinksOfEssays, essays])).health()
    expect(report.groups.map((group) => [group.kind, group.count])).toEqual([['broken-link', 1]])
    expect(report.groups[0]?.findings[0]).toMatchObject({ path: 'notes/B.md' })
  })

  it('still checks the links of a module’s note whose role does not keep them', async () => {
    const fs = await vault({ 'notes/Rascunho.md': '---\ntags: [rascunho]\n---\n[[Nada]]\n' })
    const report = await (await start(fs, [essays])).health()
    expect(report.groups.map((group) => [group.kind, group.count])).toEqual([['broken-link', 1]])
  })

  it('fails the report when a module hands a finding of a kind it did not declare', async () => {
    const wrong: DomainContribution = {
      id: 'errado',
      queries: [],
      health: {
        kinds: ['errado-a'],
        findings: () => [{ kind: 'errado-b', path: 'notes/A.md', title: 'A' }],
      },
    }
    const index = await start(await vault({ 'notes/A.md': '[[B]]\n' }), [wrong])
    await expect(index.health()).rejects.toThrow(ContributionError)
  })

  it('refuses a module that declares a kind of the core’s, when the index is made', async () => {
    const fs = await vault({})
    const core: DomainContribution = { id: 'nucleo', queries: [], health: { kinds: ['orphan'] } }
    expect(() =>
      createIndex(fs, VAULT_ID, createMemoryIndexCache(), { contributions: [core] }),
    ).toThrow(ContributionError)
  })

  it('has the kinds of the app’s modules after the core’s, as they always were', () => {
    expect(DOMAIN_CONTRIBUTIONS.flatMap((entry) => entry.health?.kinds ?? [])).toEqual([
      'problem',
      'track-item',
      'reading',
    ])
  })
})
