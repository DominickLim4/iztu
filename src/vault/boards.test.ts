import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { VaultFsError, type Stat, type VaultFS } from '@/platform/types'
import { BOARD_LIMITS, boardKey, formatBoard, parseBoard, type Board } from './board-format'
import { createBoard, keepBothBoards, readCurrentBoard, saveBoard } from './boards'
import { expectUntouched, files, withHooks } from './testing/fs-helpers'

const OBSIDIAN = readFileSync(new URL('./testing/boards/obsidian.canvas', import.meta.url), 'utf8')
const EMPTY = '{\n\t"nodes":[],\n\t"edges":[]\n}\n'

function read(text: string): Board {
  const result = parseBoard(text)
  if (!result.ok) throw new Error(result.problem)
  return result.board
}

/** `board` with one more sticky note. */
function withNote(board: Board, id: string, text: string): Board {
  return {
    ...board,
    nodes: [
      ...board.nodes,
      { id, type: 'text', text, x: 0, y: 0, width: 200, height: 100, rest: {} },
    ],
  }
}

/** Writes `text` at `path` and returns the stat a reader would have got with it. */
async function put(fs: VaultFS, path: string, text: string): Promise<Stat> {
  return fs.write(path, text)
}

describe('creating a board', () => {
  it('creates an empty board in boards/ under the next free name, never over a file', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('boards/Ideias.canvas', 'não é um quadro meu')
    const first = await createBoard(fs, null, 'Ideias', 'blank')
    const second = await createBoard(fs, null, 'ideias', 'blank')
    expect([first, second]).toEqual(['boards/Ideias 2.canvas', 'boards/ideias 3.canvas'])
    expect((await fs.readText('boards/Ideias.canvas')).text).toBe('não é um quadro meu')
    expect((await fs.readText(first)).text).toBe(EMPTY)
    expect(read(EMPTY)).toEqual({ nodes: [], edges: [], arrows: [], rest: {} })
  })

  it('moves on to the next name when another writer takes the name meanwhile', async () => {
    const base = createMemoryVaultFS()
    let raced = false
    const fs = withHooks(base, {
      beforeWrite: async (path) => {
        if (raced || path !== 'boards/Quadro.canvas') return
        raced = true
        await base.write(path, 'de outra aba')
      },
    })
    expect(await createBoard(fs, null, 'Quadro', 'blank')).toBe('boards/Quadro 2.canvas')
    expect((await base.readText('boards/Quadro.canvas')).text).toBe('de outra aba')
  })

  it('creates in the folder given, with a usable name made from the one typed', async () => {
    const fs = createMemoryVaultFS()
    expect(await createBoard(fs, 'notes/Grafos', 'Mapa', 'blank')).toBe('notes/Grafos/Mapa.canvas')
    expect(await createBoard(fs, null, 'a/b: c?', 'blank')).toBe('boards/a b c.canvas')
    expect(await createBoard(fs, null, '', 'blank')).toBe('boards/Quadro.canvas')
    expect(await createBoard(fs, null, '///', 'blank')).toBe('boards/Quadro 2.canvas')
    await expect(createBoard(fs, '.studydom/x', 'X', 'blank')).rejects.toMatchObject({
      code: 'invalid-path',
    })
  })
})

describe('reading the board on disk', () => {
  it('reads a board without writing anything', async () => {
    const fs = createMemoryVaultFS()
    const stat = await put(fs, 'boards/Grafos.canvas', OBSIDIAN)
    const current = await expectUntouched(fs, () => readCurrentBoard(fs, 'boards/Grafos.canvas'))
    expect(current).toEqual({
      kind: 'board',
      file: { path: 'boards/Grafos.canvas', stat, board: read(OBSIDIAN) },
    })
  })

  it('reports what is not a board, with its stat, without writing anything', async () => {
    const fs = createMemoryVaultFS()
    const stat = await put(fs, 'boards/x.canvas', '{"nodes":')
    expect(await expectUntouched(fs, () => readCurrentBoard(fs, 'boards/x.canvas'))).toEqual({
      kind: 'unreadable',
      path: 'boards/x.canvas',
      stat,
      problem: 'not-json',
    })
  })

  it('reports a file that is not UTF-8 text as not JSON', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('boards/x.canvas', new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]))
    expect(await readCurrentBoard(fs, 'boards/x.canvas')).toMatchObject({
      kind: 'unreadable',
      problem: 'not-json',
    })
  })

  it('does not read a file over the size limit at all', async () => {
    const base = createMemoryVaultFS()
    await base.write('boards/huge.canvas', '{}')
    let reads = 0
    const fs: VaultFS = {
      ...base,
      stat: () => Promise.resolve({ size: BOARD_LIMITS.bytes + 1, mtime: 1 }),
      readText: (path) => {
        reads++
        return base.readText(path)
      },
      readBytes: (path) => {
        reads++
        return base.readBytes(path)
      },
    }
    expect(await readCurrentBoard(fs, 'boards/huge.canvas')).toEqual({
      kind: 'unreadable',
      path: 'boards/huge.canvas',
      stat: { size: BOARD_LIMITS.bytes + 1, mtime: 1 },
      problem: 'too-large',
    })
    expect(reads).toBe(0)
  })

  it('gives null when nothing is there, or a folder is', async () => {
    const fs = createMemoryVaultFS()
    expect(await readCurrentBoard(fs, 'boards/nada.canvas')).toBeNull()
    await fs.write('boards/pasta.canvas/dentro.md', 'x')
    expect(await readCurrentBoard(fs, 'boards/pasta.canvas')).toBeNull()
  })
})

