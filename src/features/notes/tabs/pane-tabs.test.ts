import { getSchema, type JSONContent } from '@tiptap/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { TypedNotes } from '@/kernel'
import type { VaultFS, VaultPath } from '@/platform/types'
import { createVault } from '@/vault'
import { parseMarkdown } from '@/features/notes/markdown/codec'
import { noteSchemaExtensions } from '@/features/notes/markdown/extensions'
import type { NoteBuffer } from '@/features/notes/buffer/note-buffer'
import type { NoteTitles } from '@/features/notes/slots'
import { createNotesTabs, type LoadedTabs } from './pane-tabs'
import { createNotesWorkspace, type NotesWorkspace } from '@/features/notes/workspace/workspace'

// The open notes as the shell's tabs: what the shell draws in each pane's strip before and after the
// notes' code comes, and closing through the workspace, which saves first and never drops text.

const schema = getSchema(noteSchemaExtensions())
const now = new Date('2026-12-14T10:00:00.000Z')

function docOf(body: string): JSONContent {
  return schema.nodeFromJSON(parseMarkdown(body)).toJSON() as JSONContent
}

const cleanup: (() => void)[] = []

afterEach(() => {
  for (const run of cleanup.splice(0)) run()
})

const noTypes: TypedNotes = {
  get: (path) => (path === 'courses/py/01.md' ? { type: 'lesson', title: 'Variáveis' } : null),
  version: () => 0,
  subscribe: () => () => undefined,
}

const noTitles: NoteTitles = {
  titleOf: (path) => (path === 'notes/Aula 1.md' ? 'Aula #1' : null),
  revision: () => 0,
  subscribe: () => () => undefined,
}

async function setup(saved: unknown) {
  const platform = createMemoryPlatform()
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('memory platform always has a vault')
  const vault = await createVault(fs, now)
  const vaultId = vault.info.vaultId
  if (saved !== undefined) await platform.local.set(`note-tabs:${vaultId}`, saved)
  let workspace: NotesWorkspace | null = null
  const loads = { count: 0 }
  const load = async (): Promise<LoadedTabs> => {
    loads.count += 1
    if (workspace === null) {
      workspace = createNotesWorkspace({
        vaultId,
        fs,
        local: platform.local,
        recovery: null,
        index: () => null,
        subscribeIndex: () => () => undefined,
        registerPendingWrite: () => () => undefined,
        now: () => now,
      })
      const made = workspace
      cleanup.push(() => {
        made.dispose()
      })
      await workspace.start()
    }
    return { workspace, titles: noTitles }
  }
  const tabs = createNotesTabs({ saved, types: noTypes, load })
  cleanup.push(() => {
    tabs.dispose()
  })
  return { fs, tabs, load, loads }
}

async function bufferOf(workspace: NotesWorkspace, path: VaultPath): Promise<NoteBuffer> {
  return vi.waitFor(() => {
    const entry = workspace.getSnapshot().entries.get(path)
    if (entry?.kind !== 'ready') throw new Error(`not loaded: ${entry?.kind ?? 'none'}`)
    return entry.buffer
  })
}

async function write(fs: VaultFS, files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) await fs.write(path, text)
}

