import { ArrowLeft, Check, Columns2, Maximize2, Minimize2, X } from 'lucide-react'
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import type { NoteTitles, TypedNotes } from '@/features/notes'
import { Button, IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/ui'
import { playEntrance } from '@/ui/motion'
import { ModulePaneProvider, type ModulePane } from '@/kernel'
import { ErrorBoundary } from '@/app/ErrorBoundary'
import { useLentPane } from '@/app/module-host'
import { useNotesHost } from '@/app/notes-host'
import {
  moduleOwnsHeader,
  moduleScreen,
  moduleTitle,
  routeHref,
  routeOfPlace,
  type Route,
} from '@/app/router'
import { showPlace } from '@/app/note-line'
import { RouteView } from '@/app/routes'
import { HiddenAreaNotice } from '@/app/shell/HiddenAreaNotice'
import { routeLabel } from '@/app/shell/NavList'
import { strings } from '@/app/strings'
import { BesideNotes } from './BesideNotes'
import { DEFAULT_BESIDE } from './beside-prefs'
import {
  arrangement,
  companionOf,
  companionShown,
  focusPane,
  paneById,
  sameRoute,
  visiblePanes,
  type Companion,
  type Pane,
} from './layout'
import { focusInto, lastFocus } from './focus'
import { usePaneActions } from './pane-actions'
import { usePaneNotes } from './pane-notes'
import { PaneScopeContext, usePaneLayout, usePanes, type PaneScope } from './panes-host'
import { windowPresses } from './press'
import { TabStrip, tabElementId, tabPanelId } from './TabStrip'
import { showsTab, usePaneTabs } from './tabs-host'
import './panes.css'

// The sheet as a workspace: the visible panes in their arrangement, with dividers. Each pane's
// screen is rendered once, into a DOM node of its own that is moved between places (a slot of the
// arrangement, or a hidden parking spot), so changing the arrangement, maximizing or hiding a pane
// never remounts its screen: an editor keeps its focus, cursor and undo history.

/**
 * The title of what a pane shows, for its header, its region label and the pane switcher: a typed
 * note (a problem's statement, a lesson, a post) by its title, as its tab and heading show it.
 */
export function paneTitle(
  route: Route,
  types: TypedNotes | null = null,
  /** Own titles of plain notes ('Aula #1' in 'Aula 1.md'), from the notes when they are loaded. */
  titles: NoteTitles | null = null,
): string {
  if (route.name === 'note' || route.name === 'file') {
    const name = route.path.slice(route.path.lastIndexOf('/') + 1)
    if (route.name === 'note') {
      return (
        types?.get(route.path)?.title ?? titles?.titleOf(route.path) ?? name.replace(/\.md$/i, '')
      )
    }
    return name
  }
  if (route.name === 'trash') return strings.panes.trash
  return moduleTitle(route) ?? routeLabel(route)
}

/** The typed notes' titles, re-rendering whenever they change. */
export function useTypedTitles(): TypedNotes {
  const { types } = useNotesHost()
  useSyncExternalStore(
    (listener) => types.subscribe(listener),
    () => types.version(),
  )
  return types
}

const NO_TITLES_SUBSCRIBE = () => () => undefined
const NO_TITLES_REVISION = () => 0

/** The plain notes' own titles once the notes are loaded, re-rendering when they change. */
export function useOwnTitles(): NoteTitles | null {
  const titles = useNotesHost().loaded?.runtime.links ?? null
  useSyncExternalStore(
    titles === null ? NO_TITLES_SUBSCRIBE : (listener) => titles.subscribe(listener),
    titles === null ? NO_TITLES_REVISION : () => titles.revision(),
  )
  return titles
}

/**
 * The app's screens whose header is the pane's strip of tabs, shown with two panes or more even
 * without a tab: the notes area, as its tabs always had it.
 */
function tabsHead(route: Route): boolean {
  return (
    route.name === 'notes' ||
    route.name === 'note' ||
    route.name === 'trash' ||
    route.name === 'file'
  )
}

export { focusInto }

// ---- focus and scroll across moves ----------------------------------------------------------

interface Kept {
  focus: HTMLElement | null
  scroll: [HTMLElement, number][]
}

/** What a move out of the document would lose: the focused element and scroll positions. */
function keep(node: HTMLElement): Kept {
  const active = document.activeElement
  const focus = active instanceof HTMLElement && node.contains(active) ? active : null
  const scroll: [HTMLElement, number][] = []
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT)
  for (let element = walker.nextNode(); element !== null; element = walker.nextNode()) {
    if (element instanceof HTMLElement && element.scrollTop > 0) {
      scroll.push([element, element.scrollTop])
    }
  }
  return { focus, scroll }
}

