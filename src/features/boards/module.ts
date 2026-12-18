import { StickyNotes } from 'lucide-react'
import { defineModule, go, type AnyModule } from '@/kernel'
import { announceBoards, createBoardIn } from './bridge'
import { boardsLabels as text } from './labels'
import { loadBoards } from './load'
import {
  BOARDS_ID,
  BOARDS_SLUG,
  BOARD_FILE_EXTENSION,
  boardName,
  formatBoardsPlace,
  parseBoardsPlace,
  type BoardsLocation,
} from './places'
import { BoardsProvider } from './provider'

// Quadros (boards: `.canvas` files, JSON Canvas as Obsidian writes it, in any folder of the vault)
// as the app sees it before its screens are loaded: where the list and a board live in the address
// bar, its place in Biblioteca, the kind of file it owns, its command and its item in "Novo", and
// the provider that hands it the open vault. The screens come on demand from ./index, and the
// canvas (React Flow) later still, when a board is shown. This file stays light: it never imports
// ./index, the screens, ./strings nor the board format of the vault.
//
// New boards go to boards/, the area's own folder (the notes tree leaves it out, as it does every
// area's folder; the list shows the boards of every folder). Only one pane shows a board (one
// editor for each): `single`. A board's screen draws the pane's header; the list does not.

export { BOARDS_ID, type BoardsLocation } from './places'

async function newBoard(): Promise<void> {
  try {
    go({ name: 'file', path: await createBoardIn(null) })
  } catch {
    announceBoards(text.createFailed, 'negative')
  }
}

export const boardsModule: AnyModule = defineModule<BoardsLocation>({
  id: BOARDS_ID,
  label: text.name,
  route: {
    location: {
      slug: BOARDS_SLUG,
      parse: parseBoardsPlace,
      format: formatBoardsPlace,
      recentKey: () => null,
      startsTour: (location) => location === null,
      title: (location) => (location === null ? null : boardName(location)),
      single: (location) => location !== null,
      fileOf: (location) => location,
    },
    load: () => loadBoards().then((loaded) => ({ Screen: loaded.BoardsRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
    ownsHeader: (location) => location !== null,
  },
  provider: { Provider: BoardsProvider },
  nav: { group: 'library', order: 70, icon: StickyNotes, setup: { text: text.about } },
  folders: ['boards'],
  commands: [
    {
      id: 'nav.boards',
      title: text.goBoards,
      group: 'navigation',
      area: true,
      keywords: text.keywords,
      run: () => {
        go({ name: 'module', module: BOARDS_ID })
      },
    },
    {
      id: 'boards.new',
      title: text.newBoard,
      area: true,
      keywords: text.keywords,
      run: newBoard,
    },
  ],
  create: [{ command: 'boards.new', label: text.kind, section: 0, order: 60, thing: text.thing }],
  tour: {
    steps: [
      { ...text.tour.list, target: 'boards-list' },
      { ...text.tour.create, target: 'boards-new' },
      { ...text.tour.file, target: null },
    ],
  },
  files: [
    {
      extension: BOARD_FILE_EXTENSION,
      label: text.kind,
      icon: StickyNotes,
      open: (path) => path,
      create: { here: text.newHere, failed: text.createFailed, make: createBoardIn },
    },
  ],
})