describe('the open notes as the panes’ tabs', () => {
  it('shows the tabs this device kept before the notes’ code comes, pane by pane', async () => {
    const { tabs, loads } = await setup({
      groups: {
        p1: { tabs: ['notes/a.md', '../fora.md', 42, 'courses/py/01.md'], active: 'notes/a.md' },
        p2: { tabs: ['notes/a.md', 'notes/Aula 1.md'], active: null },
      },
      last: 'p1',
    })

    expect(tabs.tabs('p1')).toEqual([
      {
        key: 'notes/a.md',
        title: 'a',
        place: { name: 'note', path: 'notes/a.md' },
        hint: 'notes/a.md',
      },
      {
        key: 'courses/py/01.md',
        title: 'Variáveis',
        place: { name: 'note', path: 'courses/py/01.md' },
        hint: 'courses/py/01.md',
      },
    ])
    // One group per note: the second copy of a.md is dropped, as the workspace drops it. The own
    // title of a plain note is not known before the notes come.
    expect(tabs.tabs('p2').map((tab) => tab.title)).toEqual(['Aula 1'])
    expect(tabs.tabs('p3')).toEqual([])
    // Drawing the tabs loads nothing.
    expect(loads.count).toBe(0)
  })

  it('gives the same list until something changes, so a strip draws only on a change', async () => {
    const { tabs } = await setup({ groups: { p1: { tabs: ['notes/a.md'], active: null } } })

    expect(tabs.tabs('p1')).toBe(tabs.tabs('p1'))
  })

  it('follows the workspace once the notes come: titles, groups and each note’s state', async () => {
    const { fs, tabs, load } = await setup(undefined)
    await write(fs, { 'notes/Aula 1.md': 'Um\n', 'notes/b.md': 'B\n' })
    const { workspace } = await load()
    const heard = vi.fn()
    tabs.subscribe(heard)
    tabs.attach({ workspace, titles: noTitles })

    workspace.openIn('p2', 'notes/Aula 1.md')
    workspace.openIn('p2', 'notes/b.md')
    expect(tabs.tabs('p2').map((tab) => tab.title)).toEqual(['Aula #1', 'b'])
    expect(heard).toHaveBeenCalled()

    const buffer = await bufferOf(workspace, 'notes/b.md')
    heard.mockClear()
    buffer.edit(docOf('B mudada\n'))
    expect(heard).toHaveBeenCalled()
    expect(tabs.tabs('p2').find((tab) => tab.key === 'notes/b.md')?.state).toBe('unsaved')

    await buffer.flush()
    expect(tabs.tabs('p2').find((tab) => tab.key === 'notes/b.md')?.state).toBeUndefined()
  })

  it('closes through the notes, loading them first, and saves before closing', async () => {
    const { fs, tabs, load, loads } = await setup({
      groups: { p1: { tabs: ['notes/a.md', 'notes/b.md'], active: 'notes/a.md' } },
      last: 'p1',
    })
    await write(fs, { 'notes/a.md': 'A\n', 'notes/b.md': 'B\n' })

    expect(await tabs.close('p1', ['notes/b.md'])).toEqual([])
    expect(loads.count).toBeGreaterThan(0)
    expect(tabs.tabs('p1').map((tab) => tab.key)).toEqual(['notes/a.md'])

    const { workspace } = await load()
    workspace.openIn('p1', 'notes/a.md')
    const buffer = await bufferOf(workspace, 'notes/a.md')
    buffer.edit(docOf('A digitada antes de fechar\n'))
    expect(await tabs.close('p1', ['notes/a.md'])).toEqual([])
    expect((await fs.readText('notes/a.md')).text).toBe('A digitada antes de fechar\n')
    expect(tabs.tabs('p1')).toEqual([])
  })

  it('keeps open a tab whose text cannot be saved, and closes it only when discarded', async () => {
    const { fs, tabs, load } = await setup(undefined)
    await write(fs, { 'notes/a.md': 'A\n', 'notes/c.md': 'C\n' })
    const { workspace } = await load()
    workspace.openIn('p1', 'notes/a.md')
    workspace.openIn('p1', 'notes/c.md')
    const c = await bufferOf(workspace, 'notes/c.md')
    // Another page changed it while this one edited it: a conflict, nothing is written over it.
    await fs.write('notes/c.md', 'C de outra aba\n')
    c.edit(docOf('C minha, não perca\n'))

    expect(await tabs.close('p1', ['notes/a.md', 'notes/c.md'])).toEqual(['notes/c.md'])
    expect(tabs.tabs('p1').map((tab) => [tab.key, tab.state])).toEqual([['notes/c.md', 'alert']])
    expect((await fs.readText('notes/c.md')).text).toBe('C de outra aba\n')

    await tabs.discard('p1', ['notes/c.md'])
    expect(tabs.tabs('p1')).toEqual([])
  })

  it('moves a tab within its pane and takes one from another pane', async () => {
    const { fs, tabs, load } = await setup(undefined)
    await write(fs, { 'notes/a.md': 'A\n', 'notes/b.md': 'B\n', 'notes/c.md': 'C\n' })
    const { workspace } = await load()
    workspace.openIn('p1', 'notes/a.md')
    workspace.openIn('p1', 'notes/b.md')
    workspace.openIn('p2', 'notes/c.md')
    tabs.attach({ workspace, titles: noTitles })

    tabs.move?.('p1', 'notes/b.md', 0)
    await vi.waitFor(() => {
      expect(tabs.tabs('p1').map((tab) => tab.key)).toEqual(['notes/b.md', 'notes/a.md'])
    })

    await tabs.adopt?.('p1', 'notes/c.md', 1)
    expect(tabs.tabs('p1').map((tab) => tab.key)).toEqual([
      'notes/b.md',
      'notes/c.md',
      'notes/a.md',
    ])
    expect(tabs.tabs('p2')).toEqual([])
  })
})