/** True while a moved pane gets its keyboard focus back: that is not the person choosing it. */
let restoring = false

function giveBack(kept: Kept | undefined): void {
  if (kept === undefined) return
  for (const [element, top] of kept.scroll) element.scrollTop = top
  const active = document.activeElement
  if (kept.focus !== null && (active === null || active === document.body)) {
    restoring = true
    try {
      kept.focus.focus({ preventScroll: true })
    } finally {
      restoring = false
    }
  }
}

const kept = new WeakMap<HTMLElement, Kept>()

/** A place in the arrangement that holds a pane's node while the pane is shown there. */
function PaneSlot({
  node,
  parking,
}: {
  node: HTMLElement
  parking: RefObject<HTMLElement | null>
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const slot = ref.current
    if (slot === null) return
    const park = parking.current
    slot.appendChild(node)
    giveBack(kept.get(node))
    kept.delete(node)
    return () => {
      if (node.parentElement !== slot) return
      kept.set(node, keep(node))
      park?.appendChild(node)
    }
  }, [node, parking])
  return <div ref={ref} className="app-pane-slot" />
}

// ---- the arrangement ------------------------------------------------------------------------

// The dividers' library is loaded the first time there are two panes (or with the notes area,
// which uses it too), not with the first screen.
const Split = lazy(() => import('./Split'))

function Arrangement({ visible, slot }: { visible: Pane[]; slot: (pane: Pane) => ReactNode }) {
  const [p0, p1, p2, p3] = visible
  if (p0 === undefined) return null
  switch (arrangement(visible.length)) {
    case 'one':
      return slot(p0)
    case 'two':
      if (p1 === undefined) return null
      return <Split groupKey="2" orientation="horizontal" first={slot(p0)} second={slot(p1)} />
    case 'three':
      if (p1 === undefined || p2 === undefined) return null
      return (
        <Split
          groupKey="3"
          orientation="horizontal"
          first={slot(p0)}
          second={
            <Split groupKey="3/right" orientation="vertical" first={slot(p1)} second={slot(p2)} />
          }
        />
      )
    case 'four':
      if (p1 === undefined || p2 === undefined || p3 === undefined) return null
      return (
        <Split
          groupKey="4"
          orientation="horizontal"
          first={
            <Split groupKey="4/left" orientation="vertical" first={slot(p0)} second={slot(p2)} />
          }
          second={
            <Split groupKey="4/right" orientation="vertical" first={slot(p1)} second={slot(p3)} />
          }
        />
      )
  }
}

/**
 * A course and the notes beside it: side by side, the notes' tree on their outer edge, the divider
 * sized as this device last left it. Swapping sides draws it anew (keyed by the side).
 */
function CompanionArrangement({
  companion,
  slot,
  apple,
}: {
  companion: Companion
  slot: (pane: Pane) => ReactNode
  apple: boolean
}) {
  const { beside } = usePanes()
  const { notesSide: side } = companion
  const [share] = useState(() => beside.getSnapshot().share)
  const notes = (
    <BesideNotes
      side={side}
      notesId={companion.notes.id}
      route={companion.notes.route}
      apple={apple}
    >
      {slot(companion.notes)}
    </BesideNotes>
  )
  const course = slot(companion.course)
  const notesFirst = side === 'left'
  return (
    <Split
      key={side}
      groupKey="beside"
      orientation="horizontal"
      first={notesFirst ? notes : course}
      second={notesFirst ? course : notes}
      remember={{
        initial: notesFirst ? [share, 100 - share] : [100 - share, share],
        onChange: (sizes) => {
          const value = notesFirst ? sizes[0] : sizes[1]
          if (value !== undefined) beside.set({ share: Math.round(value) })
        },
        onReset: () => {
          const reset = DEFAULT_BESIDE.share
          beside.set({ share: reset })
          return notesFirst ? [reset, 100 - reset] : [100 - reset, reset]
        },
      }}
    />
  )
}

