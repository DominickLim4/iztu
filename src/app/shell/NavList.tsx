import { ChevronDown } from 'lucide-react'
import { createElement, useId, useRef, type MouseEvent, type ReactNode } from 'react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  openContextMenuFromKeyboard,
} from '@/ui/ContextMenu'
import { tookFocus } from '@/ui/ContextMenu'
import { useLayoutShift } from '@/ui/motion'
import { useModules } from '@/kernel'
import { routeHref, type Route } from '@/app/router'
import { strings } from '@/app/strings'
import {
  areaIcon,
  areaLabel,
  areaOf,
  areaRoute,
  countedName,
  isHideable,
  navGroups,
  shownCount,
  type AreaActions,
  type AreaId,
  type NavGroup,
} from './nav-model'
import type { NavCounts } from './nav-counts'

export type { NavCounts }

export interface NavListProps {
  current: Route
  /** The groups to show, as the person arranged them; the default ones when absent. */
  groups?: readonly NavGroup[]
  /** What a right click on a destination offers (hide it, organize the areas); none without it. */
  areaActions?: AreaActions
  /** Quiet numbers beside the destinations that wait for something today. */
  counts?: NavCounts
  /** Called after a destination is chosen (the phone menu closes itself). */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void
  /** Shown between the destinations and the utilities at the bottom (the file tree). */
  between?: ReactNode
  /**
   * The way in outside the groups a module may have (Perfil's chip), at the bottom before
   * Configurações; nothing when it renders nothing.
   */
  entry?: ReactNode
  /** The groups shown by their title alone (their ids). */
  folded?: ReadonlySet<string>
  /** Folds or unfolds a group by its title; without it, the titles are plain labels. */
  onFold?: (id: string, folded: boolean) => void
  /** Configurações at the foot (the phone's menu); the sidebar has its gear in the top bar. */
  withSettings?: boolean
}

const NONE: ReadonlySet<string> = new Set()

/**
 * A group's title. With `onFold` it is a button that folds the group to it: while folded it stands
 * for the group's areas, with the sum of their counts (said area by area) and lit, without
 * opening, when the area on screen is among them.
 */
function GroupTitle({
  id,
  group,
  listId,
  folded,
  onFold,
  current,
  counts,
}: {
  id: string
  group: NavGroup
  listId: string
  folded: boolean
  onFold: NavListProps['onFold']
  current: Route
  counts: NavCounts
}) {
  if (onFold === undefined) {
    return (
      <p id={id} className="app-nav-group-label" data-motion-key={`group:${group.id}`}>
        {group.label}
      </p>
    )
  }
  let sum = 0
  const counted: string[] = []
  let here: string | null = null
  if (folded) {
    const area = areaOf(current)
    for (const name of group.items) {
      const count = shownCount(counts[name])
      const spoken = count === null ? null : countedName(name, count)
      if (count !== null && spoken !== null) {
        sum += count
        counted.push(spoken)
      }
      if (name === area) here = areaLabel(name)
    }
  }
  const note = folded ? strings.nav.folded(counted, here) : ''
  return (
    <p id={id} className="app-nav-group-label" data-motion-key={`group:${group.id}`}>
      <button
        type="button"
        className="app-nav-group-toggle"
        aria-expanded={!folded}
        aria-controls={listId}
        data-holds-current={here === null ? undefined : ''}
        onClick={() => {
          onFold(group.id, !folded)
        }}
      >
        {/* With a note the name is one phrase ("Hoje, Tarefas, 3 tarefas para hoje"): composed
            from the label's span and the note's, a browser puts a space before the comma. */}
        <span className="app-nav-group-name" aria-hidden={note === '' ? undefined : true}>
          {group.label}
        </span>
        <ChevronDown className="app-nav-group-chevron" aria-hidden="true" />
        {sum > 0 ? (
          <span className="app-nav-count" aria-hidden="true">
            {sum.toLocaleString('pt-BR')}
          </span>
        ) : null}
        {note === '' ? null : (
          <span className="ui-visually-hidden">{`${group.label}, ${note}`}</span>
        )}
      </button>
    </p>
  )
}

/**
 * A destination with its right-click menu (also Shift+F10 or the menu key on it): "Ocultar <área>"
 * where the area may hide, and "Organizar áreas…". Hiding takes the row away: the keyboard moves
 * to the next destination (or the one before).
 */
