import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS, VaultPath } from '@/platform/types'
import { writeNoteTitle } from '@/vault/note-title'
import { createIndex, whenIdle, type IndexOptions } from './core'
import { createMemoryIndexCache } from './memory-cache'
import { INDEX_VERSION, analyzeNote, parseRecord } from './record'
import type { IndexCache, VaultIndexHandle } from './types'

// A plain note's own title (`title:`, written when its file name cannot hold the title) is the
// title the index gives everywhere: notes(), noteList(), note(), search hits, backlinks. A note
// with a `type`, or a module's file, keeps its file name (its module shows its title). Links still
// point by file name, as in Obsidian.

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const fast: IndexOptions = {
  settleMs: 0,
  maxSettleMs: 0,
  saveDelayMs: 0,
  retryDelayMs: 5,
  progressIntervalMs: 0,
}
const STAT = { size: 10, mtime: 1 }

const open: VaultIndexHandle[] = []
afterEach(() => {
  for (const index of open.splice(0)) index.dispose()
})

async function vault(contents: Record<VaultPath, string>): Promise<VaultFS> {
  const fs = createMemoryVaultFS()
  for (const [path, content] of Object.entries(contents)) await fs.write(path, content)
  return fs
}

async function start(fs: VaultFS, cache: IndexCache = createMemoryIndexCache()) {
  const index = createIndex(fs, VAULT_ID, cache, fast)
  open.push(index)
  await whenIdle(index)
  return index
}

describe('own titles of notes in the index', () => {
  it('bumped the cache version for the new record field', () => {
    expect(INDEX_VERSION).toBeGreaterThanOrEqual(19)
  })

  it('takes the title of a plain note only', () => {
    expect(analyzeNote('---\ntitle: "Aula #1"\n---\n', STAT).title).toBe('Aula #1')
    expect(analyzeNote('---\ntitle: "Aula #1"\ntype: lesson\n---\n', STAT)).not.toHaveProperty(
      'title',
    )
    expect(analyzeNote('---\ntitle: Trilha\n---\n', STAT, { track: true })).not.toHaveProperty(
      'title',
    )
    expect(analyzeNote('Sem cabeçalho\n', STAT)).not.toHaveProperty('title')
  })

  it('keeps the title through the cache', () => {
    const record = analyzeNote('---\ntitle: "Hora: 10"\n---\nTexto\n', STAT)
    expect(parseRecord(JSON.parse(JSON.stringify(record)))?.title).toBe('Hora: 10')
    expect(parseRecord({ ...record, title: '' })).toBeNull()
  })

  it('names the note by its title in every answer, and links by its file name', async () => {
    const fs = await vault({
      'notes/Aula 1.md': '---\ntitle: "Aula #1"\n---\nPilhas e filas.\n',
      'notes/Ligada.md': 'Veja [[Aula 1]] e depois.\n',
      'notes/Grafos.md': 'Grafos e filas.\n',
    })
    const index = await start(fs)
    expect((await index.note('notes/Aula 1.md'))?.title).toBe('Aula #1')
    expect((await index.notes()).find((note) => note.path === 'notes/Aula 1.md')?.title).toBe(
      'Aula #1',
    )
    const list = await index.noteList()
    expect(list.find((note) => note.path === 'notes/Aula 1.md')?.title).toBe('Aula #1')
    expect(list.find((note) => note.path === 'notes/Grafos.md')?.title).toBe('Grafos')
    // The search finds the title as typed, '#' and all, and says it.
    const hits = await index.search('aula #1')
    expect(hits[0]?.path).toBe('notes/Aula 1.md')
    expect(hits[0]?.title).toBe('Aula #1')
    // A link points by the file name (Obsidian's rule); the note that links is named by its own.
    expect(await index.resolveLink('Aula 1', 'notes/Ligada.md')).toBe('notes/Aula 1.md')
    expect(await index.resolveLink('Aula #1', 'notes/Ligada.md')).toBeNull()
    const backlinks = await index.backlinks('notes/Aula 1.md')
    expect(backlinks.map((link) => [link.from, link.title])).toEqual([
      ['notes/Ligada.md', 'Ligada'],
    ])
  })

  it('follows the title when it is written and when it is taken away', async () => {
    const fs = await vault({ 'notes/Hora 10.md': '---\nid: x\n---\nTexto\n' })
    const index = await start(fs)
    expect((await index.note('notes/Hora 10.md'))?.title).toBe('Hora 10')
    await writeNoteTitle(fs, 'notes/Hora 10.md', 'Hora: 10')
    await whenIdle(index)
    expect((await index.note('notes/Hora 10.md'))?.title).toBe('Hora: 10')
    expect((await index.search('hora: 10'))[0]?.title).toBe('Hora: 10')
    await writeNoteTitle(fs, 'notes/Hora 10.md', null)
    await whenIdle(index)
    expect((await index.note('notes/Hora 10.md'))?.title).toBe('Hora 10')
  })

  it('keeps a typed note by its file name, as earlier versions did', async () => {
    const fs = await vault({
      'reading/Artigo.md': '---\ntype: reading\ntitle: "Um artigo: longo"\nurl: https://a.b\n---\n',
    })
    const index = await start(fs)
    expect((await index.note('reading/Artigo.md'))?.title).toBe('Artigo')
  })
})