// ---- one pane -------------------------------------------------------------------------------

/**
 * Which screen a route shows: a module's place, the screen its module says (`screen`: Tarefas'
 * views are one screen; a course is one whatever lesson it shows, so the topics stay and only the
 * text changes).
 */
export function screenOf(route: Route): string {
  return routeHref(moduleScreen(route))
}

interface PaneViewProps {
  pane: Pane
  index: number
  count: number
  focused: boolean
  maximized: boolean
  canMaximize: boolean
  apple: boolean
}

function PaneChrome({
  pane,
  maximized,
  canMaximize,
}: Pick<PaneViewProps, 'pane' | 'maximized' | 'canMaximize'>) {
  const actions = usePaneActions()
  const { capacity } = usePanes()
  const layout = usePaneLayout()
  const companion = companionOf(layout)
  // On a phone the notes of a course show alone: a way back to the lesson.
  const back =
    companion !== null && companion.notes.id === pane.id && !companionShown(layout, capacity)
  return (
    <span className="app-pane-actions">
      {back ? (
        <Button size="sm" variant="ghost" icon={<ArrowLeft />} onClick={actions.backToCourse}>
          {strings.beside.backToCourse}
        </Button>
      ) : null}
      {canMaximize ? (
        <IconButton
          label={maximized ? strings.panes.restore : strings.panes.maximize}
          icon={maximized ? <Minimize2 /> : <Maximize2 />}
          onClick={() => {
            actions.toggleMaximize(pane.id)
          }}
        />
      ) : null}
      <IconButton
        label={strings.panes.close}
        icon={<X />}
        onClick={() => {
          void actions.close(pane.id)
        }}
      />
    </span>
  )
}

