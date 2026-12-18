import { describe, expect, it } from 'vitest'
import type { TreeEntry } from '@/vault'
import { BOARD_EXTENSION, BOARDS_DIR } from '@/vault/board-format'
import { boardsModule } from '@/features/boards/module'
import { BOARD_FILE_EXTENSION } from '@/features/boards/places'
import { boardItems, changedText, folderLabel, searchBoards } from './board-list'

function file(path: string, mtime: number): TreeEntry {
  return { path, kind: 'file', size: 10, mtime }
}

describe('the list of boards', () => {
  it('lists the .canvas files of every folder, newest change first, and nothing else', () => {
    const items = boardItems([
      file('boards/Brainstorm.canvas', 300),
      { path: 'boards', kind: 'dir', size: 0, mtime: 0 },
      file('notes/Grafos/Mapa.CANVAS', 500),
      file('notes/Grafos.md', 900),
      file('drawings/Fluxo.excalidraw', 800),
      file('Solto.canvas', 100),
      file('.studydom/trash/x/Velho.canvas', 1000),
    ])
    expect(items.map((item) => [item.name, item.folder])).toEqual([
      ['Mapa', 'Minhas notas/Grafos'],
      ['Brainstorm', 'Quadros'],
      ['Solto', 'Pasta principal'],
    ])
  })

  it('finds by name and folder, ignoring accents and case', () => {
    const items = boardItems([
      file('boards/Revisão de árvores.canvas', 3),
      file('notes/Estruturas/Pilha.canvas', 2),
      file('boards/Fila.canvas', 1),
    ])
    expect(searchBoards(items, 'ARVORE').map((item) => item.name)).toEqual(['Revisão de árvores'])
    expect(searchBoards(items, 'estruturas pil').map((item) => item.name)).toEqual(['Pilha'])
    expect(searchBoards(items, '  ')).toHaveLength(3)
    expect(searchBoards(items, 'grafo')).toEqual([])
  })

  it('says a folder by the name the app gives it', () => {
    expect(folderLabel('Quadro.canvas')).toBe('Pasta principal')
    expect(folderLabel('Boards/Quadro.canvas')).toBe('Quadros')
    expect(folderLabel('projetos/2026/Quadro.canvas')).toBe('projetos/2026')
  })

  it('says when a board changed: today and yesterday with the time, else the day', () => {
    const now = new Date(2026, 11, 18, 15, 0)
    expect(changedText(new Date(2026, 11, 18, 9, 5).getTime(), now)).toBe('Hoje, 09:05')
    expect(changedText(new Date(2026, 11, 17, 23, 30).getTime(), now)).toBe('Ontem, 23:30')
    expect(changedText(new Date(2026, 11, 2, 10, 0).getTime(), now)).toMatch(/^2 de dez/)
    expect(changedText(new Date(2025, 6, 9, 10, 0).getTime(), now)).toMatch(/2025/)
  })
})

describe('what the definition repeats of the board format (kept light)', () => {
  it('names the same extension and folder as the vault’s board format', () => {
    expect(BOARD_FILE_EXTENSION).toBe(BOARD_EXTENSION)
    expect(boardsModule.folders).toEqual([BOARDS_DIR])
  })
})