function AreaMenu({
  name,
  actions,
  children,
}: {
  name: AreaId
  actions: AreaActions
  children: ReactNode
}) {
  const row = useRef<HTMLLIElement>(null)
  const neighbour = useRef<HTMLElement | null>(null)
  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (!open) return
        // Not into a folded group, whose areas cannot take the keyboard.
        const links = [
          ...(row.current
            ?.closest('.app-nav-groups')
            ?.querySelectorAll<HTMLElement>('.app-nav-item') ?? []),
        ].filter((link) => link.closest('[hidden]') === null)
        const at = links.findIndex((link) => row.current?.contains(link) === true)
        neighbour.current = links[at + 1] ?? links[at - 1] ?? null
      }}
    >
      <ContextMenuTrigger asChild>
        <li ref={row}>{children}</li>
      </ContextMenuTrigger>
      <ContextMenuContent
        label={areaLabel(name)}
        onCloseAutoFocus={(event) => {
          // What an action gave the keyboard to (the section "Organizar áreas…" opens) keeps it.
          if (tookFocus()) {
            event.preventDefault()
            return
          }
          if (row.current?.isConnected === true) return
          event.preventDefault()
          neighbour.current?.focus()
        }}
      >
        {name !== 'settings' && isHideable(name) ? (
          <ContextMenuItem
            onSelect={() => {
              actions.hide(name)
            }}
          >
            {strings.nav.hide(areaLabel(name))}
          </ContextMenuItem>
        ) : null}
        <ContextMenuItem onSelect={actions.organize}>{strings.nav.organize}</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

function NavItem({
  name,
  current,
  count,
  onNavigate,
  areaActions,
}: {
  name: AreaId
  current: Route
  count: number | null
  onNavigate: NavListProps['onNavigate']
  areaActions: AreaActions | undefined
}) {
  const label = areaLabel(name)
  const spokenName = count === null ? null : countedName(name, count)
  const counted = count === null || spokenName === null ? null : { count, name: spokenName }
  const link = (
    <a
      href={routeHref(areaRoute(name))}
      className="app-nav-item"
      data-area={name}
      data-motion-key={name}
      draggable={false}
      aria-current={areaOf(current) === name ? 'page' : undefined}
      onClick={onNavigate}
      onKeyDown={areaActions === undefined ? undefined : openContextMenuFromKeyboard}
    >
      {createElement(areaIcon(name), { 'aria-hidden': 'true' })}
      {/* With a count the name is one phrase ("Revisão, 2 revisões para hoje"): composed from
            the label and the number's own spans, a browser puts a space before the comma. */}
      <span className="app-nav-label" aria-hidden={counted === null ? undefined : true}>
        {label}
      </span>
      {counted === null ? null : (
        <>
          <span className="app-nav-count" aria-hidden="true">
            {counted.count.toLocaleString('pt-BR')}
          </span>
          <span className="ui-visually-hidden">{counted.name}</span>
        </>
      )}
    </a>
  )
  return areaActions === undefined ? (
    <li>{link}</li>
  ) : (
    <AreaMenu name={name} actions={areaActions}>
      {link}
    </AreaMenu>
  )
}

/**
 * The destinations in labelled groups (Hoje, Biblioteca, Prática), then what goes between (the
 * file tree), and a module's way in outside the groups (and Configurações) apart at the bottom.
 */
export function NavList({
  current,
  groups: arranged,
  areaActions,
  counts = {},
  onNavigate,
  between,
  entry,
  folded = NONE,
  onFold,
  withSettings = true,
}: NavListProps) {
  // The default groups follow the modules in use.
  useModules()
  const groups = arranged ?? navGroups()
  const id = useId()
  const destinations = useRef<HTMLDivElement>(null)
  // Areas that change places (moved, shown again) slide there; a group that comes back fades in.
  useLayoutShift(
    destinations,
    groups.flatMap((group) => [`group:${group.id}`, ...group.items]),
  )
  return (
    <div className="app-nav-groups">
      <div className="app-nav-destinations" ref={destinations}>
        {groups.map((group) => (
          <div
            key={group.id}
            className="app-nav-group"
            data-group={group.id}
            data-folded={onFold !== undefined && folded.has(group.id) ? '' : undefined}
          >
            <GroupTitle
              id={`${id}-${group.id}`}
              group={group}
              listId={`${id}-${group.id}-list`}
              folded={onFold !== undefined && folded.has(group.id)}
              onFold={onFold}
              current={current}
              counts={counts}
            />
            <ul
              id={`${id}-${group.id}-list`}
              className="app-nav-list"
              aria-labelledby={`${id}-${group.id}`}
              hidden={onFold !== undefined && folded.has(group.id)}
            >
              {group.items.map((name) => (
                <NavItem
                  key={name}
                  name={name}
                  current={current}
                  count={shownCount(counts[name])}
                  onNavigate={onNavigate}
                  areaActions={areaActions}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
      {between}
      {entry === undefined && !withSettings ? null : (
        <ul className="app-nav-list app-nav-utilities">
          {entry === undefined ? null : <li>{entry}</li>}
          {withSettings ? (
            <NavItem
              name="settings"
              current={current}
              count={null}
              onNavigate={onNavigate}
              areaActions={areaActions}
            />
          ) : null}
        </ul>
      )}
    </div>
  )
}

/** The name of the area a route belongs to, for the phone's top bar and the panes' titles. */
export function routeLabel(route: Route): string {
  return areaLabel(areaOf(route))
}