function PaneView({ pane, index, count, focused, maximized, canMaximize, apple }: PaneViewProps) {
  const panes = usePanes()
  const actions = usePaneActions()
  const notes = useNotesHost()
  const heading = useRef<HTMLHeadingElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const href = screenOf(pane.route)
  const previous = useRef(href)
  const positions = useRef(new Map<string, number>())
  const isFocused = useRef(focused)
  useLayoutEffect(() => {
    isFocused.current = focused
  }, [focused])
  const split = count > 1
  const title = paneTitle(pane.route, useTypedTitles(), useOwnTitles())

  // A new screen in this pane starts at its last scroll position and rises in (nothing waits
  // for the old one to leave, and the new one shows from the first frame); in the
  // focused pane, the keyboard goes to its title.
  useLayoutEffect(() => {
    if (previous.current === href) return
    previous.current = href
    const element = scroller.current
    if (element !== null) element.scrollTop = positions.current.get(href) ?? 0
    playEntrance(element, 'screen')
    if (isFocused.current) heading.current?.focus({ preventScroll: true })
  }, [href])

  const id = pane.id
  const scope = useMemo<PaneScope>(
    () => ({
      id,
      navigate: (route, options) => {
        panes.navigateIn(id, route, options)
      },
    }),
    [id, panes],
  )
  // The same pane as a module's screen sees it (src/kernel/host.ts): it moves by place, or opens
  // one beside with the panes' own "open beside"; it knows the room beside it, which pane shows a
  // place, whether it has the focus, and the notes beside it while it shows a course.
  const room = panes.capacity >= 2
  const noteTabs = notes.loaded?.runtime.workspace ?? null
  const besideNotes = usePaneNotes(id, pane.route)
  const modulePane = useMemo<ModulePane>(
    () => ({
      id,
      room,
      focused: () => panes.store.getSnapshot().focused === id,
      go: (place, options) => {
        const route = routeOfPlace(place)
        showPlace(place, () => {
          if (options?.beside !== true) {
            panes.navigateIn(id, route, options)
            return
          }
          void actions.openBeside(route).then(() => {
            if (options.stay === true) panes.focus(id)
          })
        })
      },
      shownIn: (place) => {
        const route = routeOfPlace(place)
        const shown = panes.store.getSnapshot().panes.find((pane) => sameRoute(pane.route, route))
        if (shown !== undefined) return shown.id
        // A note this pane keeps as a tab, not shown now.
        return route.name === 'note' && noteTabs?.groupOf(route.path) === id ? id : null
      },
      focusOther: (place) => {
        const route = routeOfPlace(place)
        const other = panes.store
          .getSnapshot()
          .panes.find((pane) => pane.id !== id && sameRoute(pane.route, route))
        if (other === undefined) return false
        panes.focus(other.id)
        return true
      },
      notes: besideNotes,
    }),
    [actions, besideNotes, id, noteTabs, panes, room],
  )
  // Seen by the modules' providers too (`host.panes`), for the commands that act on a pane.
  useLentPane(modulePane)
  const take = () => {
    if (!isFocused.current && !restoring) panes.focus(id)
  }
  const chrome = split ? (
    <PaneChrome pane={pane} maximized={maximized} canMaximize={canMaximize} />
  ) : null
  // The pane's tabs stay above whatever it shows; the one that leads to what it shows is selected,
  // and none is while it shows something else. A module's screen may draw the pane's header itself
  // (its controls go there); otherwise the strip, when shown, is the header and holds them.
  const tabs = usePaneTabs(id)
  const shownTab = tabs.findIndex((tab) => showsTab(pane.route, tab))
  const routeHeader = moduleOwnsHeader(pane.route)
  const strip = tabs.length > 0 || (split && tabsHead(pane.route))

  return (
    <section
      className="app-pane"
      data-pane-id={id}
      data-focused={split && focused ? '' : undefined}
      aria-current={split && focused ? 'true' : undefined}
      tabIndex={-1}
      {...(split
        ? { role: 'region', 'aria-label': strings.panes.region(index + 1, count, title) }
        : {})}
      onPointerDownCapture={take}
      onDragEnterCapture={take}
      onFocusCapture={(event) => {
        if (event.target instanceof HTMLElement) lastFocus.set(event.currentTarget, event.target)
        take()
      }}
    >
      {strip ? <TabStrip pane={id} route={pane.route} end={routeHeader ? null : chrome} /> : null}
      {split && !routeHeader && !strip ? (
        <div className="app-pane-head">
          <p className="app-pane-title">{title}</p>
          {chrome}
        </div>
      ) : null}
      <HiddenAreaNotice route={pane.route} />
      <div
        ref={scroller}
        className="app-pane-scroll"
        id={tabPanelId(id)}
        role={shownTab === -1 ? undefined : 'tabpanel'}
        aria-labelledby={shownTab === -1 ? undefined : tabElementId(id, shownTab)}
        onScroll={(event) => {
          positions.current.set(href, event.currentTarget.scrollTop)
        }}
      >
        <ErrorBoundary key={href}>
          <PaneScopeContext value={scope}>
            <ModulePaneProvider pane={modulePane}>
              <RouteView
                route={pane.route}
                headingRef={heading}
                apple={apple}
                paneChrome={routeHeader ? chrome : null}
              />
            </ModulePaneProvider>
          </PaneScopeContext>
        </ErrorBoundary>
      </div>
    </section>
  )
}

// ---- the workspace --------------------------------------------------------------------------

