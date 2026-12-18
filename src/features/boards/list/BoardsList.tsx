import { PanelRight, Plus, Search, StickyNotes } from 'lucide-react'
import { useId, useMemo, type Ref } from 'react'
import type { VaultPath } from '@/platform/types'
import { Button, EmptyState, Spinner, withModifier } from '@/ui'
import { useEntrance } from '@/ui/motion'
import { boardsStrings } from '@/features/boards/strings'
import { changedText, searchBoards, type BoardItem } from './board-list'

const text = boardsStrings.list

/** Search shows from this many boards on, as on the lists of Cursos and Roadmaps. */
const SEARCH_FROM = 4

export type BoardsData =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; boards: readonly BoardItem[] }

export interface BoardsListProps {
  headingRef?: Ref<HTMLHeadingElement>
  data: BoardsData
  onRetry: () => void
  query: string
  onQueryChange: (query: string) => void
  /** A board's address, for its link. */
  hrefOf: (path: VaultPath) => string
  /** Opens a board in this pane, or beside it (the link clicked with Ctrl, ⌘ or Shift). */
  onOpen: (path: VaultPath, beside: boolean) => void
  /** A pane fits beside this one: each row offers "Abrir ao lado". */
  room: boolean
  onCreate: () => void
  /** "Novo quadro" is being made. */
  creating: boolean
  now: Date
}

/**
 * Quadros: every board of the vault, in any folder, the latest changed first, with where it is and
 * when it changed. The one main action makes a new board; a board opens here or beside.
 */
export function BoardsList(props: BoardsListProps) {
  const { headingRef, data, query, onQueryChange, creating, onCreate } = props
  const boards = data.status === 'ready' ? data.boards : null
  const shown = useMemo(() => (boards === null ? [] : searchBoards(boards, query)), [boards, query])
  const entering = useEntrance(boards !== null)
  const searchId = useId()
  const searching = boards !== null && (boards.length >= SEARCH_FROM || query !== '')

  // The header's is the screen's main action; the empty state repeats it, a step quieter.
  const create = (variant?: 'primary') => (
    <Button
      {...(variant === undefined ? {} : { variant, 'data-tour': 'boards-new' })}
      icon={<Plus aria-hidden="true" />}
      busy={creating}
      onClick={onCreate}
    >
      {text.newBoard}
    </Button>
  )

  return (
    <div className="bl">
      <header className="bl-head">
        <div className="bl-heading">
          <h1 ref={headingRef} tabIndex={-1}>
            {text.title}
          </h1>
          {boards === null ? null : <p className="bl-count">{text.count(boards.length)}</p>}
        </div>
        {create('primary')}
      </header>

      {searching ? (
        <div className="bl-tools">
          <div className="bl-search">
            <Search className="bl-search-icon" aria-hidden="true" />
            <label htmlFor={searchId} className="ui-visually-hidden">
              {text.searchLabel}
            </label>
            <input
              id={searchId}
              className="ui-input"
              type="search"
              autoComplete="off"
              spellCheck={false}
              placeholder={text.searchPlaceholder}
              value={query}
              onChange={(event) => {
                onQueryChange(event.currentTarget.value)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && query !== '') {
                  event.preventDefault()
                  event.stopPropagation()
                  onQueryChange('')
                }
              }}
            />
          </div>
          <p className="ui-visually-hidden" role="status">
            {query === '' ? '' : text.found(shown.length)}
          </p>
        </div>
      ) : null}

      <div className="bl-body" data-tour="boards-list">
        {boards === null ? (
          data.status === 'error' ? (
            <div className="bl-state" role="alert">
              <p>{text.loadError}</p>
              <Button size="sm" onClick={props.onRetry}>
                {text.retry}
              </Button>
            </div>
          ) : (
            <p className="bl-state" role="status">
              <Spinner size={14} label={null} />
              {text.loading}
            </p>
          )
        ) : boards.length === 0 ? (
          <EmptyState action={create()}>{text.empty}</EmptyState>
        ) : shown.length === 0 ? (
          <p className="bl-state">{text.noMatch(query.trim())}</p>
        ) : (
          <ul className="bl-rows" data-stagger={entering ? '' : undefined}>
            {shown.map((board) => (
              <Row key={board.path} board={board} {...props} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function Row({ board, hrefOf, onOpen, room, now }: BoardsListProps & { board: BoardItem }) {
  const when = changedText(board.mtime, now)
  return (
    <li className="bl-row">
      <span className="bl-kind" aria-hidden="true">
        <StickyNotes />
      </span>
      <div className="bl-main">
        <a
          className="bl-title"
          href={hrefOf(board.path)}
          onClick={(event) => {
            event.preventDefault()
            onOpen(board.path, withModifier(event))
          }}
        >
          {board.name}
        </a>
        <p className="bl-meta">
          <span className="bl-folder">{board.folder}</span>
          <span className="ui-num" aria-label={text.changedLabel(when)}>
            {when}
          </span>
        </p>
      </div>
      {!room ? null : (
        <Button
          size="sm"
          variant="ghost"
          collapsible
          icon={<PanelRight aria-hidden="true" />}
          aria-label={text.openBesideLabel(board.name)}
          onClick={() => {
            onOpen(board.path, true)
          }}
        >
          {text.openBeside}
        </Button>
      )}
    </li>
  )
}
