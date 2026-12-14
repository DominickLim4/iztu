import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { createNote, readNote, saveNoteBody } from './notes'
import {
  cleanTitle,
  noteOwnTitle,
  titleNeedsKey,
  withNoteTitle,
  writeNoteTitle,
} from './note-title'

// A title a file name cannot hold ('Aula #1', 'O que é?', 'Entrada/saída', 'Hora: 10') is kept in
// the note's frontmatter as `title:`, and only then; the file keeps a safe name.

describe('titleNeedsKey', () => {
  it('is true only when the file name cannot say the title', () => {
    for (const title of ['Aula #1', 'O que é?', 'Entrada/saída', 'Hora: 10', 'C# básico', 'a|b']) {
      expect(titleNeedsKey(title), title).toBe(true)
    }
    for (const title of ['Aula 1', 'Grafos', 'Árvore B', '  Grafos  ', 'Dois  espaços', '']) {
      expect(titleNeedsKey(title), title).toBe(false)
    }
  })

  it('counts a title its file name ends without (dots and spaces at the end) as needing it', () => {
    expect(titleNeedsKey('Etc...')).toBe(true)
    expect(titleNeedsKey('CON')).toBe(true)
  })
})

describe('cleanTitle', () => {
  it('trims, joins runs of spaces and composes accents', () => {
    expect(cleanTitle('  Aula \t #1 ')).toBe('Aula #1')
    expect(cleanTitle('Árvore'.normalize('NFD'))).toBe('Árvore')
  })
})

describe('noteOwnTitle and withNoteTitle', () => {
  it('reads the title written in the frontmatter, quoted or not', () => {
    expect(noteOwnTitle('---\ntitle: "Aula #1"\n---\nTexto\n')).toBe('Aula #1')
    expect(noteOwnTitle("---\ntitle: 'Hora: 10'\n---\n")).toBe('Hora: 10')
    expect(noteOwnTitle('---\ntitle: Grafos\n---\n')).toBe('Grafos')
    expect(noteOwnTitle('---\nid: x\n---\n')).toBeNull()
    expect(noteOwnTitle('Sem cabeçalho')).toBeNull()
    expect(noteOwnTitle('---\ntitle: ""\n---\n')).toBeNull()
  })

  it('writes only the title line, quoting what YAML would read otherwise, and reads it back', () => {
    const text =
      '---\nid: 01ABC\ncreated: 2026-12-01T10:00:00.000Z\nfont-text: newsreader\n---\nCorpo\n'
    for (const title of ['Aula #1', 'O que é?', 'Entrada/saída', 'Hora: 10', '"Aspas"', "D'água"]) {
      const edited = withNoteTitle(text, title)
      expect(edited.ok).toBe(true)
      if (!edited.ok) continue
      expect(noteOwnTitle(edited.text)).toBe(title)
      expect(edited.text.endsWith('---\nCorpo\n')).toBe(true)
      expect(edited.text).toContain(
        'id: 01ABC\ncreated: 2026-12-01T10:00:00.000Z\nfont-text: newsreader\n',
      )
      // Taking it away gives the text back, byte for byte.
      const removed = withNoteTitle(edited.text, null)
      expect(removed).toEqual({ ok: true, text, changed: true })
    }
  })

  it('creates a frontmatter for a note without one, and removes it when it held only the title', () => {
    const edited = withNoteTitle('Corpo\n', 'Aula #1')
    expect(edited).toEqual({ ok: true, text: '---\ntitle: "Aula #1"\n---\nCorpo\n', changed: true })
    if (!edited.ok) return
    expect(withNoteTitle(edited.text, null)).toEqual({ ok: true, text: 'Corpo\n', changed: true })
  })

  it('changes nothing when the note already says that title', () => {
    const text = '---\ntitle: "Aula #1"\n---\n'
    expect(withNoteTitle(text, 'Aula #1')).toEqual({ ok: true, text, changed: false })
    expect(withNoteTitle('---\nid: x\n---\n', null)).toEqual({
      ok: true,
      text: '---\nid: x\n---\n',
      changed: false,
    })
  })
})