/** The panes in the sheet. With one pane the sheet looks and behaves as a single screen. */
export function Workspace({ apple }: { apple: boolean }) {
  const { capacity } = usePanes()
  const layout = usePaneLayout()
  const parking = useRef<HTMLDivElement>(null)
  const [nodes] = useState(() => new Map<string, HTMLElement>())
  const nodeOf = useCallback(
    (id: string) => {
      let node = nodes.get(id)
      if (node === undefined) {
        node = document.createElement('div')
        node.className = 'app-pane-root'
        nodes.set(id, node)
      }
      return node
    },
    [nodes],
  )
  // Nodes of closed panes are forgotten (their screens unmount with the portal).
  for (const id of [...nodes.keys()]) {
    if (!layout.panes.some((pane) => pane.id === id)) nodes.delete(id)
  }

  // While a press is in progress the panes stay where they were (see ./press): a pane that
  // arrives then takes its place once the press has ended and its click was handled. A pane that
  // closes meanwhile is not held back.
  const presses = windowPresses()
  const [placed, setPlaced] = useState(layout)
  const [, setReleased] = useState(0)
  const holding =
    placed !== layout &&
    presses.pressed() &&
    placed.panes.every((pane) => paneById(layout, pane.id) !== undefined)
  if (!holding && placed !== layout) setPlaced(layout)
  useEffect(() => {
    if (!holding) return
    const release = () => {
      setReleased((value) => value + 1)
    }
    const stop = presses.onRelease(release)
    // Ended between this render and now: nobody would hear of it.
    if (!presses.pressed()) release()
    return stop
  }, [holding, presses])
  const arranged = holding ? placed : layout
  const visible = visiblePanes(arranged, capacity)
  const count = layout.panes.length
  const companion = companionShown(arranged, capacity) ? companionOf(arranged) : null
  const slot = (pane: Pane) => <PaneSlot key={pane.id} node={nodeOf(pane.id)} parking={parking} />
  return (
    <div
      className="app-workspace"
      data-arrangement={arrangement(visible.length)}
      data-beside={companion?.notesSide}
    >
      <Suspense fallback={null}>
        {companion === null ? (
          <Arrangement visible={visible} slot={slot} />
        ) : (
          <CompanionArrangement companion={companion} slot={slot} apple={apple} />
        )}
      </Suspense>
      <div ref={parking} className="app-workspace-parking" hidden />
      {layout.panes.map((pane, index) =>
        createPortal(
          <PaneView
            pane={pane}
            index={index}
            count={count}
            focused={pane.id === layout.focused}
            maximized={layout.maximized === pane.id}
            canMaximize={capacity > 1}
            apple={apple}
          />,
          nodeOf(pane.id),
          pane.id,
        ),
      )}
    </div>
  )
}

/** On a phone, one pane shows at a time: this menu in the top bar goes to the others. */
export function PaneSwitcher() {
  const panes = usePanes()
  const layout = usePaneLayout()
  const actions = usePaneActions()
  const types = useTypedTitles()
  const titles = useOwnTitles()
  if (layout.panes.length < 2) return null
  const at = layout.panes.findIndex((pane) => pane.id === layout.focused)
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          className="app-pane-switcher"
          aria-label={strings.panes.switcher(at + 1, layout.panes.length)}
        >
          <Columns2 aria-hidden="true" />
          <span className="ui-num">{`${String(at + 1)}/${String(layout.panes.length)}`}</span>
        </button>
      </MenuTrigger>
      <MenuContent align="end">
        {layout.panes.map((pane, index) => (
          <MenuItem
            key={pane.id}
            icon={
              pane.id === layout.focused ? (
                <Check aria-hidden="true" />
              ) : (
                <span className="app-pane-switcher-gap" aria-hidden="true" />
              )
            }
            onSelect={() => {
              panes.store.update((current) => focusPane(current, pane.id))
              focusInto(pane.id)
            }}
          >
            {strings.panes.switcherItem(
              index + 1,
              paneTitle(pane.route, types, titles),
              pane.id === layout.focused,
            )}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem
          icon={<X aria-hidden="true" />}
          onSelect={() => {
            void actions.close(layout.focused)
          }}
        >
          {strings.panes.close}
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