describe('saving a board', () => {
  it('saves over the file only while it is as it was read', async () => {
    const fs = createMemoryVaultFS()
    const path = await createBoard(fs, null, 'Quadro', 'blank')
    const opened = await readCurrentBoard(fs, path)
    if (opened?.kind !== 'board') throw new Error('expected a board')
    const mine = withNote(opened.file.board, 'a', 'meu')
    const saved = await saveBoard(fs, path, mine, opened.file.stat)
    if (saved.status !== 'saved') throw new Error(saved.status)
    expect((await fs.readText(path)).text).toBe(formatBoard(mine))
    expect(saved.file.stat).toEqual(await fs.stat(path))
    expect(boardKey(saved.file.board)).toBe(boardKey(mine))

    // Another device wrote something else since: nothing is written, theirs comes back.
    const theirs = withNote(read(EMPTY), 'b', 'deles')
    await fs.write(path, formatBoard(theirs))
    const before = await files(fs)
    const conflict = await saveBoard(fs, path, withNote(mine, 'c', 'mais'), saved.file.stat)
    expect(await files(fs)).toEqual(before)
    if (conflict.status !== 'conflict' || conflict.current.kind !== 'board') {
      throw new Error('expected a readable conflict')
    }
    expect(boardKey(conflict.current.file.board)).toBe(boardKey(theirs))
    expect(conflict.current.file.stat).toEqual(await fs.stat(path))
  })

  it('counts a change elsewhere to this very board as saved, whatever its layout', async () => {
    const fs = createMemoryVaultFS()
    const path = await createBoard(fs, null, 'Quadro', 'blank')
    const stat = await fs.stat(path)
    if (stat === null) throw new Error('created')
    const mine = withNote(read(EMPTY), 'a', 'igual')
    const relaid = JSON.stringify(JSON.parse(formatBoard(mine)), null, 2)
    await fs.write(path, relaid)
    const result = await saveBoard(fs, path, mine, stat)
    expect(result.status).toBe('saved')
    expect((await fs.readText(path)).text).toBe(relaid)
  })

  it('reports an unreadable change and a missing file without writing', async () => {
    const fs = createMemoryVaultFS()
    const path = await createBoard(fs, null, 'Quadro', 'blank')
    const stat = await fs.stat(path)
    if (stat === null) throw new Error('created')
    const mine = withNote(read(EMPTY), 'a', 'meu')

    await fs.write(path, 'não é json')
    expect(await saveBoard(fs, path, mine, stat)).toMatchObject({
      status: 'conflict',
      current: { kind: 'unreadable', problem: 'not-json' },
    })
    expect((await fs.readText(path)).text).toBe('não é json')

    await fs.remove(path)
    expect((await saveBoard(fs, path, mine, stat)).status).toBe('missing')
    expect(await fs.stat(path)).toBeNull()

    // A folder took its place.
    await fs.write(`${path}/dentro.md`, 'x')
    expect((await saveBoard(fs, path, mine, stat)).status).toBe('missing')
  })

  it('keeps the byte order mark of a board that had one', async () => {
    const fs = createMemoryVaultFS()
    const stat = await put(fs, 'boards/bom.canvas', `\ufeff${OBSIDIAN}`)
    const opened = await readCurrentBoard(fs, 'boards/bom.canvas')
    if (opened?.kind !== 'board') throw new Error('expected a board')
    const saved = await saveBoard(
      fs,
      'boards/bom.canvas',
      withNote(opened.file.board, 'n', 'n'),
      stat,
    )
    expect(saved.status).toBe('saved')
    expect((await fs.readText('boards/bom.canvas')).text.charCodeAt(0)).toBe(0xfeff)
  })
})

describe('errors of the disk', () => {
  it('passes on what is not about the board itself: a disk that fails to read or write', async () => {
    const base = createMemoryVaultFS()
    const path = await createBoard(base, null, 'Quadro', 'blank')
    const stat = await base.stat(path)
    if (stat === null) throw new Error('created')
    const failing = withHooks(base, {
      beforeRead: () => {
        throw new VaultFsError('io', path)
      },
      beforeWrite: () => {
        throw new VaultFsError('quota', path)
      },
    })
    await expect(readCurrentBoard(failing, path)).rejects.toMatchObject({ code: 'io' })
    await expect(saveBoard(failing, path, read(EMPTY), stat)).rejects.toMatchObject({
      code: 'quota',
    })
  })
})

describe('keeping both versions', () => {
  it('writes mine to a dated copy beside the board, numbered if taken', async () => {
    const fs = createMemoryVaultFS()
    const path = await createBoard(fs, 'boards/aula', 'Grafos', 'blank')
    const mine = withNote(read(EMPTY), 'a', 'meu')
    const now = new Date(2026, 11, 1, 9, 5)
    const copy = await keepBothBoards(fs, path, mine, now)
    const again = await keepBothBoards(fs, path, mine, now)
    expect(copy.path).toBe('boards/aula/Grafos (conflito 2026-12-01 0905).canvas')
    expect(again.path).toBe('boards/aula/Grafos (conflito 2026-12-01 0905) 2.canvas')
    expect((await fs.readText(copy.path)).text).toBe(formatBoard(mine))
    expect(copy.stat).toEqual(await fs.stat(copy.path))
    expect(boardKey(copy.board)).toBe(boardKey(mine))
    expect((await fs.readText(path)).text).toBe(EMPTY)
  })
})