describe('createNote with a title its file name cannot hold', () => {
  const now = new Date('2026-12-14T15:30:00.000Z')

  it('keeps the safe file name and writes the title in the frontmatter', async () => {
    const fs = createMemoryVaultFS()
    const cases: [string, string][] = [
      ['Aula #1', 'notes/Aula 1.md'],
      ['O que é?', 'notes/O que é.md'],
      ['Entrada/saída', 'notes/Entrada saída.md'],
      ['Hora: 10', 'notes/Hora 10.md'],
    ]
    for (const [title, path] of cases) {
      const note = await createNote(fs, 'notes', title, now)
      expect(note.path).toBe(path)
      const read = await readNote(fs, note.path)
      expect(noteOwnTitle(read.frontmatterRaw ?? '')).toBe(title)
      expect(read.frontmatterRaw).toMatch(
        /^---\nid: \w+\ncreated: 2026-12-14T15:30:00.000Z\ntitle: /u,
      )
      expect(read.body).toBe('')
    }
  })

  it('writes no title when the file name says it', async () => {
    const fs = createMemoryVaultFS()
    const note = await createNote(fs, 'notes', 'Grafos', now)
    expect(note.frontmatterRaw).not.toContain('title:')
    // A numbered name ('Grafos 2') is the note's name, as before.
    const second = await createNote(fs, 'notes', 'Grafos', now)
    expect(second.path).toBe('notes/Grafos 2.md')
    expect(second.frontmatterRaw).not.toContain('title:')
  })
})

describe('writeNoteTitle', () => {
  it('sets and removes the title of a note on disk, only over the version read', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('n.md', '---\nid: x\n---\nTexto\n')
    const set = await writeNoteTitle(fs, 'n.md', 'Aula #1')
    expect(set).toMatchObject({ status: 'saved', changed: true })
    expect((await fs.readText('n.md')).text).toBe('---\nid: x\ntitle: "Aula #1"\n---\nTexto\n')
    const again = await writeNoteTitle(fs, 'n.md', 'Aula #1')
    expect(again).toMatchObject({ status: 'saved', changed: false })
    const removed = await writeNoteTitle(fs, 'n.md', null)
    expect(removed.status).toBe('saved')
    expect((await fs.readText('n.md')).text).toBe('---\nid: x\n---\nTexto\n')
  })

  it('says missing for a note that is gone, and refused for a frontmatter it cannot edit', async () => {
    const fs = createMemoryVaultFS()
    expect((await writeNoteTitle(fs, 'nada.md', 'X?')).status).toBe('missing')
    await fs.write('dup.md', '---\ntitle: a\ntitle: b\n---\n')
    expect(await writeNoteTitle(fs, 'dup.md', 'X?')).toEqual({
      status: 'refused',
      reason: 'duplicate-key',
    })
    expect((await fs.readText('dup.md')).text).toBe('---\ntitle: a\ntitle: b\n---\n')
  })

  it('refuses a path that is not a note', async () => {
    const fs = createMemoryVaultFS()
    await expect(writeNoteTitle(fs, 'a.png', 'X')).rejects.toThrow(TypeError)
  })
})

describe('a version that does not know the title (v0.30.0 saves the same way)', () => {
  it('keeps the title line byte for byte when the body is saved', async () => {
    const fs = createMemoryVaultFS()
    const note = await createNote(fs, 'notes', 'Aula #1', new Date('2026-12-14T15:30:00.000Z'))
    const saved = await saveNoteBody(fs, note, 'Pilhas.\n')
    expect(saved.status).toBe('saved')
    const read = await readNote(fs, note.path)
    expect(read.frontmatterRaw).toBe(note.frontmatterRaw)
    expect(noteOwnTitle(read.frontmatterRaw ?? '')).toBe('Aula #1')
  })
})
