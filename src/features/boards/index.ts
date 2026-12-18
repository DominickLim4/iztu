import type { BoardsVault } from './bridge'
import { boardName } from './places'
import { createBoardsRuntime, type BoardsRuntime } from './runtime'
import { boardsStrings as text } from './strings'

// Quadros' screens and save pipeline, loaded on demand (from ./module and ./bridge). The canvas
// (React Flow) is loaded later still, by the board's screen, only when a board is shown.
export { BoardsRoute } from './route'
export {
  BoardsRuntime,
  createBoardsRuntime,
  type BoardsNotice,
  type BoardsRuntimeOptions,
  type OpenResult,
} from './runtime'
export { BoardScreen, TEST_CHANGE_EVENT } from './screen/BoardScreen'
export { boardsStrings } from './strings'

/** The open vault's boards, saying on the status line what recovery did with each. */
export function startBoards(vault: BoardsVault): BoardsRuntime {
  const runtime = createBoardsRuntime(vault)
  runtime.onNotice((notice) => {
    const name = boardName(notice.path)
    if (notice.kind === 'recovered') vault.announce(text.recovered(name), 'positive')
    else vault.announce(text.recoveryNeedsYou(name), 'negative')
  })
  return runtime
}
