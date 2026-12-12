import { describe, expect, it, vi } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { createModuleTrash, moduleTrashTarget } from './module-trash'

// A module moves to the trash only a folder below one of its own top folders: never the top folder
// itself, never anything of another area or of the app, and never by a path that would read as one
// thing when checked and another when used. The path is put in the app's form first; what is
// checked is what is moved.

const OWN = ['sonda'] as const

describe('the folder a module may move to the trash', () => {
  it('is a folder below one of its own, in the app’s form', () => {
    expect(moduleTrashTarget('sonda/Grafos', OWN)).toBe('sonda/Grafos')
    expect(moduleTrashTarget('sonda/Grafos/Aula 1', OWN)).toBe('sonda/Grafos/Aula 1')
    // Put in NFC before anything is compared, and that form is what moves.
    expect(moduleTrashTarget('sonda/Café', OWN)).toBe('sonda/Café')
    // Its own top folder in another case is the same folder to the vault (as its area reads it).
    expect(moduleTrashTarget('Sonda/Grafos', OWN)).toBe('Sonda/Grafos')
    // The Kelvin sign is a K once in NFC: the folder 'kits' itself.
    expect(moduleTrashTarget('Kits/a', ['kits'])).toBe('Kits/a')
  })

  it('is never its own top folder, nor the vault', () => {
    expect(moduleTrashTarget('sonda', OWN)).toBeNull()
    expect(moduleTrashTarget('SONDA', OWN)).toBeNull()
    expect(moduleTrashTarget('', OWN)).toBeNull()
  })

  it('is never a folder of another area or of the app, whatever its case or Unicode form', () => {
    for (const dir of [
      'notes/x',
      'NOTES/x',
      'courses/Grafos',
      'Courses/Grafos',
      'problems/Two Sum',
      // Not its folder: a longer or shorter name that starts the same.
      'sondas/x',
      'sond/x',
      // Looks like its folder, but is another name to the vault (a full-width S stays one in NFC).
      'Ｓonda/x',
      // The app's own data.
      '.studydom',
      '.studydom/trash',
      '.StudyDom/trash',
    ]) {
      expect(moduleTrashTarget(dir, OWN), dir).toBeNull()
    }
  })

  it('is never a path that leaves its folder or that the vault would not read as written', () => {
    for (const dir of [
      'sonda/..',
      'sonda/../notes',
      'sonda/x/../../notes',
      '..',
      'sonda/.',
      './sonda/x',
      '/sonda/x',
      'sonda/x/',
      'sonda//x',
      'sonda\\..\\notes',
      'sonda/x\u0000',
      'sonda/x ',
    ]) {
      expect(moduleTrashTarget(dir, OWN), JSON.stringify(dir)).toBeNull()
    }
  })

  it('is nothing for what keeps no folder (a part of the app outside a module)', () => {
    expect(moduleTrashTarget('sonda/Grafos', [])).toBeNull()
  })
})

function setup(outcome: { ok: true } | { ok: false; reason: string } = { ok: true }) {
  const fs = createMemoryVaultFS()
  const trash = vi.fn<(path: string, label: string) => Promise<typeof outcome>>(() =>
    Promise.resolve(outcome),
  )
  return { fs, trash, moduleTrash: createModuleTrash({ fs, trash }, OWN) }
}

describe('a module’s trash', () => {
  it('moves a folder of its own, found in the vault first, by the path it checked', async () => {
    const { fs, trash, moduleTrash } = setup()
    await fs.write('sonda/Café/a.md', 'A\n')

    expect(await moduleTrash('sonda/Café', 'Café')).toEqual({ ok: true })
    expect(trash).toHaveBeenCalledWith('sonda/Café', 'Café')
  })

  it('refuses before anything moves, and never falls back to a wider folder', async () => {
    const { fs, trash, moduleTrash } = setup()
    await fs.write('sonda/a.md', 'A\n')
    await fs.write('notes/b.md', 'B\n')

    for (const dir of ['sonda', 'notes', 'sonda/../notes', '.studydom', '']) {
      expect(await moduleTrash(dir, 'X'), dir).toEqual({ ok: false, reason: 'failed' })
    }
    expect(trash).not.toHaveBeenCalled()
  })

  it('says not found for a folder that is not there, or a file in its place', async () => {
    const { fs, trash, moduleTrash } = setup()
    await fs.write('sonda/nota.md', 'N\n')

    expect(await moduleTrash('sonda/Grafos', 'Grafos')).toEqual({ ok: false, reason: 'not-found' })
    expect(await moduleTrash('sonda/nota.md', 'Nota')).toEqual({ ok: false, reason: 'not-found' })
    expect(trash).not.toHaveBeenCalled()
  })

  it('passes on why the move did not happen, in the module’s three words', async () => {
    for (const [reason, said] of [
      ['unsaved', 'unsaved'],
      ['not-found', 'not-found'],
      ['io', 'failed'],
      ['invalid-path', 'failed'],
    ] as const) {
      const { fs, moduleTrash } = setup({ ok: false, reason })
      await fs.write('sonda/Grafos/a.md', 'A\n')
      expect(await moduleTrash('sonda/Grafos', 'Grafos')).toEqual({ ok: false, reason: said })
    }
  })
})
